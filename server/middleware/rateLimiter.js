/**
 * Lightweight in-memory sliding-window rate limiter.
 */
function createRateLimiter({ windowMs = 15 * 60 * 1000, max = 100 } = {}) {
  const hits = new Map();
  return (req, res, next) => {
    const key = req.ip || req.headers['x-forwarded-for'] || 'unknown';
    const now = Date.now();
    const entry = hits.get(key) || [];
    const recent = entry.filter(ts => now - ts < windowMs);
    if (recent.length >= max) {
      return res.status(429).json({ message: 'Too many requests, please try again later.' });
    }
    recent.push(now);
    hits.set(key, recent);
    next();
  };
}

module.exports = { createRateLimiter };
