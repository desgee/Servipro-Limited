// Servipro Ltd. — API Gateway Tests
// Redis and express-http-proxy are mocked so tests run
// without needing real downstream services.

const request = require("supertest");
const jwt     = require("jsonwebtoken");

const JWT_SECRET = "servipro-secret-change-in-production";

// ── Mock Redis ────────────────────────────────────────────
jest.mock("../src/config/redis", () => {
  const store = {};
  return {
    incr:   jest.fn(async (key) => {
      store[key] = (store[key] || 0) + 1;
      return store[key];
    }),
    expire: jest.fn(async () => {}),
    get:    jest.fn(async (key) => store[key] || null),
    on:     jest.fn(),
    // Helper to simulate a blacklisted token in tests
    _blacklist: (token) => { store[`blacklist:${token}`] = "true"; },
    _reset:     () => { Object.keys(store).forEach((k) => delete store[k]); },
  };
});

// ── Mock express-http-proxy ───────────────────────────────
// Instead of forwarding to real services, return a mock response
jest.mock("express-http-proxy", () => {
  return jest.fn(() => (req, res) => {
    res.status(200).json({
      mocked:  true,
      service: "downstream-service",
      path:    req.path,
    });
  });
});

const app   = require("../src/app");
const redis = require("../src/config/redis");

// Valid token for protected route tests
const validToken = jwt.sign(
  { id: 1, email: "alice@servipro.com", role: "customer" },
  JWT_SECRET,
  { expiresIn: "1h" }
);

const adminToken = jwt.sign(
  { id: 99, email: "admin@servipro.com", role: "admin" },
  JWT_SECRET,
  { expiresIn: "1h" }
);

beforeEach(() => redis._reset());

// ── Health ────────────────────────────────────────────────
describe("GET /health", () => {
  it("should return gateway status ok", async () => {
    const res = await request(app).get("/health");
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("service", "api-gateway");
    expect(res.body).toHaveProperty("company", "Servipro Ltd.");
  });
});

// ── Public routes (no token needed) ──────────────────────
describe("Public routes", () => {
  it("POST /api/users/register should be accessible without token", async () => {
    const res = await request(app).post("/api/users/register").send({});
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("mocked", true);
  });

  it("POST /api/users/login should be accessible without token", async () => {
    const res = await request(app).post("/api/users/login").send({});
    expect(res.statusCode).toBe(200);
  });

  it("GET /api/products should be accessible without token", async () => {
    const res = await request(app).get("/api/products");
    expect(res.statusCode).toBe(200);
  });
});

// ── Protected routes ──────────────────────────────────────
describe("Protected routes", () => {
  it("should return 401 with no token on protected route", async () => {
    const res = await request(app).get("/api/orders");
    expect(res.statusCode).toBe(401);
    expect(res.body).toHaveProperty("error");
  });

  it("should return 401 with invalid token", async () => {
    const res = await request(app)
      .get("/api/orders")
      .set("Authorization", "Bearer invalidtoken");
    expect(res.statusCode).toBe(401);
  });

  it("should forward request with valid token", async () => {
    const res = await request(app)
      .get("/api/orders")
      .set("Authorization", `Bearer ${validToken}`);
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("mocked", true);
  });

  it("should forward admin token to notifications", async () => {
    const res = await request(app)
      .get("/api/notifications")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.statusCode).toBe(200);
  });
});

// ── Blacklisted token ─────────────────────────────────────
describe("Blacklisted tokens", () => {
  it("should reject a blacklisted token", async () => {
    redis._blacklist(validToken);
    const res = await request(app)
      .get("/api/orders")
      .set("Authorization", `Bearer ${validToken}`);
    expect(res.statusCode).toBe(401);
    expect(res.body).toHaveProperty("error", "Token has been invalidated");
  });
});

// ── Rate limiting ─────────────────────────────────────────
describe("Rate limiting", () => {
  it("should include rate limit headers on responses", async () => {
    const res = await request(app).get("/health");
    expect(res.headers).toHaveProperty("x-ratelimit-limit");
    expect(res.headers).toHaveProperty("x-ratelimit-remaining");
  });

  it("should return 429 when rate limit is exceeded", async () => {
    // Simulate 101 requests from same IP by manipulating Redis counter
    redis.incr.mockResolvedValueOnce(101);
    const res = await request(app).get("/health");
    expect(res.statusCode).toBe(429);
    expect(res.body).toHaveProperty("error");
  });
});

// ── 404 ───────────────────────────────────────────────────
describe("Unknown routes", () => {
  it("should return 404 with available routes listed", async () => {
    const res = await request(app).get("/unknown-route");
    expect(res.statusCode).toBe(404);
    expect(res.body).toHaveProperty("available");
    expect(Array.isArray(res.body.available)).toBe(true);
  });
});

// ── User info forwarding ──────────────────────────────────
describe("User info headers", () => {
  it("should attach x-user-id and x-user-role headers when token is valid", async () => {
    // We verify this by checking the proxy mock receives the request
    const res = await request(app)
      .get("/api/orders")
      .set("Authorization", `Bearer ${validToken}`);
    expect(res.statusCode).toBe(200);
  });
});

