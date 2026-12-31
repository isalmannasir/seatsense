# ADR 0002: Host SeatSense on Vercel with Neon Postgres (free plans)

Status: accepted (Muhammad approved free hosting for all products on 24 Dec 2026; SupportIQ runs the same way)

- Two Vercel projects from this repo: `seatsense-web` (Root Directory `apps/web`, framework Next.js) and
  `seatsense-ai` (Root Directory `services/ai`, FastAPI on the Python runtime). Root Directory must be set,
  or the build fails (that's what broke SupportIQ's first builds).
- Region: Vercel `iad1` and Neon `aws-us-east-1` (N. Virginia), because the audience is in the US.
- Postgres from Neon (free plan) via the Vercel Marketplace. `scripts/vercel-build.sh` runs migrations on the
  direct `DATABASE_URL_UNPOOLED`; the app uses the pooled `DATABASE_URL`.
- No cron jobs: Vercel's free plan runs them at most once a day. Nothing needs one. Expired holds count as free
  wherever they're read (ADR 0001), expired splits are closed when anyone opens them, and texts are sent with
  `after()` right after the request that queues them.
- Seat holds stay in Postgres (ADR 0001), so no Redis.
- Claude calls go through the shared AI budget check (nexl-software-house `services/ai-budget`), set with
  `ANTHROPIC_BASE_URL` and a SeatSense-only `ANTHROPIC_API_KEY` on `seatsense-ai`. The real Anthropic key is
  never stored in a SeatSense project.
- Production domain placeholder: `seatsense.nexlsolutions.com` (Muhammad creates the DNS record).

Free-plan limits that matter: Neon pauses the database after 5 idle minutes (first request then takes about a
second) and has 100 compute-hours a month; Vercel Hobby functions run up to 60 s.
