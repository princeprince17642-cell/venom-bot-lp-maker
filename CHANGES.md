# Change list — Telegram-ID auth, Super Admin, password login, existing-user migration

## New files
| File | Purpose |
|---|---|
| `auth.js` | Telegram identity check, Super Admin, sessions/cookies, login/logout/status, rate limiting, lock-out, audit |
| `admin.js` | Super Admin API: summary, list/search, lookup, create, reset password, activate/deactivate, delete login, audit |
| `auth-password.js` | Argon2id (scrypt fallback) hashing, password/User-ID policy, generators |
| `auth-schema.js` | Idempotent, additive, transactional migration (3 new tables) |
| `auth-ui.js` | Login screen, "account not created"/"disabled" screens, Super Admin dashboard |
| `scripts/auth-migration-report.js` | Read-only pre-deploy report of existing users/pages |
| `test/*`, `AUTH_GUIDE.md`, `CHANGES.md`, `TEST_REPORT.md` | Tests (incl. test-only shims) and docs |

## Modified files
| File | Change |
|---|---|
| `server.js` | creates the auth module; private routes use `requireAuth` instead of `requireTelegramAuth`; `validateInitData` also returns `auth_date`; mounts `/api/auth/*`, `/api/admin/*`, `/auth-ui.js`; runs `auth.init()` after `projects.init()`; `/api/me` returns role |
| `projects.js` | **additions only (45 lines, 0 removed)**: 3 Super-Admin routes (list a user's pages, page detail, pause/activate); passes `requireSuperAdmin`/`audit` through `setup()` |
| `index.html` | loads `auth-ui.js`; private data requested only after the server confirms identity; 401 → login screen |
| `projects-ui.js` | on `401 login_required` signals the login screen (1 hunk) |
| `package.json` | `argon2` as *optional* dependency; `test`/`auth:report` scripts |
| `.env.example`, `README_CLIENT_BOT.md` | optional variables / pointer to this guide |

**Byte-identical to the original:** `integrations.js`, `landing-page.js`, `landing-templates.js`, `secure.js`, `project-schema.js` (all Meta Pixel/CAPI, tracking, invite-link, schema and encryption code).

## Database migration (runs automatically at start-up, after existing init)
Creates — only if missing, in one transaction (all-or-nothing):
* `auth_accounts` (id, user_id, user_id_lower **unique**, telegram_id **unique**, password_hash, status active|disabled, failed_attempts, locked_until, created_by, created_at, updated_at, password_changed_at, last_login_at, linked_at, disabled_at)
* `auth_sessions` (token_hash **unique** — SHA-256 of the cookie token, account_id → auth_accounts ON DELETE CASCADE, telegram_id, created/expires/last_seen/revoked, ip, user_agent)
* `auth_audit_log` (created_at, actor, action, target, ip, detail JSON — secrets are filtered out)
* indexes for the above.

It **never** alters, drops or updates `users`, `projects`, `orders`, `transactions`, `landing_selections`, visitors, join events, stats or any other table. `auth_accounts.telegram_id` has no foreign key to `users` (a login may be created for someone who has not used the bot yet). If the migration fails, nothing is created, existing features keep working, and login stays closed (fail-closed). Rollback = `DROP TABLE auth_sessions, auth_audit_log, auth_accounts;` (no other table depends on them).

Linking an existing user = the login row shares the user's Telegram ID. On first successful login `linked_at` is set and `users` is upserted by Telegram ID (name refresh only — the same call the app already makes on every write), so no duplicate user or project is ever created.


## Admin Users & Landing-Page Control extension (2026-12-03)

The uploaded baseline already contained the Telegram-ID Super Admin gate and user-account management. This extension reuses that system and does not create a second admin identity or duplicate database tables.

### Updated
- `admin.js`: user list and user detail now include database-backed unique visitor, JOIN NOW click, and Telegram join-request totals across the user's pages. Search and existing account lifecycle controls remain unchanged.
- `projects.js`: added Super-Admin-only project settings PATCH route, daily analytics route (7–365 day range), and daily event aggregation from `track_events` / `join_events`. Settings are saved through the existing validator and ownership-aware store update. Pixel changes are revalidated against the saved encrypted CAPI token. Secret tokens and bot/channel numeric credentials are not returned or editable through this editor.
- `auth-ui.js`: admin entry is labelled `USERS`; admin Users and User Details views include the exact Telegram Support link. User details include aggregate metrics. Project details include live public URL, safe settings editor, daily analytics, campaign/UTM breakdowns, CAPI event summary, and explicit distinction between join requests and confirmed memberships.

### Database
No migration or new table is required. Existing `users`, `projects`, `track_events`, `join_events`, `visitors`, `project_history`, and `capi_log` are reused.

### Verification performed for this extension
- `node --check` passed for every JavaScript file in the uploaded project.
- Static checks confirmed the fixed Super Admin ID, `requireSuperAdmin` route guard, admin edit/daily routes, exact support URL, existing project validator use, and event-table-backed user metrics.
- The ZIP supplied for this turn does not contain the `test/` directory referenced by `package.json`; therefore `npm test` cannot run (`test/backend.test.js` missing). No live PostgreSQL, Telegram, or Meta CAPI integration test was run in this environment.
