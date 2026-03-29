// Servipro Ltd. — Redis-backed Rate Limiter
// Limits each IP to 100 requests per minute.
// Uses a sliding window counter stored in Redis.

const redis = require("../config/redis");

const WINDOW_SECONDS = 60;   // 1 minute window
const MAX_REQUESTS   = 100;  // max requests per window

async function rateLimiter(req, res, next) {
  try {
    const ip  = req.ip || req.connection.remoteAddress || "unknown";
    const key = `rate_limit:${ip}`;

    // Increment request count for this IP
    const requests = await redis.incr(key);

    // Set expiry on first request in the window
    if (requests === 1) {
      await redis.expire(key, WINDOW_SECONDS);
    }

    // Attach rate limit headers so clients can see their usage
    res.setHeader("X-RateLimit-Limit",     MAX_REQUESTS);
    res.setHeader("X-RateLimit-Remaining", Math.max(0, MAX_REQUESTS - requests));

    if (requests > MAX_REQUESTS) {
      return res.status(429).json({
        error: "Too many requests. Please try again in a minute.",
        retryAfter: WINDOW_SECONDS,
      });
    }

    next();
  } catch (err) {
    // If Redis is down, fail open — don't block legitimate traffic
    console.error("Rate limiter error:", err.message);
    next();
  }
}

module.exports = rateLimiter;