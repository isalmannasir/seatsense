# Run SeatSense locally

You need Node 22, pnpm 10, Python 3.12 or newer, and Postgres 16.

```bash
# 1. Database
createuser ss --pwprompt                     # password: ss
createdb seatsense -O ss
export DATABASE_URL=postgresql://ss:ss@localhost:5432/seatsense

# 2. Install, migrate, load demo data
pnpm install
pnpm --filter @seatsense/core exec prisma migrate deploy
pnpm --filter @seatsense/core seed          # wipes the database first

# 3. AI service (optional; without it search uses the built-in rule parser)
cd services/ai && python -m venv .venv && . .venv/bin/activate && pip install -e ".[dev]"
AI_SERVICE_TOKEN=local-token uvicorn app.main:app --port 8000   # needs ANTHROPIC_API_KEY for Claude

# 4. Web app
AI_SERVICE_URL=http://localhost:8000 AI_SERVICE_TOKEN=local-token pnpm --filter @seatsense/web dev
```

Demo accounts (password `seatsense-demo-1`): fan `zara@seatsense.demo`, organiser `organiser@seatsense.demo`.

| Page | URL |
|---|---|
| AI discover | `/discover?q=something fun with friends this weekend, live music, under $50` |
| Seat map | `/events/sufi-nights-live?group=4&budget=5000` |
| Tickets | `/tickets` |
| Organiser sales | `/organiser` → Sufi Nights Live |

## Tests

| What | Command |
|---|---|
| Core (seat holds, pricing, split, dashboard; needs Postgres) | `pnpm test` |
| AI service | `cd services/ai && pytest -q` |
| End-to-end in a browser | `pnpm --filter @seatsense/web e2e` (build first) |

## Environment

| Variable | Where | What |
|---|---|---|
| `DATABASE_URL` | web | Postgres |
| `TICKET_SIGNING_SECRET` | web | Signs QR codes. Required in production. |
| `AI_SERVICE_URL`, `AI_SERVICE_TOKEN` | web | Query understanding service |
| `PUBLIC_BASE_URL` | web | Base for pay and ticket links in text messages |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_BASE_URL` | ai | Claude access. In production both point at the shared AI budget check (see deploy.md). |
| `AI_SERVICE_TOKEN` | web, ai | Shared token between the web app and the AI service |
| `APP_CITY`, `APP_TIMEZONE`, `APP_CURRENCY` | web, ai | Market settings (defaults: New York, America/New_York, USD) |
| `TWILIO_*` | web | Optional automatic text reminders |
