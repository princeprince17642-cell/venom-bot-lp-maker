# Login system — Admin guide

## How identity works
* **Super Admin = Telegram ID `8343576029`** (fixed in `auth.js`). The server recognises it from Telegram's signed
  `initData`; there is no password and no way to claim it from a request. Opening the bot with that account opens the
  **Admin Dashboard** automatically (button **ADMIN** in the header reopens it).
* **Everyone else** needs a login (User ID + password) that **you** create. A login is bound to exactly one Telegram ID:
  it only works from that Telegram account, and every later request must carry both the session cookie and that
  Telegram account's signed identity.
* **Public pages are untouched**: `/p/<id>`, tracking, JOIN NOW invite links, the Telegram webhooks and `/health` need no login.

## Create a user (and generate a password)
1. Open the bot with Telegram `8343576029` → Admin Dashboard.
2. **+ CREATE USER**.
3. Enter the user's **Telegram ID**. If they already use the bot, a green box says
   *"Existing user found … N existing landing pages will appear automatically after they log in."*
4. Leave **User ID** empty (auto `venom-xxxxxx`) or type your own (4–32 chars: letters, numbers, `.` `-` `_`).
5. Leave **Password** empty (auto-generated, e.g. `apLA-JVDq-6Daq-4LiY`) or type one (10+ chars, letter + number).
6. **CREATE ACCOUNT** → copy the User ID and password (**COPY MESSAGE TO SHARE**). The password is shown **once**; only a hash is stored.
7. Send them the details privately.

Where to find a user's Telegram ID: the dashboard already lists every Telegram user who has used the bot (badge **NO LOGIN**) — tap one → **CREATE LOGIN FOR THIS USER** pre-fills the ID. Users without a login can also see their own Telegram ID on the "Account not created" screen and send it to you.

## How an existing user gets their old landing pages back
Nothing is copied or moved. Pages are owned by the Telegram ID, which never changes. After you create the login:
open bot → enter User ID + password → all original pages, orders, analytics, Meta Pixel/CAPI settings and saved design are there.
Until you create their login they see **"Account not created — contact the Admin"** (their public pages keep running and tracking).

## Other actions (tap a user)
* **Reset password** – new one-time password; the user is signed out everywhere and any lock-out is cleared.
* **Deactivate / Activate** – deactivating signs the user out immediately and blocks login.
* **Delete login account** – removes the login only (type the User ID to confirm). **Landing pages and data are kept**; create a new login later to re-link.
* **Landing pages** – inspect any user's pages (details, history, public link) and **pause/activate** a page.
* **Activity log** – who created/reset/disabled what, logins, failed logins, blocked attempts (never contains passwords).

## Railway
* **No new required variables.** Existing: `BOT_TOKEN`, `DATABASE_URL`, `PUBLIC_BASE_URL` (must be `https://…`), `TOKEN_ENCRYPTION_KEY`.
* Run `npm install` (installs `argon2` for Argon2id; if it cannot build, the app falls back to scrypt and says so in the logs and on the dashboard).
* Optional: `SESSION_TTL_HOURS` (168), `SESSION_IDLE_HOURS` (24), `ADMIN_INITDATA_MAX_AGE_SEC` (14400), `LOGIN_MAX_FAILURES` (5), `LOGIN_LOCK_MINUTES` (15), `COOKIE_SAMESITE` (none|lax|strict).

## ⚠ Rollout warning
From the moment this version is live, **existing users cannot open their dashboard until you create their login** (their public pages and tracking keep working). Before deploying run `npm run auth:report` (read-only) to list every existing user and page count, then create logins right after deploying — ideally deploy to a staging copy first.

## Security summary
Argon2id (scrypt fallback) hashes · 256-bit random session tokens stored hashed · `__Host-` cookie, HttpOnly, Secure, SameSite=None+Partitioned (Telegram Web needs this; CSRF is covered because every private call also needs the Telegram header) · 7-day absolute / 24h idle sessions · sessions revoked on password reset, disable, delete, logout · per-Telegram-ID (8/10min) and per-IP (100/10min) login limits · account lock after 5 wrong passwords (only the real owner's Telegram can trigger it, so strangers cannot lock someone out) · identical error for unknown user / wrong password / wrong Telegram account · all SQL parameterised · admin endpoints re-check the Super Admin ID on every request · Super Admin's Telegram session must be < 4h old · audit log without secrets.
