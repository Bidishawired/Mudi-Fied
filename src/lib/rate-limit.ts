/**
 * Lightweight sliding-window in-memory rate limiter for auth and AI routes.
 * Limits per IP/actor key without external Redis dependencies.
 */

interface RateBucket {
  timestamps: number[];
}

const globalForRate = globalThis as unknown as {
  __mudiRateBuckets?: Map<string, RateBucket>;
};

function getBuckets(): Map<string, RateBucket> {
  if (!globalForRate.__mudiRateBuckets) {
    globalForRate.__mudiRateBuckets = new Map();
  }
  return globalForRate.__mudiRateBuckets;
}

export function getClientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) {
    const first = fwd.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.headers.get("x-real-ip")?.trim() || "local";
}

export function checkRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
}): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const buckets = getBuckets();
  const now = Date.now();
  const cutoff = now - params.windowMs;

  const existing = buckets.get(params.key) ?? { timestamps: [] };
  existing.timestamps = existing.timestamps.filter((ts) => ts > cutoff);

  if (existing.timestamps.length >= params.limit) {
    const oldest = existing.timestamps[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + params.windowMs - now) / 1000));
    buckets.set(params.key, existing);
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  existing.timestamps.push(now);
  buckets.set(params.key, existing);

  // Periodic cleanup if map grows large
  if (buckets.size > 2000) {
    for (const [k, b] of buckets.entries()) {
      if (b.timestamps.every((ts) => ts <= cutoff)) {
        buckets.delete(k);
      }
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, params.limit - existing.timestamps.length),
    retryAfterSec: 0,
  };
}
