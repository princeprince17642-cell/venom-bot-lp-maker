const express = require('express');
const path = require('path');
const crypto = require('crypto');
const { Pool } = require('pg');
const { LANDING_TEMPLATES, findTemplate, renderLandingTemplate } = require('./landing-templates');
const projectsModule = require('./projects');
const { createAuth } = require('./auth');
const { mountAdmin } = require('./admin');
const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));


// Secrets are read from Railway Variables (never hardcode them)
const BOT_TOKEN = process.env.BOT_TOKEN;
const DATABASE_URL = process.env.DATABASE_URL;

if (!BOT_TOKEN) {
    console.error("ERROR: BOT_TOKEN environment variable is missing. Add it in Railway > Variables.");
    process.exit(1);
}

const PUBLIC_BASE_URL = String(process.env.PUBLIC_BASE_URL || '').replace(/\/$/, '');
if (!PUBLIC_BASE_URL) { console.error('ERROR: PUBLIC_BASE_URL environment variable is missing.'); process.exit(1); }

// ---------- Database (PostgreSQL) ----------

let pool = null;
let dbReady = false;

if (DATABASE_URL) {
    const useSsl = !DATABASE_URL.includes('railway.internal') && !DATABASE_URL.includes('localhost');
    pool = new Pool({
        connectionString: DATABASE_URL,
        ssl: useSsl ? { rejectUnauthorized: false } : false
    });
    pool.on('error', (err) => console.error('Database pool error:', err.message));
} else {
    console.error("WARNING: DATABASE_URL is missing. Database-backed client features are disabled. Add it in Railway > Variables.");
}

async function initDatabase() {
    if (!pool) return;
    try {
        await pool.query(`CREATE TABLE IF NOT EXISTS users (
            telegram_id BIGINT PRIMARY KEY,
            first_name TEXT NOT NULL DEFAULT '',
            last_name TEXT NOT NULL DEFAULT '',
            username TEXT NOT NULL DEFAULT '',
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`);
        await pool.query(`CREATE TABLE IF NOT EXISTS transactions (
            id BIGSERIAL PRIMARY KEY,
            telegram_id BIGINT NOT NULL REFERENCES users(telegram_id),
            type TEXT NOT NULL,
            amount NUMERIC(12,2) NOT NULL,
            status TEXT NOT NULL DEFAULT 'completed',
                        note TEXT NOT NULL DEFAULT '',
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            order_id BIGINT
        )`);
        await pool.query(`CREATE TABLE IF NOT EXISTS orders (
            id BIGSERIAL PRIMARY KEY,
            telegram_id BIGINT NOT NULL REFERENCES users(telegram_id),
            service_name TEXT NOT NULL DEFAULT '',
            amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
            status TEXT NOT NULL DEFAULT 'pending',
            refunded_at TIMESTAMPTZ,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            note TEXT NOT NULL DEFAULT '',
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`);
        await pool.query(`CREATE INDEX IF NOT EXISTS idx_transactions_user ON transactions (telegram_id)`);
        await pool.query(`CREATE INDEX IF NOT EXISTS idx_orders_user ON orders (telegram_id, created_at DESC)`);
        await pool.query(`CREATE TABLE IF NOT EXISTS landing_selections (
            telegram_id BIGINT PRIMARY KEY REFERENCES users(telegram_id),
            template_key TEXT NOT NULL,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`);
        dbReady = true;
        console.log('Client database ready');
    } catch (e) {
        console.error('Database init failed:', e.message);
    }
}

// Creates the user on first visit, or refreshes their Telegram name/username.
// "db" can be the pool or a client that is inside a transaction.
async function ensureUser(db, tgUser) {
    const result = await db.query(
        `INSERT INTO users (telegram_id, first_name, last_name, username)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (telegram_id) DO UPDATE
           SET first_name = EXCLUDED.first_name,
               last_name  = EXCLUDED.last_name,
               username   = EXCLUDED.username,
               updated_at = NOW()
         RETURNING telegram_id`,
        [tgUser.id, tgUser.first_name || '', tgUser.last_name || '', tgUser.username || '']
    );
    return result.rows[0];
}

// ---------- Telegram authentication ----------

// Validates Telegram Web App initData using the bot token (HMAC-SHA256).
// Returns the Telegram user object if valid, otherwise null.
function validateInitData(initData) {
    if (!initData || typeof initData !== 'string') return null;

    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    if (!hash) return null;
    params.delete('hash');

    const dataCheckString = Array.from(params.entries())
        .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
        .map(([key, value]) => `${key}=${value}`)
        .join('\n');

    const secretKey = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
    const calculated = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

    const a = Buffer.from(calculated, 'hex');
    const b = Buffer.from(hash, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    // Reject very old sessions (24 hours)
    const authDate = Number(params.get('auth_date'));
    if (!authDate || Date.now() / 1000 - authDate > 86400) return null;

    try {
        const user = JSON.parse(params.get('user'));
        // auth_date is added so the Super Admin check can apply a shorter freshness window than the 24h default.
        return user && user.id ? Object.assign({}, user, { auth_date: authDate }) : null;
    } catch (e) {
        return null;
    }
}

// Authentication + authorization (Telegram identity, Super Admin, password login sessions) lives in auth.js.
//  * requireAuth  : every private dashboard / project route (Super Admin by Telegram ID, everyone else needs a login session)
//  * public routes (landing pages, tracking, webhooks, /health, template previews) intentionally have NO auth.
const auth = createAuth({
    getDb: () => pool,
    isDbReady: () => dbReady,
    validateInitData,
    ensureUser: (u) => ensureUser(pool, u),
    publicBaseUrl: PUBLIC_BASE_URL
});
const requireAuth = auth.requireAuth;


// ---------- Helpers ----------

function orderCode(id) {
    return 'VLP-' + String(id).padStart(6, '0');
}

function parseId(value) {
    const n = Number(value);
    return Number.isSafeInteger(n) && n > 0 ? n : null;
}

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// ---------- Landing page designs ----------

// Public: list of the four designs (name + tagline only)
app.get('/api/landing/templates', (req, res) => {
    res.json({ ok: true, templates: LANDING_TEMPLATES });
});

// Public: full, responsive demo page of one design (used for previews inside iframes)
app.get('/preview/landing/:key', (req, res) => {
    const thumb = req.query.thumb === '1';      // dashboard thumbnails: frozen (no animation) + cacheable
    const html = renderLandingTemplate(req.params.key, undefined, { thumb });
    if (!html) return res.status(404).send('Design not found');
    res.set('Cache-Control', thumb ? 'public, max-age=300' : 'no-store');
    res.type('html').send(html);
});

// The design the logged-in user has selected (null if none yet)
app.get('/api/landing/selection', requireAuth, async (req, res) => {
    if (!pool || !dbReady) {
        return res.status(503).json({ ok: false, error: 'Temporarily unavailable' });
    }
    try {
        const r = await pool.query(
            `SELECT template_key FROM landing_selections WHERE telegram_id = $1`,
            [req.tgUser.id]
        );
        const key = r.rows.length ? r.rows[0].template_key : null;
        res.json({ ok: true, selected: key && findTemplate(key) ? key : null });
    } catch (err) {
        console.error('Selection error:', err.message);
        res.status(500).json({ ok: false, error: 'Could not load your selected design' });
    }
});

// Save (or change) the selected design
app.post('/api/landing/select', requireAuth, async (req, res) => {
    if (!pool || !dbReady) {
        return res.status(503).json({ ok: false, error: 'Temporarily unavailable' });
    }
    const key = String((req.body && req.body.template) || '');
    if (!findTemplate(key)) {
        return res.status(400).json({ ok: false, error: 'Unknown design.' });
    }
    try {
        await ensureUser(pool, req.tgUser);
        await pool.query(
            `INSERT INTO landing_selections (telegram_id, template_key)
             VALUES ($1, $2)
             ON CONFLICT (telegram_id) DO UPDATE
               SET template_key = EXCLUDED.template_key, updated_at = NOW()`,
            [req.tgUser.id, key]
        );
        res.json({ ok: true, selected: key });
    } catch (err) {
        console.error('Select design error:', err.message);
        res.status(500).json({ ok: false, error: 'Could not save your design. Please try again.' });
    }
});

// ---------- Profile, wallet, stats ----------

// Logged-in user's Telegram profile (verified on the backend)
app.get('/api/me', requireAuth, (req, res) => {
    const u = req.tgUser;
    res.json({
        ok: true,
        user: {
            id: u.id,
            firstName: u.first_name || '',
            lastName: u.last_name || '',
            username: u.username || '',
            photoUrl: u.photo_url || ''
        },
        role: req.isSuperAdmin ? 'admin' : 'user',
        isSuperAdmin: !!req.isSuperAdmin,
        loginUserId: req.auth && req.auth.userId ? req.auth.userId : null
    });
});

// Logged-in user's transaction history (latest 100).
const CREDIT_TYPES = ['refund', 'payment', 'service_credit'];

app.get('/api/transactions', requireAuth, async (req, res) => {
    if (!pool || !dbReady) {
        return res.status(503).json({ ok: false, error: 'Transactions are temporarily unavailable' });
    }
    try {
        const list = await pool.query(
            `SELECT id, type, amount, status, note, created_at
             FROM transactions WHERE telegram_id = $1
             ORDER BY created_at DESC, id DESC LIMIT 100`,
            [req.tgUser.id]
        );
        res.json({
            ok: true,
            transactions: list.rows.map(r => ({
                id: String(r.id),
                type: r.type,
                direction: CREDIT_TYPES.includes(r.type) ? 'credit' : 'debit',
                amount: Number(r.amount),
                status: r.status,
                note: r.note || '',
                createdAt: r.created_at
            }))
        });
    } catch (err) {
        console.error('Transactions error:', err.message);
        res.status(500).json({ ok: false, error: 'Could not load transactions' });
    }
});

// ---------- Orders ----------

function formatOrder(r) {
    return {
        id: String(r.id),
        orderCode: orderCode(r.id),
        serviceName: r.service_name,
        amount: Number(r.amount),
        status: r.status,
        note: r.note || '',
        refundedAt: r.refunded_at,
        createdAt: r.created_at,
        updatedAt: r.updated_at
    };
}

// All orders of the logged-in user (newest first). New orders appear here automatically.
app.get('/api/orders', requireAuth, async (req, res) => {
    if (!pool || !dbReady) {
        return res.status(503).json({ ok: false, error: 'Orders are temporarily unavailable' });
    }
    try {
        const list = await pool.query(
            `SELECT id, service_name, amount, status, note, refunded_at, created_at, updated_at
             FROM orders WHERE telegram_id = $1
             ORDER BY created_at DESC, id DESC LIMIT 300`,
            [req.tgUser.id]
        );
        res.json({ ok: true, orders: list.rows.map(formatOrder) });
    } catch (err) {
        console.error('Orders error:', err.message);
        res.status(500).json({ ok: false, error: 'Could not load your orders' });
    }
});

// Details of ONE order. A user can only open their own orders.
app.get('/api/orders/:id', requireAuth, async (req, res) => {
    if (!pool || !dbReady) {
        return res.status(503).json({ ok: false, error: 'Orders are temporarily unavailable' });
    }
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ ok: false, error: 'Invalid order id.' });
    try {
        const found = await pool.query(
            `SELECT id, service_name, amount, status, note, refunded_at, created_at, updated_at
             FROM orders WHERE id = $1 AND telegram_id = $2`,
            [id, req.tgUser.id]
        );
        if (!found.rows.length) return res.status(404).json({ ok: false, error: 'Order not found.' });

        const tx = await pool.query(
            `SELECT id, type, amount, status, created_at
             FROM transactions WHERE telegram_id = $1 AND order_id = $2
             ORDER BY created_at, id`,
            [req.tgUser.id, id]
        );
        res.json({
            ok: true,
            order: formatOrder(found.rows[0]),
            transactions: tx.rows.map(t => ({
                id: String(t.id),
                type: t.type,
                direction: CREDIT_TYPES.includes(t.type) ? 'credit' : 'debit',
                amount: Number(t.amount),
                status: t.status,
                createdAt: t.created_at
            }))
        });
    } catch (err) {
        console.error('Order details error:', err.message);
        res.status(500).json({ ok: false, error: 'Could not load this order' });
    }
});

// ---------- Client bot /start webhook ----------
// Keep this route public: Telegram calls it directly. Log every update so webhook
// delivery can be diagnosed from Railway Deploy Logs without exposing bot tokens.
app.get('/health', (_req, res) => res.status(200).json({ ok: true, service: 'venom-landing-page-bot' }));

app.post('/api/client-bot-webhook', async (req, res) => {
    const update = req.body || {};
    const message = update.message || update.edited_message || null;
    const updateType = message ? 'message' : Object.keys(update)[0] || 'unknown';
    console.log('[telegram-webhook] received', JSON.stringify({
        update_id: update.update_id ?? null,
        update_type: updateType,
        has_text: !!(message && typeof message.text === 'string'),
        command: message && typeof message.text === 'string' ? message.text.trim().split(/\s+/)[0].slice(0, 32) : null
    }));

    try {
        if (message && typeof message.text === 'string' && /^\/start(?:\s|$)/.test(message.text.trim())) {
            if (!message.chat || !message.chat.id) {
                console.error('[telegram-webhook] /start update has no chat id');
                return res.status(200).json({ ok: true });
            }
            const payload = {
                chat_id: message.chat.id,
                text: 'Welcome to Venom Landing Page Bot. Open your landing-page workspace below.',
                reply_markup: { inline_keyboard: [[{ text: 'Open Dashboard', web_app: { url: PUBLIC_BASE_URL } }]] }
            };
            const response = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok || result.ok !== true) {
                console.error('[telegram-webhook] sendMessage failed', JSON.stringify({ status: response.status, description: result.description || 'Telegram returned an unsuccessful response' }));
            } else {
                console.log('[telegram-webhook] /start reply sent successfully');
            }
        }
        return res.status(200).json({ ok: true });
    } catch (err) {
        console.error('[telegram-webhook] handler error:', err && err.message ? err.message : String(err));
        // Return 200 after logging to avoid Telegram retry storms for a permanent sendMessage error.
        return res.status(200).json({ ok: true });
    }
});

// Login / logout / status, and the Super Admin user-management API.
auth.mountRoutes(app);
mountAdmin(app, auth);
app.get('/auth-ui.js', (req, res) => {
    res.set('Cache-Control', 'no-cache');
    res.type('application/javascript');
    res.sendFile(path.join(__dirname, 'auth-ui.js'));
});

const projects = projectsModule.setup(app, {
    getPool: () => pool,
    isDbReady: () => dbReady,
    requireTelegramAuth: requireAuth,
    requireSuperAdmin: auth.requireSuperAdmin,
    audit: auth.helpers.audit,
    ensureUser: (u) => ensureUser(pool, u),
    findTemplate,
    baseUrl: PUBLIC_BASE_URL,
    mainBotToken: BOT_TOKEN
});
const PORT = process.env.PORT || 3000;
app.listen(PORT, async () => {
    console.log(`Server running on port ${PORT}`);

    await initDatabase();
    await projects.init();
    await auth.init();      // additive, idempotent login-account tables (never touches existing data)
    // Register and verify the main client-bot webhook on every deployment.
    try {
        const webhookUrl = `${PUBLIC_BASE_URL}/api/client-bot-webhook`;
        const setResponse = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/setWebhook`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: webhookUrl, allowed_updates: ['message'], drop_pending_updates: false })
        });
        const setResult = await setResponse.json().catch(() => ({}));
        console.log('[telegram-webhook] setWebhook result:', JSON.stringify({ http_status: setResponse.status, ...setResult }));
        console.log('[telegram-webhook] expected URL:', webhookUrl);

        const infoResponse = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getWebhookInfo`);
        const infoResult = await infoResponse.json().catch(() => ({}));
        if (infoResult.ok && infoResult.result) {
            const info = infoResult.result;
            console.log('[telegram-webhook] verified info:', JSON.stringify({
                url: info.url,
                expected_url_matches: info.url === webhookUrl,
                pending_update_count: info.pending_update_count,
                last_error_date: info.last_error_date || null,
                last_error_message: info.last_error_message || null
            }));
        } else {
            console.error('[telegram-webhook] getWebhookInfo failed:', JSON.stringify(infoResult));
        }
    } catch (e) {
        console.error('[telegram-webhook] startup registration error:', e && e.message ? e.message : String(e));
    }
});
