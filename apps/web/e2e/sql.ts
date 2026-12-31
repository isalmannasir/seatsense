import { createRequire } from "node:module";
import { resolve } from "node:path";

// The Prisma client can't load inside Playwright's test runner, so tests that need to set up
// data directly use plain SQL through the core package's pg driver.
type PgClient = { connect(): Promise<void>; query(text: string, params: unknown[]): Promise<{ rows: unknown[] }>; end(): Promise<void> };
const pg = createRequire(resolve(process.cwd(), "../../packages/core/package.json"))("pg") as { Client: new (o: { connectionString: string }) => PgClient }; // Playwright runs from apps/web

export async function sql<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const client = new pg.Client({ connectionString: process.env["DATABASE_URL"] ?? "postgresql://ss:ss@localhost:5432/seatsense" });
  await client.connect();
  try {
    return (await client.query(text, params)).rows as T[];
  } finally {
    await client.end();
  }
}

/** All tests sign in from 127.0.0.1, so long runs reach the per-address sign-in limit. */
export const resetRateLimits = () => sql(`DELETE FROM "RateLimit"`);
