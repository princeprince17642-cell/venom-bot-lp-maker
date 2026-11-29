# GDX Client Landing Bot

This is a client-facing copy derived from the supplied `LP-ADMIN-BOT-GOKU001` project. It keeps the existing landing-page template renderer, project creation/management UI, Telegram join-request tracking, Meta CAPI integration, campaign attribution, client-owned project analytics, Orders view and Account transaction history.

## Dashboard sections
- Home
- Landing Page
- Orders
- Account (Telegram profile + Transaction History only)

Wallet balance, deposits, deposit history, gift codes, customer support, wallet statistics, admin gift-code tools, admin order creation/refunds, legacy file-based client creation, and the old raw Meta webhook were removed from this client build.

## Environment variables
Copy `.env.example` to your Railway Variables manually. Required: `BOT_TOKEN`, `DATABASE_URL`, `PUBLIC_BASE_URL`, `TOKEN_ENCRYPTION_KEY`. The main bot token is read from `BOT_TOKEN`; each landing-page project still uses its own Telegram bot token, stored encrypted by the existing project engine.

## Important deployment notes
1. Deploy this as a **new Railway service with a separate, empty PostgreSQL database**. Do not point it at the existing production database.
2. Set `PUBLIC_BASE_URL` to the new service's HTTPS domain. The bot webhook is registered to `/api/client-bot-webhook`.
3. Set the Telegram bot's Menu Button / Web App URL to `PUBLIC_BASE_URL` in BotFather if you want the dashboard to open directly from the bot menu. `/start` also replies with an Open Dashboard button.
4. `TOKEN_ENCRYPTION_KEY` must be a stable 32-byte hex key. Back it up securely; changing it makes previously encrypted project bot/CAPI tokens unreadable.
5. The project engine creates its own project/tracking tables on startup. Test with a test Telegram channel and Meta Test Events before accepting real client traffic.

## Scope and verification
This is a source-code trim, not a claim of live integration verification. Real PostgreSQL, Telegram webhooks, invite-link approval, Meta CAPI and browser flows must be tested on the new staging service before clients use it. The supplied ZIP did not include the referenced `tests/` or `scripts/` directories, so no test suite is claimed as passed.
