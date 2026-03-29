// Servipro Ltd. — Redis connection (Product Service)
// Used for: caching product listings and individual product lookups
// Cache TTL: 5 minutes — balances freshness with performance

const Redis = require("ioredis");

const redis = new Redis({
  host: process.env.REDIS_HOST || "localhost",
  port: parseInt(process.env.REDIS_PORT) || 6379,
  password: process.env.REDIS_PASSWORD || undefined,
  retryStrategy: (times) => {
    if (times > 5) return null;
    return Math.min(times * 200, 2000);
  },
});

redis.on("connect", () => console.log("✅ Redis connected — product-service"));
redis.on("error",   (err) => console.error("❌ Redis error:", err.message));

// Cache TTL in seconds — 5 minutes
const CACHE_TTL = 300;

module.exports = { redis, CACHE_TTL };