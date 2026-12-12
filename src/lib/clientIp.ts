/**
 * The caller's IP, used as the rate-limit key (NFR-013).
 *
 * Behind a proxy, `X-Forwarded-For` is "<client>, <proxy 1>, ...". A caller can put anything at
 * the start of it, so we count `TRUSTED_PROXY_HOPS` entries from the END (the part our own
 * proxies wrote). Default 1. Measure Railway's real value before relying on it in production.
 */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const entries = forwarded
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean);
    if (entries.length > 0) {
      const index = Math.max(0, entries.length - trustedHops());
      return entries[index].slice(0, 100);
    }
  }
  return request.headers.get("x-real-ip")?.trim().slice(0, 100) || "unknown";
}

function trustedHops(): number {
  const hops = Number(process.env.TRUSTED_PROXY_HOPS ?? "1");
  return Number.isInteger(hops) && hops >= 1 ? hops : 1;
}
