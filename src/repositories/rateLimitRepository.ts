import { prisma } from "@/lib/db";
import type { DbClient } from "@/repositories/transaction";

export interface RateLimitState {
  count: number;
  reset_at: Date;
}

/** Current counter for a key, or null if there is none. Does not change anything. */
export function peek(key: string, db: DbClient = prisma): Promise<RateLimitState | null> {
  return db.rateLimit.findUnique({ where: { key }, select: { count: true, reset_at: true } });
}

/**
 * Adds one to the counter in a single atomic statement (safe under concurrent requests).
 * - No row, or the window has ended: the count restarts at 1 and a new window begins.
 * - When `blockOnLimit` is true and this hit reaches `limit`, the window restarts from now,
 *   so the key stays blocked for a full window after the last allowed attempt (NFR-013).
 * Times are UTC, like the timestamps Prisma writes.
 */
export async function hit(
  key: string,
  limit: number,
  windowSeconds: number,
  blockOnLimit: boolean,
  db: DbClient = prisma,
): Promise<RateLimitState> {
  const rows = await db.$queryRaw<RateLimitState[]>`
    INSERT INTO "rateLimit" ("key", "count", "reset_at")
    VALUES (${key}, 1, (now() AT TIME ZONE 'UTC') + ${windowSeconds}::int * interval '1 second')
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE
        WHEN "rateLimit"."reset_at" <= (now() AT TIME ZONE 'UTC') THEN 1
        ELSE "rateLimit"."count" + 1
      END,
      "reset_at" = CASE
        WHEN "rateLimit"."reset_at" <= (now() AT TIME ZONE 'UTC')
          THEN (now() AT TIME ZONE 'UTC') + ${windowSeconds}::int * interval '1 second'
        WHEN ${blockOnLimit}::boolean AND "rateLimit"."count" + 1 >= ${limit}::int
          THEN (now() AT TIME ZONE 'UTC') + ${windowSeconds}::int * interval '1 second'
        ELSE "rateLimit"."reset_at"
      END
    RETURNING "count", "reset_at"`;
  return rows[0];
}
