// Servipro Ltd. — Redis connection (API Gateway)
// Used for: rate limiting per IP address

const Redis = require("ioredis");

const redis = new Redis({
  host:     process.env.REDIS_HOST || "localhost",
  port:     parseInt(process.env.REDIS_PORT) || 6379,
  password: process.env.REDIS_PASSWORD || undefined,
  retryStrategy: (times) => {
    if (times > 5) return null;
    return Math.min(times * 200, 2000);
  },
});

redis.on("connect", () => console.log("✅ Redis connected — api-gateway"));
redis.on("error",   (err) => console.error("❌ Redis error:", err.message));

module.exports = redis;