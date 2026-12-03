# Venom Landing Page Bot

Client-facing Telegram Mini App for selecting landing-page templates, creating tracked Telegram landing pages, and viewing orders.

## Login & Super Admin
Access is controlled by Telegram identity: Telegram ID `8343576029` is the Super Admin (opens the Admin Dashboard automatically); all other users sign in with a User ID + password created by the Admin. See `AUTH_GUIDE.md` (how to create users, existing-user migration, Railway notes) and `CHANGES.md`.

## Dashboard
- Landing Page: preview templates, select a design, use BUY NOW to open the landing-page creation form, and manage existing pages.
- Orders: view orders associated with created landing pages.

The Home and Account sections have been removed from the client dashboard. The interface is branded independently as Venom Landing Page Bot.

## Important payment note
The supplied project does not contain a payment gateway or checkout integration. In the current implementation, BUY NOW opens the page-creation form; it does not charge the user. The existing project engine records a landing-page order at amount 0 with completed status when a page is created. Do not advertise paid checkout until a payment provider, pricing rules, and verified payment callback flow are implemented.

## Environment variables
Required: `BOT_TOKEN`, `DATABASE_URL`, `PUBLIC_BASE_URL`, `TOKEN_ENCRYPTION_KEY`. The main bot token is read from `BOT_TOKEN`; each landing-page project uses its own Telegram bot token, stored encrypted.

## Deployment notes
1. Deploy as a separate Railway service with a separate PostgreSQL database.
2. Set `PUBLIC_BASE_URL` to the new service's HTTPS domain. The webhook is registered at `/api/client-bot-webhook`.
3. Keep `TOKEN_ENCRYPTION_KEY` stable and backed up. Changing it makes previously encrypted project tokens unreadable.
4. Test with a test Telegram channel and Meta Test Events before accepting real client traffic.

## Verification scope
Source-level syntax and UI wiring checks should be run before deployment. Live Telegram, PostgreSQL, channel webhook, and Meta CAPI integrations require staging credentials and cannot be verified from this ZIP alone.
