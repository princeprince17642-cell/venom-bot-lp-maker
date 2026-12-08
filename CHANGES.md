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

---

# Admin Users management (Users tab, per-user pages, edit, date-filtered analytics, Telegram Support)

| File | Change (additive) |
|---|---|
| `admin.js` | `GET /api/admin/users` now also returns registration date, account status, total visitors, join clicks and joinings per user (falls back to the old list if the tracking tables are unavailable) |
| `projects.js` | + `store.listOwnedWithTotals`, `store.getRangeAnalytics`, pure helpers `parseRange` / `shapeRange`; `GET /api/admin/projects/:id/analytics?from&to&all`; `PATCH /api/admin/projects/:id` (same validation as the owner's edit; owner, bot token and channel ID cannot change); admin page list now carries per-page totals. User-facing routes are untouched |
| `auth-ui.js` | Users tab in the bottom nav (added only after the server says state=admin), Users table + search, user details, landing page management, edit form with live-page verification, date-filtered analytics, small Telegram Support button (https://t.me/iamgoku007) |
| `test/` | `backend.test.js`, `ui.test.js` + test-only shims (express, pg) and screenshots. `npm test`, `npm run test:ui` |

No database migration is needed. No new environment variable. Counting rule: **Telegram joinings = join requests received by the page's bot through an invite link created by that page.** A button click is never counted as a joining. Confirmed channel membership is not measurable with join-request webhooks and is never estimated.

## Admin: bot access, tokens and permissions
* `GET /api/admin/projects/:id/credentials` (Super Admin only): returns the page's saved bot token and Meta CAPI token on demand. Never part of any list/detail response; `Cache-Control: no-store`; every reveal is written to the activity log (no token in the log). The webhook secret is stored only as a hash and cannot be shown. Passwords are hashed and can never be viewed (use Reset Password).
* `POST /api/admin/projects/:id/check` (Super Admin only): live bot / channel-admin / invite-link permission / webhook check.
* UI: "BOT ACCESS AND PERMISSIONS" card on the landing page screen; tokens auto-hide after 30 seconds.

---

# Super Admin page control, VENOM branding, 15 new designs

| File | Change |
|---|---|
| `landing-templates.js` | Renders every design through the same function (preview = published page = downloaded HTML). Adds the line **ads setup by VENOM** at the very bottom of all designs. The 4 original designs keep byte-identical markup and CSS; only that line (and a small colour rule for it) is added. |
| `landing-templates-extra.js` (new) | 15 high-glow designs: Neon Pulse, Cyber Blue, Toxic Green, Inferno, Golden Royal, Ice Crystal, Hot Pink Rave, Galaxy Purple, Sunset Blaze, Emerald Laser, Plasma Orange, Rainbow Glow, Royal Sapphire, Crimson Noir, Aqua Wave. Animated glow borders, floating light orbs, pulsing emblem, shimmering headline, sheen on the JOIN button (all switched off for reduced-motion). 5 layouts. |
| footer | Every design ends with `ads setup by VENOM` and, below it, a glowing `POWERED BY GDX STORE` line. |
| `landing-page.js`, `projects.js` | Allowed design keys now come from the catalogue (19). |
| `projects.js` (admin, additive) | `GET /api/admin/projects` (search/filter all pages), `GET /api/admin/users/:id/orders`, `POST /api/admin/projects/:id/preview` (unsaved changes, saves nothing), `POST/DELETE /api/admin/projects/:id/logo`. All behind `requireSuperAdmin`; every change is written to history and the activity log. |
| `auth-ui.js` | Admin: ALL LANDING PAGES search, design list of 19, logo upload/remove, PREVIEW CHANGES, SAVE & PUBLISH with live-page verification (checks text and design), orders card. |
| `projects-ui.js`, `index.html` | Show all designs (was capped at 4); accent colours for new designs. |
| `test/` | `npm test` (backend, 36 checks), `npm run test:ui` (browser, 28 checks; needs Playwright). Test-only shims, not used in production. |

No database migration and no new environment variable. No existing table or row is touched.

## VDE ADS badge (final)
`landing-templates.js` (shared renderer, so preview / live page / downloaded HTML all match, all 19 designs):
the "ads setup by VENOM" line is removed. The branding block is now, top to bottom:
1. glowing badge `𝐀𝐃𝐒 𝐌𝐀𝐍𝐀𝐆𝐄𝐃 𝐁𝐘 " 𝐕𝐃𝐄 𝐀𝐃𝐒"` -> https://t.me/+omBgv6JWQt44YzE9 (new tab, `rel="noopener noreferrer"`), 20% larger than the first version (font 11px -> 13.2px, padding 7x16 -> 8.4x19.2)
2. small lowercase caption `click to contact`
3. `POWERED BY GDX STORE` (unchanged)
Tests: `node test/backend.test.js`, `python3 test/vde_test.py <dir with rendered .html files>`.

## Smoothness fix
Measured under 6x CPU throttling: the new glow designs ran at 20-32 fps (the originals at 55-58). Cause: animations that repaint every frame
(moving gradient borders, animated box-shadow / text-shadow, a filter on an animating headline, large animated light orbs).
Now: all glows are static; the only motion is a transform-based shine on the JOIN button, an opacity pulse on the GDX line, and drifting light on
large desktop screens only. Result: 60 fps on all 19 designs under the same throttle. Motion is off for visitors who prefer reduced motion.
Files: `landing-templates.js`, `landing-templates-extra.js` (CSS only; markup, text and links unchanged).

## Dashboard smoothness (final) - landing pages back to full quality
The earlier "smoothness fix" lowered the landing-page quality, which was the wrong place to fix it. Reverted: every landing page (live, preview, download)
is again exactly the full-quality animated design. The real cause of the dashboard hang: the dashboard created one live, animated page per design for
its thumbnails (19 at once, ~140 running animations). Now:
- thumbnails use `/preview/landing/:key?thumb=1` = same design, frozen (no animation), cacheable; they load only when scrolled into view
  (`server.js`, `landing-templates.js` (new `thumb` option), `index.html`, `projects-ui.js`);
- the single big Live Preview, the full-screen preview and published pages keep all animations.
Measured with 4x/6x CPU throttle: dashboard 20 fps -> 60 fps.


## v1.2 - unlimited landing pages + analytics accuracy

**Issue 1 - project limit removed** (`projects.js`)
- Removed `MAX_PROJECTS_PER_USER = 20` and its check in `POST /api/projects`; `/api/projects/config` now returns `maxProjects: null`.
- `GET /api/projects` accepts optional `?limit=&offset=` (returns `total`); without them it returns everything, so the existing UI is unchanged.
- `listOwned` / `getOverview` rewritten as grouped queries (no per-page correlated sub-selects) so hundreds or thousands of pages load quickly.

**Issue 2 - analytics** (`projects.js`, `landing-page.js`, `projects-ui.js`)
- An expired-link attempt was counted as a JOIN NOW click and then counted again by the page's automatic retry. Now only the accepted tap counts.
- Page retry logic allows up to 3 automatic retries (previously a retry after a session refresh could stop at "One moment please...").
- Daily counters and the 30-day stats now use the same day boundary as the dashboard (`ANALYTICS_TIMEZONE`) instead of the database server's `CURRENT_DATE`.
- "Your Landing Pages" join totals now come from `join_events` (the real rows), not from the daily counter.
- New dashboard data: `joinSources` (every Join Request explained: from a visitor with a recorded click / via a link another visitor already opened / no click record), `joinedClickers`, and `clickerJoinRate` (people-based, never above 100%). `joinRequestRate` is kept and now says it can pass 100%.
- No schema change. Telegram webhook, idempotency, Meta CAPI and attribution logic are untouched.
- Tests: `npm run test:e2e` (needs a THROWAWAY PostgreSQL in DATABASE_URL). Last run: `test/LAST_TEST_RUN.txt`.
