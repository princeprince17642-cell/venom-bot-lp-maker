'use strict';
// Telegram-ID based authentication for VENOM BOT LP MAKER.
//
// Identity model
//  * The Telegram identity ALWAYS comes from Telegram WebApp initData that the server validates with the bot token
//    (HMAC-SHA256). A Telegram ID sent in a request body/query/header is never trusted.
//  * SUPER ADMIN = the one fixed Telegram ID below. Recognised automatically from validated initData; no password.
//  * Everyone else needs a login account (User ID + password) created by the Super Admin. The account is bound to
//    exactly one Telegram ID; a login only succeeds from that Telegram account, and every later request must present
//    BOTH a valid session cookie AND valid initData of that same Telegram ID.
//  * Existing data stays where it is: projects are owned by Telegram ID (projects.owner_telegram_id). A login account
//    is a separate row, so linking an existing Telegram user never creates/duplicates/moves users or projects.

const crypto = require('crypto');
const pw = require('./auth-password');
const { initAuthSchema } = require('./auth-schema');

const SUPER_ADMIN_TELEGRAM_ID = '8343576029';
const MAX_SESSIONS_PER_ACCOUNT = 5;
const TG_ID_RE = /^[1-9]\d{0,14}$/;

const sha256 = (v) => crypto.createHash('sha256').update(String(v)).digest('hex');
const toMs = (v) => { const t = new Date(v).getTime(); return Number.isFinite(t) ? t : 0; };
const clamp = (v, lo, hi, dflt) => { const n = Number(v); return Number.isFinite(n) ? Math.min(Math.max(n, lo), hi) : dflt; };

function parseTelegramId(v) {
    const s = String(v == null ? '' : v).trim();
    return TG_ID_RE.test(s) ? s : null;
}

function createLimiter(windowMs, max) {
    const hits = new Map();
    return {
        check(key) {
            const now = Date.now();
            const arr = (hits.get(key) || []).filter(t => now - t < windowMs);
            if (arr.length >= max) { hits.set(key, arr); return { ok: false, retryAfterSec: Math.max(1, Math.ceil((windowMs - (now - arr[0])) / 1000)) }; }
            arr.push(now); hits.set(key, arr);
            return { ok: true };
        },
        sweep() {
            const now = Date.now();
            for (const [k, arr] of hits) { const f = arr.filter(t => now - t < windowMs); if (f.length) hits.set(k, f); else hits.delete(k); }
        }
    };
}

function createAuth(deps) {
    const env = deps.env || process.env;
    const getDb = deps.getDb;
    const q = (text, params) => getDb().query(text, params);
    const logJson = (evt, data) => console.log(JSON.stringify(Object.assign({ evt, t: new Date().toISOString() }, data || {})));

    const SESSION_TTL_MS = clamp(env.SESSION_TTL_HOURS, 1, 24 * 90, 168) * 3600 * 1000;       // absolute lifetime, default 7 days
    const SESSION_IDLE_MS = clamp(env.SESSION_IDLE_HOURS, 1, 24 * 30, 24) * 3600 * 1000;      // idle timeout, default 24 hours
    const ADMIN_INITDATA_MAX_AGE_SEC = clamp(env.ADMIN_INITDATA_MAX_AGE_SEC, 300, 86400, 14400);
    const MAX_FAILURES = clamp(env.LOGIN_MAX_FAILURES, 3, 20, 5);
    const LOCK_BASE_MIN = clamp(env.LOGIN_LOCK_MINUTES, 1, 240, 15);

    const secureCookie = /^https:\/\//i.test(String(deps.publicBaseUrl || ''));
    const COOKIE_NAME = secureCookie ? '__Host-vsid' : 'vsid';
    let sameSite = String(env.COOKIE_SAMESITE || 'none').toLowerCase();
    if (!['none', 'lax', 'strict'].includes(sameSite)) sameSite = 'none';
    // SameSite=None is required for Telegram Web (the Mini App runs in a cross-site iframe) and needs Secure.
    // CSRF stays covered because every private route also needs the X-Telegram-Init-Data header, which a
    // cross-site page can neither read nor send (no CORS is granted on private routes).
    if (sameSite === 'none' && !secureCookie) sameSite = 'lax';

    let authReady = false;
    const ready = () => !!(getDb() && deps.isDbReady() && authReady);

    const loginByTg = createLimiter(10 * 60 * 1000, 8);
    const loginByIp = createLimiter(10 * 60 * 1000, 100);     // generous: many real users can share one mobile-carrier IP
    const adminDenyLog = createLimiter(60 * 1000, 1);
    const adminWrites = createLimiter(60 * 1000, 60);

    // ---------- small helpers ----------
    function clientIp(req) {
        const clean = (s) => String(s || '').replace(/[^\w.:,-]/g, '').slice(0, 64);
        const real = clean(req.headers['x-real-ip']);
        if (real) return real;
        const xff = clean(String(req.headers['x-forwarded-for'] || '').split(',')[0]);
        return xff || clean(req.socket && req.socket.remoteAddress);
    }
    function noStore(res) { res.set('Cache-Control', 'no-store'); res.set('Pragma', 'no-cache'); }
    function fail(res, status, code, message, extra) {
        noStore(res);
        return res.status(status).json(Object.assign({ ok: false, error: message, code }, extra || {}));
    }
    const isAdminId = (id) => String(id) === SUPER_ADMIN_TELEGRAM_ID;

    function readCookie(req) {
        const header = String(req.headers.cookie || '');
        for (const part of header.split(';')) {
            const i = part.indexOf('=');
            if (i < 0) continue;
            if (part.slice(0, i).trim() === COOKIE_NAME) {
                const v = part.slice(i + 1).trim();
                return /^[a-f0-9]{64}$/.test(v) ? v : '';
            }
        }
        return '';
    }
    function cookieAttrs(maxAgeSec) {
        const a = ['Path=/', 'HttpOnly', 'Max-Age=' + maxAgeSec];
        if (secureCookie) a.push('Secure');
        a.push('SameSite=' + sameSite[0].toUpperCase() + sameSite.slice(1));
        if (secureCookie && sameSite === 'none') a.push('Partitioned');   // keeps the cookie working where 3rd-party cookies are blocked
        return a.join('; ');
    }
    function setSessionCookie(res, token) { res.setHeader('Set-Cookie', `${COOKIE_NAME}=${token}; ${cookieAttrs(Math.floor(SESSION_TTL_MS / 1000))}`); }
    function clearSessionCookie(res) { res.setHeader('Set-Cookie', `${COOKIE_NAME}=; ${cookieAttrs(0)}; Expires=Thu, 01 Jan 1970 00:00:00 GMT`); }

    // Never writes passwords/tokens/hashes: only whitelisted scalar details.
    async function audit(action, o) {
        o = o || {};
        const detail = {};
        Object.keys(o.detail || {}).forEach(k => { if (!/pass|secret|token|hash|cookie/i.test(k)) detail[k] = o.detail[k]; });
        logJson('auth_audit', { action, actor: o.actor ? String(o.actor) : null, target: o.targetTg ? String(o.targetTg) : null, targetUserId: o.targetUserId || null, detail });
        try {
            await q(`INSERT INTO auth_audit_log (created_at, actor_telegram_id, action, target_telegram_id, target_user_id, ip, detail)
                     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
                [new Date(), o.actor || null, action, o.targetTg || null, o.targetUserId || null, o.ip || '', JSON.stringify(detail)]);
        } catch (e) { logJson('auth_audit_write_failed', { action, message: String(e && e.message).slice(0, 200) }); }
    }

    const ACCOUNT_COLS = `id, user_id, telegram_id, status, failed_attempts, locked_until, created_by, created_at, updated_at,
                          password_changed_at, last_login_at, linked_at, disabled_at`;     // NOTE: password_hash is never selected for views
    function accountView(a) {
        if (!a) return null;
        return {
            id: String(a.id), userId: a.user_id, telegramId: String(a.telegram_id), status: a.status,
            createdAt: a.created_at, updatedAt: a.updated_at, passwordChangedAt: a.password_changed_at,
            lastLoginAt: a.last_login_at || null, linkedAt: a.linked_at || null, disabledAt: a.disabled_at || null,
            locked: !!(a.locked_until && toMs(a.locked_until) > Date.now())
        };
    }

    // ---------- Telegram identity ----------
    function telegramUser(req) {
        return deps.validateInitData(req.get('X-Telegram-Init-Data') || '');
    }
    function adminInitDataFresh(user) {
        const authDate = Number(user && user.auth_date);
        return !!authDate && (Date.now() / 1000 - authDate) <= ADMIN_INITDATA_MAX_AGE_SEC;
    }

    // ---------- Sessions ----------
    async function loadSession(req) {
        const token = readCookie(req);
        if (!token) return null;
        const r = await q(
            `SELECT s.id AS session_id, s.expires_at, s.last_seen_at, s.revoked_at,
                    a.id AS account_id, a.user_id, a.telegram_id, a.status
             FROM auth_sessions s JOIN auth_accounts a ON a.id = s.account_id
             WHERE s.token_hash = $1`, [sha256(token)]);
        const row = r.rows[0];
        if (!row || row.revoked_at) return null;
        const now = Date.now();
        if (toMs(row.expires_at) <= now) return null;                     // absolute expiry
        if (now - toMs(row.last_seen_at) > SESSION_IDLE_MS) return null;  // idle expiry
        if (now - toMs(row.last_seen_at) > 60000) {                       // sliding "last seen", written at most once a minute
            q(`UPDATE auth_sessions SET last_seen_at = $1 WHERE id = $2`, [new Date(), row.session_id]).catch(() => {});
        }
        return row;
    }
    async function createSession(account, req) {
        const token = crypto.randomBytes(32).toString('hex');
        const now = new Date();
        await q(`INSERT INTO auth_sessions (token_hash, account_id, telegram_id, created_at, expires_at, last_seen_at, ip, user_agent)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [sha256(token), account.id, account.telegram_id, now, new Date(now.getTime() + SESSION_TTL_MS), now,
             clientIp(req), String(req.get('User-Agent') || '').slice(0, 200)]);
        const all = await q(`SELECT id FROM auth_sessions WHERE account_id = $1 ORDER BY created_at DESC, id DESC`, [account.id]);
        for (const r of all.rows.slice(MAX_SESSIONS_PER_ACCOUNT)) await q(`DELETE FROM auth_sessions WHERE id = $1`, [r.id]);
        return token;
    }
    function revokeSessions(accountId) {
        return q(`UPDATE auth_sessions SET revoked_at = $1 WHERE account_id = $2 AND revoked_at IS NULL`, [new Date(), accountId]);
    }

    const guard = (fn) => async (req, res, next) => {
        try { await fn(req, res, next); }
        catch (e) {
            logJson('auth_error', { message: String(e && e.message).slice(0, 300) });
            if (!res.headersSent) fail(res, 500, 'server_error', 'Something went wrong on our side. Please try again.');
        }
    };

    // ---------- Middleware ----------
    // Valid Telegram identity only (used by /api/auth/status and /api/auth/login).
    const requireTelegram = guard(async (req, res, next) => {
        const user = telegramUser(req);
        if (!user) return fail(res, 401, 'telegram_required', 'Please open this app from Telegram.');
        req.tgUser = user;
        next();
    });

    // Every private dashboard / project route. Sets req.tgUser (verified Telegram identity, = ownership key),
    // req.isSuperAdmin and req.auth.
    const requireAuth = guard(async (req, res, next) => {
        const user = telegramUser(req);
        if (!user) return fail(res, 401, 'telegram_required', 'Please open this app from Telegram.');
        req.tgUser = user;

        if (isAdminId(user.id)) {                                         // Super Admin: Telegram identity is the credential
            if (!adminInitDataFresh(user)) return fail(res, 401, 'initdata_expired', 'Your Telegram session is too old. Please close and reopen the bot.');
            req.isSuperAdmin = true;
            req.auth = { role: 'admin' };
            return next();
        }
        if (!ready()) return fail(res, 503, 'unavailable', 'Login is temporarily unavailable. Please try again shortly.');

        const s = await loadSession(req);
        if (!s) { if (readCookie(req)) clearSessionCookie(res); return fail(res, 401, 'login_required', 'Please log in to continue.'); }
        if (s.status !== 'active') return fail(res, 403, 'account_disabled', 'This account is disabled. Please contact the Admin.');
        if (String(s.telegram_id) !== String(user.id)) {                  // session belongs to a different Telegram account
            return fail(res, 401, 'login_required', 'Please log in to continue.');
        }
        req.isSuperAdmin = false;
        req.auth = { role: 'user', accountId: String(s.account_id), userId: s.user_id };
        next();
    });

    const requireSuperAdmin = guard(async (req, res, next) => {
        const user = telegramUser(req);
        if (!user) return fail(res, 401, 'telegram_required', 'Please open this app from Telegram.');
        req.tgUser = user;
        if (!isAdminId(user.id)) {
            if (adminDenyLog.check(String(user.id)).ok) {
                audit('admin_access_denied', { actor: user.id, ip: clientIp(req), detail: { path: String(req.path || '').slice(0, 80) } });
            }
            return fail(res, 403, 'forbidden', 'Not allowed.');
        }
        if (!adminInitDataFresh(user)) return fail(res, 401, 'initdata_expired', 'Your Telegram session is too old. Please close and reopen the bot.');
        if (!ready()) return fail(res, 503, 'unavailable', 'User management is temporarily unavailable.');
        if (req.method !== 'GET' && !adminWrites.check('admin').ok) return fail(res, 429, 'rate_limited', 'Too many admin actions. Please wait a minute.');
        req.isSuperAdmin = true;
        req.auth = { role: 'admin' };
        next();
    });

    // ---------- Routes ----------
    function mountRoutes(app) {
        // Who am I / what should the UI show? Always 200 with a "state" so the UI can pick the right screen.
        app.get('/api/auth/status', requireTelegram, guard(async (req, res) => {
            noStore(res);
            const tg = req.tgUser;
            const base = { ok: true, telegramId: String(tg.id), firstName: tg.first_name || '', username: tg.username || '' };
            if (isAdminId(tg.id)) {
                if (!adminInitDataFresh(tg)) return fail(res, 401, 'initdata_expired', 'Your Telegram session is too old. Please close and reopen the bot.');
                return res.json(Object.assign(base, { state: 'admin', isSuperAdmin: true }));
            }
            if (!ready()) return fail(res, 503, 'unavailable', 'Login is temporarily unavailable. Please try again shortly.');
            const acc = (await q(`SELECT ${ACCOUNT_COLS} FROM auth_accounts WHERE telegram_id = $1`, [String(tg.id)])).rows[0];
            if (!acc) return res.json(Object.assign(base, { state: 'no_account', isSuperAdmin: false }));
            if (acc.status !== 'active') return res.json(Object.assign(base, { state: 'disabled', isSuperAdmin: false }));
            const s = await loadSession(req);
            if (s && String(s.account_id) === String(acc.id) && s.status === 'active') {
                return res.json(Object.assign(base, { state: 'authenticated', isSuperAdmin: false, user: { userId: acc.user_id, lastLoginAt: acc.last_login_at || null } }));
            }
            if (readCookie(req)) clearSessionCookie(res);
            return res.json(Object.assign(base, { state: 'login_required', isSuperAdmin: false }));
        }));

        app.post('/api/auth/login', requireTelegram, guard(async (req, res) => {
            noStore(res);
            if (!ready()) return fail(res, 503, 'unavailable', 'Login is temporarily unavailable. Please try again shortly.');
            const tg = req.tgUser;
            const ip = clientIp(req);
            if (isAdminId(tg.id)) return fail(res, 400, 'not_needed', 'The Super Admin does not need to log in.');

            const rl = loginByTg.check(String(tg.id));
            const rlIp = loginByIp.check(ip || 'unknown');
            if (!rl.ok || !rlIp.ok) {
                const wait = Math.max(rl.retryAfterSec || 0, rlIp.retryAfterSec || 0);
                res.set('Retry-After', String(wait));
                return fail(res, 429, 'rate_limited', `Too many login attempts. Please try again in ${Math.ceil(wait / 60)} minute(s).`, { retryAfterSec: wait });
            }

            const body = req.body || {};
            const idCheck = pw.validateUserId(typeof body.userId === 'string' ? body.userId : '');
            const password = typeof body.password === 'string' ? body.password.slice(0, pw.PASSWORD_MAX + 1) : '';
            const GENERIC = 'Invalid User ID or password.';

            let account = null;
            if (idCheck.ok) {
                account = (await q(`SELECT ${ACCOUNT_COLS}, password_hash FROM auth_accounts WHERE user_id_lower = $1`, [idCheck.lower])).rows[0] || null;
            }
            const isOwner = !!account && String(account.telegram_id) === String(tg.id);

            // Wrong Telegram account (or unknown User ID): the password is not even evaluated, nothing is counted against the
            // real owner's lock-out counter (so nobody can lock someone else out), and the answer is identical to a bad password.
            if (!isOwner) {
                await pw.dummyVerify(password);
                audit(account ? 'login_telegram_mismatch' : 'login_unknown_user', { actor: tg.id, targetUserId: idCheck.ok ? idCheck.userId : null, targetTg: account ? account.telegram_id : null, ip });
                return fail(res, 401, 'invalid_credentials', GENERIC);
            }

            if (account.locked_until && toMs(account.locked_until) > Date.now()) {
                const mins = Math.max(1, Math.ceil((toMs(account.locked_until) - Date.now()) / 60000));
                await pw.dummyVerify(password);
                audit('login_blocked_locked', { actor: tg.id, targetTg: account.telegram_id, targetUserId: account.user_id, ip });
                res.set('Retry-After', String(mins * 60));
                return fail(res, 429, 'account_locked', `Too many failed attempts. Try again in ${mins} minute(s).`, { retryAfterSec: mins * 60 });
            }

            const good = await pw.verifyPassword(account.password_hash, password);
            if (!good) {
                const failed = Number(account.failed_attempts || 0) + 1;
                let lockedUntil = null;
                if (failed >= MAX_FAILURES) {
                    const steps = Math.floor(failed / MAX_FAILURES);                       // 1st lock 15 min, then 30, 60 ... max 4 h
                    lockedUntil = new Date(Date.now() + Math.min(LOCK_BASE_MIN * Math.pow(2, steps - 1), 240) * 60000);
                }
                await q(`UPDATE auth_accounts SET failed_attempts = $1, locked_until = $2 WHERE id = $3`, [failed, lockedUntil, account.id]);
                audit(lockedUntil ? 'login_failed_locked' : 'login_failed', { actor: tg.id, targetTg: account.telegram_id, targetUserId: account.user_id, ip, detail: { failedAttempts: failed } });
                if (lockedUntil) {
                    const mins = Math.max(1, Math.ceil((lockedUntil.getTime() - Date.now()) / 60000));
                    res.set('Retry-After', String(mins * 60));
                    return fail(res, 429, 'account_locked', `Too many failed attempts. Try again in ${mins} minute(s).`, { retryAfterSec: mins * 60 });
                }
                return fail(res, 401, 'invalid_credentials', GENERIC);
            }

            if (account.status !== 'active') {                       // only revealed after the correct password + correct Telegram account
                audit('login_denied_disabled', { actor: tg.id, targetTg: account.telegram_id, targetUserId: account.user_id, ip });
                return fail(res, 403, 'account_disabled', 'This account is disabled. Please contact the Admin.');
            }

            // ---- success ----
            const firstLink = !account.linked_at;
            const now = new Date();
            await q(`UPDATE auth_accounts SET failed_attempts = 0, locked_until = NULL, last_login_at = $1, linked_at = COALESCE(linked_at, $1), updated_at = $1 WHERE id = $2`, [now, account.id]);
            if (pw.needsRehash(account.password_hash)) {            // scrypt -> Argon2id upgrade, best effort
                try { await q(`UPDATE auth_accounts SET password_hash = $1 WHERE id = $2`, [await pw.hashPassword(password), account.id]); } catch (e) { /* keep old hash */ }
            }
            try { await deps.ensureUser(tg); } catch (e) { logJson('ensure_user_failed', { message: String(e && e.message).slice(0, 200) }); }   // upsert by Telegram ID: refreshes name only, never duplicates
            const token = await createSession(account, req);
            setSessionCookie(res, token);

            let existingPages = null;
            try { existingPages = Number((await q(`SELECT COUNT(*) AS c FROM projects WHERE owner_telegram_id = $1`, [String(tg.id)])).rows[0].c); } catch (e) { /* projects table not ready */ }
            audit(firstLink ? 'login_success_first_link' : 'login_success', { actor: tg.id, targetTg: account.telegram_id, targetUserId: account.user_id, ip, detail: { existingPages } });
            res.json({ ok: true, state: 'authenticated', firstLink, existingPages, user: { userId: account.user_id } });
        }));

        app.post('/api/auth/logout', guard(async (req, res) => {
            noStore(res);
            if (!req.get('X-Telegram-Init-Data')) return fail(res, 400, 'bad_request', 'Invalid request.');   // custom header = CSRF guard
            const token = readCookie(req);
            if (token && ready()) {
                const r = await q(`SELECT s.id, s.account_id, a.user_id, a.telegram_id FROM auth_sessions s JOIN auth_accounts a ON a.id = s.account_id WHERE s.token_hash = $1`, [sha256(token)]);
                if (r.rows[0]) {
                    await q(`UPDATE auth_sessions SET revoked_at = $1 WHERE id = $2 AND revoked_at IS NULL`, [new Date(), r.rows[0].id]);
                    audit('logout', { actor: r.rows[0].telegram_id, targetTg: r.rows[0].telegram_id, targetUserId: r.rows[0].user_id, ip: clientIp(req) });
                }
            }
            clearSessionCookie(res);
            res.json({ ok: true });
        }));
    }

    async function init() {
        if (!getDb()) return;
        try {
            await initAuthSchema(getDb());
            authReady = true;
            // Read-only report so the deploy log shows exactly what exists and that nothing was touched.
            try {
                const u = await q(`SELECT COUNT(*) AS c FROM users`);
                const p = await q(`SELECT COUNT(*) AS c FROM projects`);
                const a = await q(`SELECT COUNT(*) AS c FROM auth_accounts`);
                logJson('auth_ready', { existingTelegramUsers: Number(u.rows[0].c), existingProjects: Number(p.rows[0].c), loginAccounts: Number(a.rows[0].c), hashing: pw.algorithm(), cookieSameSite: sameSite, secureCookie });
            } catch (e) { logJson('auth_ready', { hashing: pw.algorithm(), cookieSameSite: sameSite, secureCookie }); }
            if (pw.algorithm() !== 'argon2id') console.error('WARNING: the "argon2" package could not be loaded; passwords are hashed with scrypt. Run "npm install" so Argon2id is used.');
            const timer = setInterval(() => {
                loginByTg.sweep(); loginByIp.sweep(); adminDenyLog.sweep(); adminWrites.sweep();
                const cutoff = new Date(Date.now() - 24 * 3600 * 1000);
                q(`DELETE FROM auth_sessions WHERE expires_at < $1 OR (revoked_at IS NOT NULL AND revoked_at < $1)`, [cutoff]).catch(() => {});
            }, 10 * 60 * 1000);
            timer.unref();
        } catch (e) {
            authReady = false;
            console.error('Auth setup failed (login stays CLOSED for normal users; nothing was changed):', String(e && e.message).slice(0, 300));
        }
    }

    return {
        SUPER_ADMIN_TELEGRAM_ID, init, mountRoutes, requireAuth, requireTelegram, requireSuperAdmin,
        helpers: { q, audit, ready, clientIp, noStore, fail, guard, accountView, ACCOUNT_COLS, revokeSessions, isAdminId, parseTelegramId, logJson, hashAlgorithm: pw.algorithm }
    };
}

module.exports = { createAuth, SUPER_ADMIN_TELEGRAM_ID, parseTelegramId };
