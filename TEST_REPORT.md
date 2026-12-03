# TEST REPORT

Run: 2026-12-02T12:22:21.739Z (backend) / 2026-12-02T12:22:13.583Z (UI). Node v22, headless Chromium 1243.

**Backend: 78 PASS / 0 FAIL (of 78)  ·  Browser UI: 15 PASS / 0 FAIL (of 15)**

## What the tests ran against — read this first
The sandbox had **no internet, no npm registry, no PostgreSQL**. So the real `server.js`, `auth*.js`, `admin.js`, `projects.js` and the real
frontend were run as a child process over **real HTTP** (and a real Chromium browser), on top of **test-only stand-ins** in `test/shims/`:
* a minimal Express-4-compatible HTTP layer (instead of `express`),
* a `pg`-compatible adapter backed by **SQLite** (instead of PostgreSQL/`pg`) that translates the PostgreSQL dialect,
* a preload that fakes outbound Telegram/Meta HTTP calls.

The *legacy* database was created by running the **original, untouched** app (the uploaded ZIP) on that stack — its real schema DDL executed —
then seeded with 4 existing Telegram users, 5 landing pages, orders, visitors, join events, stats and a saved design. The new version was then started on that same database.
Passwords were hashed with the **scrypt fallback** (the `argon2` package could not be installed here).

## Backend results


### 0. Legacy database (state BEFORE the auth system existed)

| ID | Test | Result |
|---|---|---|
| M01 | legacy DB has no auth tables before migration | **PASS** |
| M02 | legacy seed: 4 Telegram users, 5 projects with orders/visitors/join events/stats | **PASS** |

### 1. Migration on start-up (additive, safe, idempotent)

| ID | Test | Result |
|---|---|---|
| M03 | auth tables created (auth_accounts, auth_sessions, auth_audit_log) | **PASS** |
| M04 | start-up report shows existing users/projects and 0 login accounts | **PASS** |
| M05 | EVERY legacy table is byte-identical after migration (users, projects, visitors, join_events, stats, orders, ...) | **PASS** |
| M06 | no schema change to legacy tables (column lists identical) | **PASS** |

### 2. Super Admin recognition (Telegram ID 8343576029) and privilege-escalation attempts

| ID | Test | Result |
|---|---|---|
| A01 | Super Admin Telegram ID is recognised automatically (state=admin, no password) | **PASS** |
| A02 | Super Admin can open the admin API (summary) | **PASS** |
| A03 | another Telegram ID (valid initData) gets 403 on every admin endpoint | **PASS** |
| A04 | forged initData (admin ID, wrong hash) is rejected: 401 | **PASS** |
| A05 | initData signed with a different bot token is rejected | **PASS** |
| A06 | admin ID in header / query / body does NOT elevate a normal user | **PASS** |
| A07 | no initData (opened outside Telegram) -> 401 telegram_required on private + admin routes | **PASS** |
| A08 | expired initData (>24h) rejected for normal users | **PASS** |
| A09 | Super Admin initData older than 4h -> 401 initdata_expired (shorter window for the highest privilege) | **PASS** |
| A10 | Super Admin opens normal dashboard APIs without a password (own projects only) | **PASS** |
| A11 | Super Admin does not need (and cannot get) a login account / login | **PASS** |

### 3. Admin creates users; existing-user detection; validation; uniqueness

| ID | Test | Result |
|---|---|---|
| U01 | lookup of an EXISTING Telegram ID shows the pages that will be linked (no account yet) | **PASS** |
| U02 | lookup of a brand-new Telegram ID says existingUser=false | **PASS** |
| U03 | admin creates login for existing user (custom User ID + generated password) -> credentials shown once | **PASS** |
| U04 | password is stored ONLY as a salted hash (argon2id/scrypt), never plaintext | **PASS** |
| U05 | creating the login did NOT create/duplicate/alter the user or projects | **PASS** |
| U06 | User ID is unique, case-insensitively (409) | **PASS** |
| U07 | one login per Telegram ID (409) and it names the existing account | **PASS** |
| U08 | input validation: bad Telegram ID / User ID / weak password / injection strings -> 400 | **PASS** |
| U09 | admin sets a manual strong password; auto-generated User ID works | **PASS** |
| U10 | admin user list: accounts + search by Telegram ID / User ID / name; filters; no hashes | **PASS** |
| U11 | search is injection-safe (SQL metacharacters are literals) | **PASS** |

### 4. Password login, Telegram binding, existing-user linking, data isolation

| ID | Test | Result |
|---|---|---|
| L01 | before login: existing user has no access to private APIs; status = login_required | **PASS** |
| L02 | wrong password rejected with a generic message | **PASS** |
| L03 | correct login: session cookie is HttpOnly + Secure + SameSite + Path=/ + Max-Age, no Domain, __Host- prefixed | **PASS** |
| L04 | the session token is stored hashed (DB never contains the raw cookie value) | **PASS** |
| L05 | EXISTING landing pages appear after login (same project IDs, same public URLs) | **PASS** |
| L06 | status = authenticated; linking recorded (linked_at set); user row not duplicated | **PASS** |
| L07 | ownership unchanged: projects still owned by the ORIGINAL Telegram ID | **PASS** |
| L08 | bob logs in and sees only his page | **PASS** |
| L09 | IDOR: user A cannot read/modify/delete/inspect user B's project (404), and B's data is untouched | **PASS** |
| L10 | A's list never contains B's pages/orders | **PASS** |
| L11 | session cookie is bound to the Telegram account: replaying Alice's cookie with Bob's / Mallory's initData -> 401 | **PASS** |
| L12 | cookie alone is not enough: valid session cookie WITHOUT initData -> 401 | **PASS** |
| L13 | cannot log in with ANOTHER person's Telegram account (right User ID + right password, wrong Telegram) -> generic 401, owner not locked out | **PASS** |
| L14 | unknown User ID gives the SAME response as a wrong password (no user enumeration) | **PASS** |
| L15 | SQL-injection style User IDs / passwords cannot log in | **PASS** |
| L16 | no-account Telegram user (existing bot user without a login) -> state=no_account; cannot reach data | **PASS** |
| L17 | brand-new Telegram user (Eve) logs in: user row created exactly once, zero pages | **PASS** |

### 5. Brute-force protection

| ID | Test | Result |
|---|---|---|
| B01 | account lock after 5 wrong passwords (owner's Telegram); correct password refused while locked | **PASS** |
| B02 | lock expires; correct password then works and counters reset | **PASS** |
| B03 | per-Telegram-ID rate limit: 429 after 8 attempts in 10 minutes | **PASS** |

### 6. Password reset, disable/enable, sessions, logout, expiry

| ID | Test | Result |
|---|---|---|
| R01 | admin resets password: old password fails, new works, old session is signed out immediately | **PASS** |
| R02 | reset clears a lock-out | **PASS** |
| R03 | disable: user is signed out at once, login refused (403 after correct password), status=disabled, projects untouched | **PASS** |
| R04 | re-activate: user can log in again and sees the same page | **PASS** |
| R05 | status validation | **PASS** |
| R06 | absolute session expiry is enforced server-side | **PASS** |
| R07 | idle session timeout (24h without use) is enforced | **PASS** |
| R08 | logout revokes the session on the server (a copied cookie stops working) and clears the cookie | **PASS** |
| R09 | logout requires the custom header (CSRF guard) | **PASS** |
| R10 | max 5 concurrent sessions per account (oldest dropped) | **PASS** |

### 7. Delete login account; re-link restores the same pages

| ID | Test | Result |
|---|---|---|
| D01 | sessions/accounts survive a server restart (DB-backed); migration is idempotent on re-run | **PASS** |
| D02 | delete requires typing the exact User ID | **PASS** |
| D03 | deleting the login keeps ALL landing pages & data; user can no longer log in | **PASS** |
| D04 | admin can still see the existing user (now without login) with their pages, and re-create the login | **PASS** |
| D05 | re-linked user gets the SAME original pages back (no duplicates) | **PASS** |
| D06 | ownership invariants: all project owners + all legacy tables unchanged by the whole auth workflow (create/login/reset/disable/delete/relink) (only the 1 new Eve user row added) | **PASS** |

### 8. Admin project inspection & management

| ID | Test | Result |
|---|---|---|
| P01 | Super Admin can list any user's landing pages | **PASS** |
| P02 | normal user cannot use the admin project endpoints even for their OWN project | **PASS** |
| P03 | admin pauses a page -> public URL stops serving; re-activate -> serves again; ownership unchanged | **PASS** |

### 9. Public routes, webhooks and tracking stay open WITHOUT login

| ID | Test | Result |
|---|---|---|
| W01 | public landing page /p/:id opens with NO Telegram data and NO cookie (Meta Ads visitors) | **PASS** |
| W02 | unknown / paused pages 404; /health, template list and design preview are public | **PASS** |
| W03 | per-project Telegram webhook /api/tg/:id is NOT behind login (still protected by its own secret token) | **PASS** |
| W04 | main bot webhook /api/client-bot-webhook answers /start publicly and the reply carries the dashboard button | **PASS** |
| W05 | tracking / invite-link routes are not gated by login (they may fail on SQLite-only SQL, but never with an auth error) | **PASS** |
| W06 | login/status endpoints themselves require valid Telegram identity (no anonymous probing) | **PASS** |

### 10. Global invariants

| ID | Test | Result |
|---|---|---|
| G02 | no password hash / plaintext password in ANY HTTP response of the whole run | **PASS** |
| G03 | credential responses are never cacheable (Cache-Control: no-store) | **PASS** |
| G04 | audit log records admin actions & logins without secrets | **PASS** |
| G05 | NO plaintext password appears in the database file or in the server logs | **PASS** |
| G06 | server never crashed (no unhandled rejection / exit) during the entire run | **PASS** |

## Browser UI results (headless Chromium, mobile viewport, faked `Telegram.WebApp` with signed initData)

| ID | Test | Result |
|---|---|---|
| UI01 | Super Admin is recognised and lands on the Admin Dashboard automatically (no password) | **PASS** |
| UI02 | dashboard lists existing Telegram users (incl. those without a login yet) and search works | **PASS** |
| UI03 | XSS: a hostile Telegram name is shown as text and never executes | **PASS** |
| UI04 | Create User: lookup shows existing pages; credentials shown ONCE; Done wipes them | **PASS** |
| UI05 | user detail: reset password gives a new one-time credential; deactivate/activate; pages listed | **PASS** |
| UI06 | project detail opens for admin (details + pause button; analytics shown as unavailable on SQLite stand-in) | **PASS** |
| UI07 | existing user with NO login sees "ACCOUNT NOT CREATED" + their Telegram ID + contact-Admin text, no data | **PASS** |
| UI08 | login screen is shown to a user with an account; wrong password -> error, stays on login | **PASS** |
| UI09 | correct login opens the dashboard with the user's previously saved design + LOGOUT button | **PASS** |
| UI10 | reload keeps the user logged in (server-side session cookie) | **PASS** |
| UI11 | session revoked server-side mid-use -> next private call shows the login screen again | **PASS** |
| UI12 | logout button signs out; reopening shows the login screen | **PASS** |
| UI13 | another Telegram account cannot use Alice's credentials in the UI | **PASS** |
| UI14 | disabled account sees "ACCOUNT DISABLED" | **PASS** |
| UI15 | opened outside Telegram -> "OPEN IN TELEGRAM", nothing private requested | **PASS** |

Screenshots: `test/screenshots/`.


## Mapping to the requested test list
| Requested | Evidence |
|---|---|
| Super Admin recognition with 8343576029 | A01, A02, A10, UI01 |
| Another Telegram ID cannot access Admin | A03–A07, A06 (header/query/body spoofing), P02 |
| Admin creates a user | U03, U09, UI04 |
| User ID uniqueness | U06 (case-insensitive), U07 |
| Correct login / incorrect rejected | L02, L03, UI08, UI09 |
| Existing Telegram user linking | U01, U03, L05, L06, D05, UI04 |
| Existing landing pages appear after login | L05 (same IDs + public URLs, saved design, orders), D05 |
| Existing ownership unchanged | U05, L07, D03, D06, M05 (hash of every legacy table) |
| User A cannot access User B | L09 (10 routes, 404 + data untouched), L10, L11, L13 |
| Password reset | R01, R02, UI05 |
| Disabled user cannot log in | R03, R04, UI14 |
| Session expiry and logout | R06, R07, R08, R09, UI10–UI12 |
| Public landing pages work without login | W01, W02 |
| Telegram webhook / join-request tracking | W03, W04, W05 + unchanged-code proof below (**end-to-end NOT run**) |
| Meta Pixel / CAPI remain functional | unchanged-code proof below (**NOT run**) |
| Existing analytics intact | unchanged-code proof below + M05 (stats rows byte-identical) (**analytics queries NOT run**) |

### Unchanged-code proof for tracking / CAPI / analytics
`integrations.js` (Meta CAPI), `landing-page.js`, `landing-templates.js`, `secure.js`, `project-schema.js` are **byte-identical** to the uploaded original (`cmp`).
`projects.js` differs from the original by **45 added lines and 0 removed lines** (the Super-Admin routes + two pass-through lines in `setup()`); no tracking, invite-link, join-request or CAPI function was touched.
`server.js` changes are limited to the diff listed in `CHANGES.md` (middleware swap, route mounting, init order). The webhook routes `/api/client-bot-webhook` and `/api/tg/:id` have no auth middleware (W03/W04).

## NOT tested / could not be tested here (be aware before going live)
1. **Real PostgreSQL.** The new migration and queries were written for PostgreSQL but executed only on SQLite via a translator. Specific untested risks: `FULL OUTER JOIN` list query, parameter type inference, the `BEGIN/COMMIT` migration through a real `pg` client. Run on a **staging copy of your database first**.
2. **Real `argon2` package** (Argon2id). Not installable here; the scrypt fallback was exercised instead. The Argon2 code path is ~6 lines using the library's documented API but is unrun.
3. **Real Express 4** (a shim was used). The routes use only basic Express features, but it was not run on the genuine library.
4. **End-to-end join tracking**: visitor tracking (`/api/track/:id/view`, `/api/invite/:id`) returns 500 on the SQLite stand-in (PostgreSQL-only SQL such as `xmax`); a real `chat_join_request` → Meta CAPI delivery; CAPI retries; analytics/overview endpoints (`date_trunc`, `generate_series`). Only "reachable without login" and "code unchanged" are proven. Test these on staging with Meta **Test Events**.
5. **Admin page analytics view** shows "analytics unavailable" on SQLite; on PostgreSQL it uses the same `getAnalytics` as the owner view (not run).
6. **"My Landing Pages" screen inside the browser** (uses PostgreSQL-only `/api/landing-pages`); the same data was verified through `/api/projects`, `/api/services`, `/api/my-orders`.
7. **A real Telegram client**: initData was signed by the test harness with the same algorithm as Telegram. Not verified: Telegram Web iframe cookie behaviour (`SameSite=None; Partitioned`), Telegram's in-app browser on iOS/Android.
8. **Multi-instance deployments**: login rate-limit counters are in memory (per process). Account lock-out, sessions and audit are in the database.
9. No load/performance testing, no external penetration test.


## 2026-12-03 extension verification note

The source ZIP supplied for the Users / admin project-management extension did not include the `test/` directory, although `package.json` references `test/backend.test.js` and `test/ui.test.js`. Running `npm test` therefore stops with `MODULE_NOT_FOUND` before executing tests. For this extension, all project JavaScript files passed `node --check`, and source-level assertions passed for the fixed Super Admin ID, server-side admin guard, admin project PATCH/daily routes, exact support URL, existing project validation, and database-backed visitor/click/join-request aggregates. Real PostgreSQL, Telegram, and Meta CAPI integration remain unverified.
