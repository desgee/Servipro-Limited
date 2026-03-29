// Servipro Ltd. — User Service Tests
// Uses Jest + Supertest. PostgreSQL and Redis are mocked
// so tests run without needing real infrastructure.

const request = require("supertest");

// ── Mock PostgreSQL ───────────────────────────────────────
jest.mock("../src/config/db", () => {
  const users = [];
  let nextId = 1;

  return {
    query: jest.fn(async (sql, params) => {
      // INSERT
      if (sql.trim().startsWith("INSERT")) {
        const user = {
          id: nextId++,
          name: params[0],
          email: params[1],
          role: params[3] || "customer",
          created_at: new Date().toISOString(),
        };
        users.push({ ...user, password: params[2] });
        return { rows: [user] };
      }
      // SELECT by email
      if (sql.includes("WHERE email")) {
        const found = users.find((u) => u.email === params[0]);
        return { rows: found ? [found] : [] };
      }
      // SELECT by id
      if (sql.includes("WHERE id") && !sql.includes("DELETE")) {
        const found = users.find((u) => u.id === parseInt(params[0]));
        if (!found) return { rows: [] };
        const { password, ...safe } = found;
        return { rows: [safe] };
      }
      // SELECT all
      if (sql.includes("SELECT") && sql.includes("ORDER BY")) {
        return { rows: users.map(({ password, ...u }) => u) };
      }
      // DELETE
      if (sql.includes("DELETE")) {
        const idx = users.findIndex((u) => u.id === parseInt(params[0]));
        if (idx === -1) return { rowCount: 0 };
        users.splice(idx, 1);
        return { rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    }),
    connect: jest.fn((cb) => cb(null, {}, jest.fn())),
  };
});

// ── Mock Redis ────────────────────────────────────────────
jest.mock("../src/config/redis", () => {
  const store = {};
  return {
    setex: jest.fn(async (key, ttl, val) => { store[key] = val; }),
    get:   jest.fn(async (key) => store[key] || null),
    del:   jest.fn(async (key) => { delete store[key]; }),
    on:    jest.fn(),
  };
});

const app = require("../src/app");

// ── Shared test state ─────────────────────────────────────
let authToken = "";
const testUser = {
  name:     "Alice Johnson",
  email:    "alice@servipro.com",
  password: "password123",
};

// ── Health ────────────────────────────────────────────────
describe("GET /health", () => {
  it("should return service ok with 200", async () => {
    const res = await request(app).get("/health");
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("status", "ok");
    expect(res.body).toHaveProperty("service", "user-service");
    expect(res.body).toHaveProperty("company", "Servipro Ltd.");
  });
});

// ── Register ──────────────────────────────────────────────
describe("POST /users/register", () => {
  it("should register a new user and return a token", async () => {
    const res = await request(app).post("/users/register").send(testUser);
    expect(res.statusCode).toBe(201);
    expect(res.body).toHaveProperty("token");
    expect(res.body.user).toHaveProperty("email", testUser.email);
    authToken = res.body.token;
  });

  it("should return 409 if email is already registered", async () => {
    const res = await request(app).post("/users/register").send(testUser);
    expect(res.statusCode).toBe(409);
    expect(res.body).toHaveProperty("error");
  });

  it("should return 400 if required fields are missing", async () => {
    const res = await request(app).post("/users/register").send({ email: "x@x.com" });
    expect(res.statusCode).toBe(400);
  });

  it("should return 400 if password is too short", async () => {
    const res = await request(app).post("/users/register").send({
      name: "Bob", email: "bob@servipro.com", password: "123",
    });
    expect(res.statusCode).toBe(400);
  });
});

// ── Login ─────────────────────────────────────────────────
describe("POST /users/login", () => {
  it("should login and return a token", async () => {
    const res = await request(app).post("/users/login").send({
      email:    testUser.email,
      password: testUser.password,
    });
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("token");
    authToken = res.body.token;
  });

  it("should return 401 for wrong password", async () => {
    const res = await request(app).post("/users/login").send({
      email:    testUser.email,
      password: "wrongpassword",
    });
    expect(res.statusCode).toBe(401);
  });

  it("should return 401 for unknown email", async () => {
    const res = await request(app).post("/users/login").send({
      email:    "unknown@servipro.com",
      password: "password123",
    });
    expect(res.statusCode).toBe(401);
  });

  it("should return 400 if fields are missing", async () => {
    const res = await request(app).post("/users/login").send({});
    expect(res.statusCode).toBe(400);
  });
});

// ── Protected Routes ──────────────────────────────────────
describe("GET /users/profile", () => {
  it("should return profile for authenticated user", async () => {
    const res = await request(app)
      .get("/users/profile")
      .set("Authorization", `Bearer ${authToken}`);
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("email", testUser.email);
  });

  it("should return 401 with no token", async () => {
    const res = await request(app).get("/users/profile");
    expect(res.statusCode).toBe(401);
  });

  it("should return 401 with an invalid token", async () => {
    const res = await request(app)
      .get("/users/profile")
      .set("Authorization", "Bearer invalidtoken");
    expect(res.statusCode).toBe(401);
  });
});

// ── Logout ────────────────────────────────────────────────
describe("POST /users/logout", () => {
  it("should logout and blacklist the token", async () => {
    const res = await request(app)
      .post("/users/logout")
      .set("Authorization", `Bearer ${authToken}`);
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("message", "Logged out successfully");
  });

  it("should reject the blacklisted token after logout", async () => {
    const res = await request(app)
      .get("/users/profile")
      .set("Authorization", `Bearer ${authToken}`);
    expect(res.statusCode).toBe(401);
  });
});

// ── 404 ───────────────────────────────────────────────────
describe("Unknown routes", () => {
  it("should return 404 for unknown route", async () => {
    const res = await request(app).get("/unknown");
    expect(res.statusCode).toBe(404);
  });
});