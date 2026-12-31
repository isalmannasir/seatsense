# Deploying SeatSense (Vercel + Neon, free plans)

See ADR 0002 for why. Nothing here runs without Muhammad's go-ahead.

## Projects

| Vercel project | Root Directory | Framework | Region |
|---|---|---|---|
| `seatsense-web` | `apps/web` | Next.js | `iad1` (set in vercel.json) |
| `seatsense-ai` | `services/ai` | Other (Python, FastAPI) | `iad1` (set in vercel.json) |

Neon database `seatsense-db`, region AWS US East 1 (N. Virginia), connected to `seatsense-web` from the
Storage tab. That adds `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct, used for migrations).

## Environment variables

`seatsense-web`:

| Variable | Value |
|---|---|
| `DATABASE_URL`, `DATABASE_URL_UNPOOLED` | Added by the Neon integration |
| `TICKET_SIGNING_SECRET` | Random 32+ characters (`openssl rand -base64 32`). Never change it after launch, or issued QR codes stop scanning. |
| `PUBLIC_BASE_URL` | `https://seatsense.nexlsolutions.com` |
| `AI_SERVICE_URL` | The `seatsense-ai` production URL |
| `AI_SERVICE_TOKEN` | Random 32+ characters, the same value on both projects |
| `APP_CITY`, `APP_TIMEZONE` | Launch city and its IANA zone. Defaults: New York, America/New_York |
| `RESEND_API_KEY`, `EMAIL_DOMAIN` | Password reset emails. Same Resend account as SupportIQ, with its own verified domain such as `seatsense-mail.nexlsolutions.com`. Without them, the forgot-password page says reset isn't switched on. |
| `PLATFORM_ADMIN_EMAILS` | Comma-separated emails of SeatSense staff who approve new organisers at `/admin/organisers` and get an email for each sign-up. |
| `LEGAL_ADDRESS` | The company's postal address, shown on the privacy and terms pages. |
| `STRIPE_SECRET_KEY` | Card payments. Start with the test key (`sk_test_…`) from Stripe › Developers › API keys; switch to the live key at launch. Without it, checkout stays in test mode and says so. |
| `STRIPE_WEBHOOK_SECRET` | The `whsec_…` signing secret of the webhook below. |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_MESSAGING_SERVICE_SID` | Optional. Without them, fans send reminders from their own phone. |

`seatsense-ai`:

| Variable | Value |
|---|---|
| `AI_SERVICE_TOKEN` | Same as on `seatsense-web` |
| `ANTHROPIC_BASE_URL` | The shared AI budget check's URL |
| `ANTHROPIC_API_KEY` | The SeatSense token issued by the budget check (not the real Anthropic key) |
| `APP_TIMEZONE` | Same as on `seatsense-web` |

Without `AI_SERVICE_URL`, search still works with the rule parser.

## Checks after a deploy

- `GET /api/health` on both projects returns `status: ok`.
- `/?q=live music this weekend under $50` shows chips; the AI service log shows token usage.
- Book a seat in test mode, open the ticket, check it in from Organiser > event > Check-in.

## Data

Production starts empty, and `seedDemo` refuses to run there (it wipes every table). Loading demo events on the
live site needs Muhammad's yes, and must happen before any real data exists.

## Stripe webhook

In Stripe › Developers › Webhooks, add an endpoint `https://seatsense.nexlsolutions.com/api/stripe/webhook` (snapshot events) for
`checkout.session.completed`, `checkout.session.expired`, `checkout.session.async_payment_succeeded` and
`checkout.session.async_payment_failed`. Copy its signing secret into `STRIPE_WEBHOOK_SECRET`. Tickets also appear when the fan
returns from Stripe, so a slow webhook never leaves a paid fan without tickets.
