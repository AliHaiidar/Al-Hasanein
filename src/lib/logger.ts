import { getRequestContext } from "@/lib/requestContext";

/**
 * Structured logger: one JSON object per line on stdout/stderr, which Railway's log viewer
 * can search and filter (for example `@level:error` or `@request_id:<id>`).
 *
 * Every line carries the current request_id and staff_id when there is one (NFR-033).
 * Sensitive fields are redacted by key name before anything is written (NFR-033): never log
 * a password, token, cookie, customer phone, address or email.
 */

type Level = "debug" | "info" | "warn" | "error";
export type LogFields = Record<string, unknown>;

const LEVELS: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };

const SENSITIVE_KEY =
  /pass(word)?|secret|token|authorization|cookie|session|phone|address|email|^q$/i;

const MAX_DEPTH = 5;

function minLevel(): number {
  const configured = (process.env.LOG_LEVEL ?? "info").toLowerCase() as Level;
  return LEVELS[configured] ?? LEVELS.info;
}

export function redact(value: unknown, depth = 0): unknown {
  if (value === null || typeof value !== "object") return value;
  if (depth >= MAX_DEPTH) return "[TRUNCATED]";
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Error) return serializeError(value);
  if (Array.isArray(value)) return value.map((item) => redact(item, depth + 1));

  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    out[key] = SENSITIVE_KEY.test(key) ? "[REDACTED]" : redact(item, depth + 1);
  }
  return out;
}

/** Name, message, stack, plus Prisma's error code when there is one. */
export function serializeError(err: unknown): LogFields {
  if (!(err instanceof Error)) return { message: String(err) };
  const code = (err as { code?: unknown }).code;
  return {
    name: err.name,
    message: err.message,
    ...(typeof code === "string" ? { code } : {}),
    stack: err.stack,
  };
}

function write(level: Level, msg: string, fields?: LogFields): void {
  if (LEVELS[level] < minLevel()) return;
  const context = getRequestContext();
  const line = JSON.stringify({
    time: new Date().toISOString(),
    level,
    msg,
    ...(context ? { request_id: context.requestId, staff_id: context.staffId } : {}),
    ...(fields ? (redact(fields) as LogFields) : {}),
  });
  if (level === "error" || level === "warn") console.error(line);
  else console.log(line);
}

export const logger = {
  debug: (msg: string, fields?: LogFields) => write("debug", msg, fields),
  info: (msg: string, fields?: LogFields) => write("info", msg, fields),
  warn: (msg: string, fields?: LogFields) => write("warn", msg, fields),
  error: (msg: string, fields?: LogFields) => write("error", msg, fields),
};
