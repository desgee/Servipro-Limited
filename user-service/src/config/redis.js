// Servipro Ltd. — Redis connection
// Used for: JWT blacklisting (logout) and session caching

const Redis = require("ioredis");

const redis = new Redis({
  host: process.env.REDIS_HOST || "localhost",
  port: parseInt(process.env.REDIS_PORT) || 6379,
  password: process.env.REDIS_PASSWORD || undefined,
  retryStrategy: (times) => {
    // Retry connection up to 5 times with increasing delay
    if (times > 5) return null;
    return Math.min(times * 200, 2000);
  },
});

redis.on("connect", () => console.log("✅ Redis connected — user-service"));
redis.on("error",   (err) => console.error("❌ Redis error:", err.message));

module.exports = redis;