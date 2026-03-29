// Servipro Ltd. — Product Service Tests

const request = require("supertest");

// ── Mock PostgreSQL ───────────────────────────────────────
jest.mock("../src/config/db", () => {
  const products = [
    { id: 1, name: "Wireless Keyboard", description: "Compact keyboard", category: "Electronics", price: 49.99, stock: 120, sku: "SKU-ELEC-001", created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
    { id: 2, name: "USB-C Hub",         description: "7-in-1 hub",       category: "Electronics", price: 34.99, stock:  85, sku: "SKU-ELEC-002", created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
    { id: 3, name: "Desk Lamp",         description: "LED desk lamp",     category: "Office",      price: 24.99, stock: 200, sku: "SKU-OFFC-001", created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
  ];
  let nextId = 4;

  return {
    query: jest.fn(async (sql, params = []) => {
      // SELECT all
      if (sql.includes("SELECT") && !sql.includes("WHERE")) {
        return { rows: products };
      }
      // SELECT by category
      if (sql.includes("LOWER(category)")) {
        const filtered = products.filter(
          (p) => p.category.toLowerCase() === params[0].toLowerCase()
        );
        return { rows: filtered };
      }
      // SELECT by id
      if (sql.includes("WHERE id") && sql.includes("SELECT")) {
        const found = products.find((p) => p.id === parseInt(params[0]));
        return { rows: found ? [found] : [] };
      }
      // SELECT by sku
      if (sql.includes("WHERE sku")) {
        const found = products.find((p) => p.sku === params[0]);
        return { rows: found ? [found] : [] };
      }
      // INSERT
      if (sql.trim().startsWith("INSERT")) {
        const product = {
          id: nextId++, name: params[0], description: params[1],
          category: params[2], price: parseFloat(params[3]),
          stock: parseInt(params[4]), sku: params[5],
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        products.push(product);
        return { rows: [product] };
      }
      // UPDATE stock (reserve)
      if (sql.includes("stock - $1")) {
        const product = products.find((p) => p.id === parseInt(params[1]));
        if (!product || product.stock < parseInt(params[0])) return { rows: [] };
        product.stock -= parseInt(params[0]);
        return { rows: [product] };
      }
      // UPDATE general
      if (sql.trim().startsWith("UPDATE")) {
        const product = products.find((p) => p.id === parseInt(params[5]));
        if (!product) return { rows: [] };
        if (params[0]) product.name     = params[0];
        if (params[2]) product.category = params[2];
        if (params[3]) product.price    = parseFloat(params[3]);
        if (params[4]) product.stock    = parseInt(params[4]);
        return { rows: [product] };
      }
      // DELETE
      if (sql.includes("DELETE")) {
        const idx = products.findIndex((p) => p.id === parseInt(params[0]));
        if (idx === -1) return { rowCount: 0 };
        products.splice(idx, 1);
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
    redis: {
      get:    jest.fn(async (key) => store[key] || null),
      setex:  jest.fn(async (key, ttl, val) => { store[key] = val; }),
      del:    jest.fn(async (...keys) => { keys.forEach((k) => delete store[k]); }),
      keys:   jest.fn(async () => []),
      on:     jest.fn(),
    },
    CACHE_TTL: 300,
  };
});

const app = require("../src/app");

// ── Health ────────────────────────────────────────────────
describe("GET /health", () => {
  it("should return status ok", async () => {
    const res = await request(app).get("/health");
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("service", "product-service");
    expect(res.body).toHaveProperty("company", "Servipro Ltd.");
  });
});

// ── GET /products ─────────────────────────────────────────
describe("GET /products", () => {
  it("should return all products", async () => {
    const res = await request(app).get("/products");
    expect(res.statusCode).toBe(200);
    expect(res.body.total).toBeGreaterThanOrEqual(3);
    expect(Array.isArray(res.body.products)).toBe(true);
  });

  it("should filter products by category", async () => {
    const res = await request(app).get("/products?category=Electronics");
    expect(res.statusCode).toBe(200);
    res.body.products.forEach((p) => {
      expect(p.category).toBe("Electronics");
    });
  });

  it("each product should have required fields", async () => {
    const res = await request(app).get("/products");
    res.body.products.forEach((p) => {
      expect(p).toHaveProperty("id");
      expect(p).toHaveProperty("name");
      expect(p).toHaveProperty("price");
      expect(p).toHaveProperty("stock");
      expect(p).toHaveProperty("sku");
    });
  });
});

// ── GET /products/:id ─────────────────────────────────────
describe("GET /products/:id", () => {
  it("should return the Wireless Keyboard for id 1", async () => {
    const res = await request(app).get("/products/1");
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("name", "Wireless Keyboard");
    expect(res.body).toHaveProperty("sku", "SKU-ELEC-001");
  });

  it("should return 404 for non-existent product", async () => {
    const res = await request(app).get("/products/999");
    expect(res.statusCode).toBe(404);
  });
});

// ── POST /products ────────────────────────────────────────
describe("POST /products", () => {
  it("should create a new product", async () => {
    const res = await request(app).post("/products").send({
      name: "Mechanical Keyboard", description: "Tactile switches",
      category: "Electronics", price: 89.99, stock: 50, sku: "SKU-ELEC-099",
    });
    expect(res.statusCode).toBe(201);
    expect(res.body).toHaveProperty("sku", "SKU-ELEC-099");
  });

  it("should return 400 if required fields are missing", async () => {
    const res = await request(app).post("/products").send({ name: "Test" });
    expect(res.statusCode).toBe(400);
  });

  it("should return 409 if SKU already exists", async () => {
    const res = await request(app).post("/products").send({
      name: "Duplicate", category: "Electronics",
      price: 10.00, sku: "SKU-ELEC-001",
    });
    expect(res.statusCode).toBe(409);
  });

  it("should return 400 for negative price", async () => {
    const res = await request(app).post("/products").send({
      name: "Bad Product", category: "Office",
      price: -5, sku: "SKU-TEST-999",
    });
    expect(res.statusCode).toBe(400);
  });
});

// ── POST /products/:id/reserve-stock ──────────────────────
describe("POST /products/:id/reserve-stock", () => {
  it("should decrement stock when sufficient", async () => {
    const res = await request(app)
      .post("/products/1/reserve-stock")
      .send({ quantity: 5 });
    expect(res.statusCode).toBe(200);
    expect(res.body.product.stock).toBe(115);
  });

  it("should return 409 when stock is insufficient", async () => {
    const res = await request(app)
      .post("/products/1/reserve-stock")
      .send({ quantity: 99999 });
    expect(res.statusCode).toBe(409);
  });

  it("should return 400 for invalid quantity", async () => {
    const res = await request(app)
      .post("/products/1/reserve-stock")
      .send({ quantity: 0 });
    expect(res.statusCode).toBe(400);
  });
});

// ── DELETE /products/:id ──────────────────────────────────
describe("DELETE /products/:id", () => {
  it("should delete an existing product", async () => {
    const res = await request(app).delete("/products/2");
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("message");
  });

  it("should return 404 for non-existent product", async () => {
    const res = await request(app).delete("/products/999");
    expect(res.statusCode).toBe(404);
  });
});

// ── 404 ───────────────────────────────────────────────────
describe("Unknown routes", () => {
  it("should return 404 for unknown route", async () => {
    const res = await request(app).get("/unknown");
    expect(res.statusCode).toBe(404);
  });
}); 