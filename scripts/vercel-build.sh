#!/usr/bin/env bash
# Vercel build for apps/web: run database migrations, then build the web app.
set -euo pipefail
cd "$(dirname "$0")/.."

# Neon on Vercel provides a pooled DATABASE_URL and a direct DATABASE_URL_UNPOOLED.
# Migrations need the direct connection.
MIGRATE_URL="${DATABASE_URL_UNPOOLED:-${DATABASE_URL:-}}"
if [ -z "$MIGRATE_URL" ]; then
  echo "ERROR: DATABASE_URL is not set for this Vercel project."
  echo "Connect the Neon database under Storage (it adds DATABASE_URL), then redeploy."
  exit 1
fi

DATABASE_URL="$MIGRATE_URL" pnpm --filter @seatsense/core exec prisma migrate deploy
pnpm turbo run build --filter=@seatsense/web
