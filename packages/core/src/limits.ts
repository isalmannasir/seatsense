import { db } from "./db";

/**
 * Counts one hit against `key` and says whether it is within `limit` per `windowSec`.
 * One atomic upsert, so parallel requests on different serverless instances can't slip past the limit.
 */
export async function allow(key: string, limit: number, windowSec: number, now = new Date()): Promise<boolean> {
  const reset = new Date(now.getTime() + windowSec * 1000);
  const rows = await db().$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("key", "count", "resetAt") VALUES (${key}, 1, ${reset})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."resetAt" <= ${now} THEN 1 ELSE "RateLimit"."count" + 1 END,
      "resetAt" = CASE WHEN "RateLimit"."resetAt" <= ${now} THEN ${reset} ELSE "RateLimit"."resetAt" END
    RETURNING "count"`;
  return Number(rows[0]?.count ?? 0) <= limit;
}

/** Limits used by the web app. Numbers are per window. */
export const LIMITS = {
  signInPerEmail: [10, 15 * 60],
  signInPerIp: [30, 15 * 60],
  signUpPerIp: [5, 60 * 60],
  forgotPerIp: [10, 60 * 60],
  forgotPerEmail: [3, 60 * 60],
  aiSearchPerIp: [20, 60 * 60], // past this, search still works with the rule parser
  checkInPerOrg: [600, 60],
} as const satisfies Record<string, readonly [number, number]>;
