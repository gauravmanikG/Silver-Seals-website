// Small in-memory rate limiter (no extra packages).
// Counts requests per visitor IP in a fixed time window; over the limit -> 429.
// Memory is bounded: expired entries are swept, and the table is capped.
const MAX_TRACKED_IPS = 50000;

export function rateLimit({ windowMs, max, message }) {
  const hits = new Map(); // ip -> { count, resetAt }

  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [ip, entry] of hits) if (entry.resetAt <= now) hits.delete(ip);
  }, windowMs);
  sweep.unref(); // never keeps the process alive on shutdown

  return (req, res, next) => {
    const now = Date.now();
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    let entry = hits.get(ip);
    if (!entry || entry.resetAt <= now) {
      if (hits.size >= MAX_TRACKED_IPS) hits.clear(); // flood of different IPs: start over rather than grow
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(ip, entry);
    }
    entry.count += 1;
    res.setHeader('RateLimit-Limit', max);
    res.setHeader('RateLimit-Remaining', Math.max(0, max - entry.count));
    if (entry.count > max) {
      res.setHeader('Retry-After', Math.ceil((entry.resetAt - now) / 1000));
      return res.status(429).json({ ok: false, error: message });
    }
    next();
  };
}
