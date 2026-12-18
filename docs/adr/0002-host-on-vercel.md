# ADR 0002: Host SeatSense on Vercel with Neon Postgres

Status: proposed (same setup Muhammad chose for SupportIQ on 17 Dec)

- Two Vercel projects from this repo: `apps/web` (Next.js) and `services/ai` (FastAPI on the Python runtime).
- Postgres from Neon via the Vercel Marketplace; `scripts/vercel-build.sh` runs migrations on build.
- Production domain placeholder: `seatsense.nexlsolutions.com` (to confirm with Muhammad).
- Seat holds stay in Postgres (ADR 0001), so no Redis is needed for launch.
