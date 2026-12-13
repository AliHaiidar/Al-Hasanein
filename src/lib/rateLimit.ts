import { AppError } from "@/lib/errors";
import * as rateLimitRepository from "@/repositories/rateLimitRepository";

export interface RateLimitRule {
  /** Key prefix, for example "login" -> "login:<ip>". */
  name: string;
  limit: number;
  windowSeconds: number;
}

export const RULES = {
  /** NFR-013: block admin login from an IP for 15 minutes after 5 failed attempts. */
  adminLoginFailures: { name: "login", limit: 5, windowSeconds: 15 * 60 },
  /** NFR-013: at most 10 order lookups per IP per hour (every lookup counts). */
  orderTracking: { name: "track", limit: 10, windowSeconds: 60 * 60 },
} satisfies Record<string, RateLimitRule>;

const RATE_LIMITED_MESSAGE = "محاولات كثيرة، يرجى المحاولة لاحقاً";

/** Throws 429 (with Retry-After) while the key has reached its limit. Changes nothing. */
export async function assertNotLimited(rule: RateLimitRule, id: string): Promise<void> {
  const state = await rateLimitRepository.peek(keyFor(rule, id));
  if (!state || state.count < rule.limit) return;

  const secondsLeft = Math.ceil((state.reset_at.getTime() - Date.now()) / 1000);
  if (secondsLeft <= 0) return;
  throw new AppError(429, "RATE_LIMITED", RATE_LIMITED_MESSAGE, undefined, {
    "Retry-After": String(secondsLeft),
  });
}

/** Counts one failure; reaching the limit starts a full block window. */
export async function recordFailure(rule: RateLimitRule, id: string): Promise<number> {
  const state = await rateLimitRepository.hit(keyFor(rule, id), rule.limit, rule.windowSeconds, true);
  return state.count;
}

/**
 * Counts this request and throws 429 (with Retry-After) once the count is above the limit
 * within the current fixed window. Used where every request counts, not only failures.
 */
export async function consume(rule: RateLimitRule, id: string): Promise<void> {
  const state = await rateLimitRepository.hit(keyFor(rule, id), rule.limit, rule.windowSeconds, false);
  if (state.count <= rule.limit) return;
  const secondsLeft = Math.max(1, Math.ceil((state.reset_at.getTime() - Date.now()) / 1000));
  throw new AppError(429, "RATE_LIMITED", RATE_LIMITED_MESSAGE, undefined, {
    "Retry-After": String(secondsLeft),
  });
}

function keyFor(rule: RateLimitRule, id: string): string {
  return `${rule.name}:${id}`;
}
