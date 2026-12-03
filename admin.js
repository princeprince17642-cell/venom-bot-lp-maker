'use strict';
// Super Admin user management. Every route here sits behind auth.requireSuperAdmin, which only passes the fixed
// Super Admin Telegram ID (validated from Telegram initData on the server, never from request data).
//
// IMPORTANT migration rule: nothing in this file ever writes to `users` or `projects`. Creating, resetting, disabling or
// deleting a LOGIN ACCOUNT only touches auth_* tables. Projects stay owned by their Telegram ID, so an existing user's
// landing pages are never duplicated, moved or lost -- even if the login account is deleted and re-created later.

const pw = require('./auth-password');

function mountAdmin(app, auth) {
    const { q, audit, clientIp, noStore, fail, guard, accountView, ACCOUNT_COLS, revokeSessions, parseTelegramId } = auth.helpers;
    const admin = auth.requireSuperAdmin;
    const ADMIN_ID = auth.SUPER_ADMIN_TELEGRAM_ID;
    const num = (v) => Number(v || 0);

    // What do we already know about this Telegram ID? (existing bot user, existing landing pages, existing login)
    async function identityFor(tg) {
        const user = (await q(`SELECT telegram_id, first_name, last_name, username, created_at FROM users WHERE telegram_id = $1`, [tg])).rows[0] || null;
        const account = (await q(`SELECT ${ACCOUNT_COLS} FROM auth_accounts WHERE telegram_id = $1`, [tg])).rows[0] || null;
        let projectCount = 0, totalVisitors = 0, totalJoinings = 0, totalClicks = 0;
        try {
            const m = (await q(`SELECT COUNT(*) AS pages,
                COALESCE(SUM((SELECT COUNT(DISTINCT e.visitor_id) FROM track_events e WHERE e.project_id = p.id)),0) AS visitors,
                COALESCE(SUM((SELECT COUNT(*) FROM track_events e WHERE e.project_id = p.id AND e.kind = 'click')),0) AS clicks,
                COALESCE(SUM((SELECT COUNT(*) FROM join_events j WHERE j.project_id = p.id)),0) AS joinings
                FROM projects p WHERE p.owner_telegram_id = $1`, [tg])).rows[0];
            projectCount = num(m.pages); totalVisitors = num(m.visitors); totalClicks = num(m.clicks); totalJoinings = num(m.joinings);
        } catch (e) { /* projects/tracking tables may not be ready */ }
        return { user, account, projectCount, totalVisitors, totalClicks, totalJoinings };
    }
    function identityView(id, tg) {
        const name = id.user ? [id.user.first_name, id.user.last_name].filter(Boolean).join(' ') : '';
        return {
            telegramId: String(tg),
            existingUser: !!id.user,                       // has used the bot before (row in `users`)
            name, username: id.user ? id.user.username || '' : '',
            firstSeenAt: id.user ? id.user.created_at : null,
            projectCount: id.projectCount, totalVisitors: id.totalVisitors, totalClicks: id.totalClicks,
            totalJoinings: id.totalJoinings,
            account: accountView(id.account)
        };
    }
    function rowView(r) {
        const name = [r.first_name, r.last_name].filter(Boolean).join(' ');
        const hasAccount = r.account_id != null;
        return {
            telegramId: String(r.telegram_id),
            name, username: r.username || '',
            existingUser: r.first_seen_at != null || r.first_name != null,
            projectCount: num(r.project_count), totalVisitors: num(r.total_visitors),
            totalClicks: num(r.total_clicks), totalJoinings: num(r.total_joinings),
            hasAccount,
            userId: hasAccount ? r.user_id : null,
            status: hasAccount ? r.status : null,
            createdAt: hasAccount ? r.account_created_at : null,
            lastLoginAt: r.last_login_at || null,
            linkedAt: r.linked_at || null,
            pendingFirstLogin: hasAccount && !r.linked_at,
            firstSeenAt: r.first_seen_at || null
        };
    }
    const escapeLike = (s) => s.replace(/[\\%_]/g, (m) => '\\' + m);

    function tgParam(req, res) {
        const tg = parseTelegramId(req.params.telegramId);
        if (!tg) { fail(res, 400, 'bad_request', 'Invalid Telegram ID.'); return null; }
        return tg;
    }
    const actorCtx = (req) => ({ actor: req.tgUser.id, ip: clientIp(req) });

    // Resolve the password for create/reset: generated, or admin-chosen and policy-checked.
    function resolvePassword(body, userId) {
        if (body.generatePassword === true || body.password == null || body.password === '') {
            return { ok: true, password: pw.generatePassword(), generated: true };
        }
        if (typeof body.password !== 'string') return { ok: false, error: 'Invalid password.' };
        const v = pw.validatePassword(body.password, userId);
        return v.ok ? { ok: true, password: body.password, generated: false } : v;
    }

    // ---------- Summary ----------
    app.get('/api/admin/summary', admin, guard(async (req, res) => {
        noStore(res);
        const r = await q(`SELECT
              (SELECT COUNT(*) FROM auth_accounts) AS total_accounts,
              (SELECT COUNT(*) FROM auth_accounts WHERE status = 'active') AS active_accounts,
              (SELECT COUNT(*) FROM auth_accounts WHERE status = 'disabled') AS disabled_accounts,
              (SELECT COUNT(*) FROM auth_accounts WHERE linked_at IS NULL) AS pending_accounts,
              (SELECT COUNT(*) FROM users) AS telegram_users,
              (SELECT COUNT(*) FROM users u WHERE NOT EXISTS (SELECT 1 FROM auth_accounts a WHERE a.telegram_id = u.telegram_id)) AS without_login`);
        let pages = 0, activePages = 0;
        try {
            const p = await q(`SELECT COUNT(*) AS c, SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS a FROM projects`);
            pages = num(p.rows[0].c); activePages = num(p.rows[0].a);
        } catch (e) { /* projects table not ready */ }
        const s = r.rows[0];
        res.json({
            ok: true,
            summary: {
                totalUsers: num(s.total_accounts), activeUsers: num(s.active_accounts), disabledUsers: num(s.disabled_accounts),
                pendingFirstLogin: num(s.pending_accounts), telegramUsers: num(s.telegram_users), existingWithoutLogin: num(s.without_login),
                totalLandingPages: pages, activeLandingPages: activePages, hashAlgorithm: auth.helpers.hashAlgorithm()
            }
        });
    }));

    // ---------- List / search (accounts + existing bot users that have no login yet) ----------
    app.get('/api/admin/users', admin, guard(async (req, res) => {
        noStore(res);
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 25, 1), 100);
        const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);
        const filter = String(req.query.filter || 'all');
        const needle = String(req.query.q || '').trim().slice(0, 64);

        const params = [];
        const add = (v) => { params.push(v); return '$' + params.length; };
        const where = [];
        if (needle) {
            const p = add('%' + escapeLike(needle.toLowerCase()) + '%');
            where.push(`(LOWER(COALESCE(a.user_id, '')) LIKE ${p} ESCAPE '\\'
                      OR LOWER(COALESCE(u.username, '')) LIKE ${p} ESCAPE '\\'
                      OR LOWER(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')) LIKE ${p} ESCAPE '\\'
                      OR CAST(COALESCE(u.telegram_id, a.telegram_id) AS TEXT) LIKE ${p} ESCAPE '\\')`);
        }
        if (filter === 'with_login') where.push('a.id IS NOT NULL');
        else if (filter === 'no_login') where.push('a.id IS NULL');
        else if (filter === 'active') where.push(`a.status = 'active'`);
        else if (filter === 'disabled') where.push(`a.status = 'disabled'`);
        else if (filter === 'pending') where.push('a.id IS NOT NULL AND a.linked_at IS NULL');
        const W = where.length ? 'WHERE ' + where.join(' AND ') : '';
        const FROM = `FROM users u FULL OUTER JOIN auth_accounts a ON a.telegram_id = u.telegram_id`;

        const total = num((await q(`SELECT COUNT(*) AS c ${FROM} ${W}`, params)).rows[0].c);
        const lp = add(limit), op = add(offset);
        const rows = await q(
            `SELECT COALESCE(u.telegram_id, a.telegram_id) AS telegram_id, u.first_name, u.last_name, u.username, u.created_at AS first_seen_at,
                    a.id AS account_id, a.user_id, a.status, a.created_at AS account_created_at, a.last_login_at, a.linked_at,
                    (SELECT COUNT(*) FROM projects p WHERE p.owner_telegram_id = COALESCE(u.telegram_id, a.telegram_id)) AS project_count,
                    (SELECT COUNT(DISTINCT e.visitor_id) FROM track_events e JOIN projects p ON p.id = e.project_id WHERE p.owner_telegram_id = COALESCE(u.telegram_id, a.telegram_id)) AS total_visitors,
                    (SELECT COUNT(*) FROM track_events e JOIN projects p ON p.id = e.project_id WHERE p.owner_telegram_id = COALESCE(u.telegram_id, a.telegram_id) AND e.kind = 'click') AS total_clicks,
                    (SELECT COUNT(*) FROM join_events j JOIN projects p ON p.id = j.project_id WHERE p.owner_telegram_id = COALESCE(u.telegram_id, a.telegram_id)) AS total_joinings
             ${FROM} ${W}
             ORDER BY COALESCE(a.created_at, u.created_at) DESC, COALESCE(u.telegram_id, a.telegram_id) DESC
             LIMIT ${lp} OFFSET ${op}`, params);
        res.json({ ok: true, total, limit, offset, users: rows.rows.map(rowView) });
    }));

    // ---------- Look up a Telegram ID before creating a login (shows the existing pages that will be linked) ----------
    app.get('/api/admin/lookup', admin, guard(async (req, res) => {
        noStore(res);
        const tg = parseTelegramId(req.query.telegramId);
        if (!tg) return fail(res, 400, 'bad_request', 'Enter a valid numeric Telegram ID.', { field: 'telegramId' });
        res.json({ ok: true, identity: identityView(await identityFor(tg), tg), isSuperAdmin: tg === ADMIN_ID });
    }));

    // ---------- Create ----------
    app.post('/api/admin/users', admin, guard(async (req, res) => {
        noStore(res);
        const body = req.body || {};
        const tg = parseTelegramId(body.telegramId);
        if (!tg) return fail(res, 400, 'bad_request', 'Telegram ID must be a number (digits only).', { field: 'telegramId' });
        if (tg === ADMIN_ID) return fail(res, 400, 'bad_request', 'The Super Admin does not need a login account.', { field: 'telegramId' });

        const existing = (await q(`SELECT id, user_id FROM auth_accounts WHERE telegram_id = $1`, [tg])).rows[0];
        if (existing) return fail(res, 409, 'telegram_taken', `A login account already exists for this Telegram ID (User ID: ${existing.user_id}). Use Reset Password instead.`, { field: 'telegramId' });

        let userId;
        if (body.generateUserId === true || body.userId == null || body.userId === '') {
            for (let i = 0; i < 20; i++) {
                const cand = pw.generateUserId();
                const clash = (await q(`SELECT 1 AS x FROM auth_accounts WHERE user_id_lower = $1`, [cand.toLowerCase()])).rows[0];
                if (!clash) { userId = cand; break; }
            }
            if (!userId) return fail(res, 500, 'server_error', 'Could not generate a unique User ID. Please try again.');
        } else {
            const v = pw.validateUserId(typeof body.userId === 'string' ? body.userId : '');
            if (!v.ok) return fail(res, 400, 'bad_request', v.error, { field: 'userId' });
            userId = v.userId;
            const clash = (await q(`SELECT 1 AS x FROM auth_accounts WHERE user_id_lower = $1`, [v.lower])).rows[0];
            if (clash) return fail(res, 409, 'user_id_taken', 'This User ID is already in use. Choose another one.', { field: 'userId' });
        }

        const p = resolvePassword(body, userId);
        if (!p.ok) return fail(res, 400, 'bad_request', p.error, { field: 'password' });

        const hash = await pw.hashPassword(p.password);
        const now = new Date();
        let created;
        try {
            created = (await q(
                `INSERT INTO auth_accounts (user_id, user_id_lower, telegram_id, password_hash, status, created_by, created_at, updated_at, password_changed_at)
                 VALUES ($1, $2, $3, $4, 'active', $5, $6, $6, $6) RETURNING ${ACCOUNT_COLS}`,
                [userId, userId.toLowerCase(), tg, hash, ADMIN_ID, now])).rows[0];
        } catch (e) {
            if (e && e.code === '23505') return fail(res, 409, 'conflict', 'This User ID or Telegram ID already has an account.');   // lost a race
            throw e;
        }
        const idv = identityView(await identityFor(tg), tg);
        await audit('account_created', Object.assign(actorCtx(req), { targetTg: tg, targetUserId: userId, detail: { existingUser: idv.existingUser, existingPages: idv.projectCount, generatedPassword: p.generated } }));
        // The plaintext password is returned in THIS response only. It is not stored and cannot be shown again.
        res.status(201).json({ ok: true, account: accountView(created), identity: idv, credentials: { userId, password: p.password, shownOnce: true } });
    }));

    // ---------- Detail ----------
    app.get('/api/admin/users/:telegramId', admin, guard(async (req, res) => {
        noStore(res);
        const tg = tgParam(req, res); if (!tg) return;
        const id = await identityFor(tg);
        if (!id.user && !id.account && id.projectCount === 0) return fail(res, 404, 'not_found', 'No user found for this Telegram ID.');
        const sessions = id.account
            ? num((await q(`SELECT COUNT(*) AS c FROM auth_sessions WHERE account_id = $1 AND revoked_at IS NULL AND expires_at > $2`, [id.account.id, new Date()])).rows[0].c)
            : 0;
        res.json({ ok: true, identity: identityView(id, tg), activeSessions: sessions });
    }));

    // ---------- Reset password ----------
    app.post('/api/admin/users/:telegramId/reset-password', admin, guard(async (req, res) => {
        noStore(res);
        const tg = tgParam(req, res); if (!tg) return;
        const acc = (await q(`SELECT ${ACCOUNT_COLS} FROM auth_accounts WHERE telegram_id = $1`, [tg])).rows[0];
        if (!acc) return fail(res, 404, 'not_found', 'This user has no login account.');
        const p = resolvePassword(req.body || {}, acc.user_id);
        if (!p.ok) return fail(res, 400, 'bad_request', p.error, { field: 'password' });
        const now = new Date();
        await q(`UPDATE auth_accounts SET password_hash = $1, password_changed_at = $2, updated_at = $2, failed_attempts = 0, locked_until = NULL WHERE id = $3`,
            [await pw.hashPassword(p.password), now, acc.id]);
        await revokeSessions(acc.id);                         // every existing login is signed out
        await audit('password_reset', Object.assign(actorCtx(req), { targetTg: tg, targetUserId: acc.user_id, detail: { generatedPassword: p.generated } }));
        res.json({ ok: true, credentials: { userId: acc.user_id, password: p.password, shownOnce: true } });
    }));

    // ---------- Activate / deactivate ----------
    app.post('/api/admin/users/:telegramId/status', admin, guard(async (req, res) => {
        noStore(res);
        const tg = tgParam(req, res); if (!tg) return;
        const status = req.body && req.body.status;
        if (!['active', 'disabled'].includes(status)) return fail(res, 400, 'bad_request', 'Status must be active or disabled.', { field: 'status' });
        const acc = (await q(`SELECT ${ACCOUNT_COLS} FROM auth_accounts WHERE telegram_id = $1`, [tg])).rows[0];
        if (!acc) return fail(res, 404, 'not_found', 'This user has no login account.');
        const now = new Date();
        await q(`UPDATE auth_accounts SET status = $1, disabled_at = $2, updated_at = $3 WHERE id = $4`, [status, status === 'disabled' ? now : null, now, acc.id]);
        if (status === 'disabled') await revokeSessions(acc.id);      // disabled users are signed out immediately
        await audit(status === 'disabled' ? 'account_disabled' : 'account_enabled', Object.assign(actorCtx(req), { targetTg: tg, targetUserId: acc.user_id }));
        res.json({ ok: true, account: accountView((await q(`SELECT ${ACCOUNT_COLS} FROM auth_accounts WHERE id = $1`, [acc.id])).rows[0]) });
    }));

    // ---------- Delete the LOGIN account (landing pages and all data are kept) ----------
    app.delete('/api/admin/users/:telegramId', admin, guard(async (req, res) => {
        noStore(res);
        const tg = tgParam(req, res); if (!tg) return;
        const acc = (await q(`SELECT ${ACCOUNT_COLS} FROM auth_accounts WHERE telegram_id = $1`, [tg])).rows[0];
        if (!acc) return fail(res, 404, 'not_found', 'This user has no login account.');
        const confirm = req.body && typeof req.body.confirmUserId === 'string' ? req.body.confirmUserId.trim().toLowerCase() : '';
        if (confirm !== String(acc.user_id).toLowerCase()) return fail(res, 400, 'confirm_required', 'Type the exact User ID to confirm deletion.', { field: 'confirmUserId' });
        await q(`DELETE FROM auth_sessions WHERE account_id = $1`, [acc.id]);
        await q(`DELETE FROM auth_accounts WHERE id = $1`, [acc.id]);
        const projectCount = (await identityFor(tg)).projectCount;
        await audit('account_deleted', Object.assign(actorCtx(req), { targetTg: tg, targetUserId: acc.user_id, detail: { projectsKept: projectCount } }));
        res.json({ ok: true, projectsKept: projectCount });
    }));

    // ---------- Audit log (no secrets are ever stored in it) ----------
    app.get('/api/admin/audit', admin, guard(async (req, res) => {
        noStore(res);
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 200);
        const r = await q(`SELECT id, created_at, actor_telegram_id, action, target_telegram_id, target_user_id, ip, detail FROM auth_audit_log ORDER BY created_at DESC, id DESC LIMIT $1`, [limit]);
        res.json({
            ok: true,
            entries: r.rows.map(x => {
                let detail = {}; try { detail = JSON.parse(x.detail || '{}'); } catch (e) { /* ignore */ }
                return { id: String(x.id), at: x.created_at, actor: x.actor_telegram_id == null ? null : String(x.actor_telegram_id), action: x.action,
                    target: x.target_telegram_id == null ? null : String(x.target_telegram_id), targetUserId: x.target_user_id || null, ip: x.ip || '', detail };
            })
        });
    }));
}

module.exports = { mountAdmin };
