'use strict';
// Database tables for Telegram-ID based login accounts, sessions and the admin audit log.
//
// SAFETY CONTRACT (checked by the test-suite):
//  * ADDITIVE ONLY: creates new tables/indexes. It never alters, drops, truncates or updates
//    `users`, `projects`, `orders`, `transactions`, `landing_selections` or any tracking table.
//  * Idempotent: every statement is CREATE ... IF NOT EXISTS, so it is safe to run on every start-up.
//  * Atomic: all statements run in ONE transaction. If anything fails, nothing is created and the
//    app keeps running (login stays closed rather than half-configured).
//  * `auth_accounts.telegram_id` deliberately has NO foreign key to `users`: the Admin may create a login for a
//    Telegram ID that has never opened the bot yet. Existing users/projects are linked purely by Telegram ID.
//  * Timestamps are written by the application (no NOW() defaults) so the same SQL runs on every engine.

const STATEMENTS = [
    `CREATE TABLE IF NOT EXISTS auth_accounts (
        id                  BIGSERIAL PRIMARY KEY,
        user_id             TEXT NOT NULL,
        user_id_lower       TEXT NOT NULL,
        telegram_id         BIGINT NOT NULL,
        password_hash       TEXT NOT NULL,
        status              TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
        failed_attempts     INTEGER NOT NULL DEFAULT 0,
        locked_until        TIMESTAMPTZ,
        created_by          BIGINT NOT NULL,
        created_at          TIMESTAMPTZ NOT NULL,
        updated_at          TIMESTAMPTZ NOT NULL,
        password_changed_at TIMESTAMPTZ NOT NULL,
        last_login_at       TIMESTAMPTZ,
        linked_at           TIMESTAMPTZ,
        disabled_at         TIMESTAMPTZ
    )`,
    `CREATE UNIQUE INDEX IF NOT EXISTS ux_auth_accounts_user_id ON auth_accounts (user_id_lower)`,
    `CREATE UNIQUE INDEX IF NOT EXISTS ux_auth_accounts_telegram ON auth_accounts (telegram_id)`,

    `CREATE TABLE IF NOT EXISTS auth_sessions (
        id            BIGSERIAL PRIMARY KEY,
        token_hash    TEXT NOT NULL,
        account_id    BIGINT NOT NULL REFERENCES auth_accounts(id) ON DELETE CASCADE,
        telegram_id   BIGINT NOT NULL,
        created_at    TIMESTAMPTZ NOT NULL,
        expires_at    TIMESTAMPTZ NOT NULL,
        last_seen_at  TIMESTAMPTZ NOT NULL,
        revoked_at    TIMESTAMPTZ,
        ip            TEXT NOT NULL DEFAULT '',
        user_agent    TEXT NOT NULL DEFAULT ''
    )`,
    `CREATE UNIQUE INDEX IF NOT EXISTS ux_auth_sessions_token ON auth_sessions (token_hash)`,
    `CREATE INDEX IF NOT EXISTS idx_auth_sessions_account ON auth_sessions (account_id)`,

    `CREATE TABLE IF NOT EXISTS auth_audit_log (
        id                 BIGSERIAL PRIMARY KEY,
        created_at         TIMESTAMPTZ NOT NULL,
        actor_telegram_id  BIGINT,
        action             TEXT NOT NULL,
        target_telegram_id BIGINT,
        target_user_id     TEXT,
        ip                 TEXT NOT NULL DEFAULT '',
        detail             TEXT NOT NULL DEFAULT '{}'
    )`,
    `CREATE INDEX IF NOT EXISTS idx_auth_audit_created ON auth_audit_log (created_at DESC)`
];

// `db` is a pg Pool (production) or any object with query() (+ optional connect() for a dedicated client).
async function initAuthSchema(db) {
    const client = typeof db.connect === 'function' ? await db.connect() : db;
    try {
        await client.query('BEGIN');
        try {
            for (const sql of STATEMENTS) await client.query(sql);
            await client.query('COMMIT');
        } catch (e) {
            try { await client.query('ROLLBACK'); } catch (_) { /* ignore */ }
            throw e;
        }
    } finally {
        if (client !== db && typeof client.release === 'function') client.release();
    }
}

module.exports = { initAuthSchema, STATEMENTS };
