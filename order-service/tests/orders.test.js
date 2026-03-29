// Servipro Ltd. — Order Service Tests
// PostgreSQL, RabbitMQ and Axios (Product Service calls) are all mocked.

const request = require("supertest");

// ── Mock PostgreSQL ───────────────────────────────────────
jest.mock("../src/config/db", () => {
  const orders = [];
  let nextOrderId = 1;
  let nextItemId  = 1;

  const mockClient = {
    query: jest.fn(async (sql, params = []) => {
      if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") {
        return {};
      }
      // INSERT order
      if (sql.includes("INSERT INTO orders")) {
        const order = {
          id:             nextOrderId++,
          customer_id:    params[0],
          customer_name:  params[1],
          customer_email: params[2],
          total:          parseFloat(params[3]),
          status:         "pending",
          created_at:     new Date().toISOString(),
          updated_at:     new Date().toISOString(),
        };
        orders.push({ ...order, items: [] });
        return { rows: [order] };
      }
      // INSERT order_items
      if (sql.includes("INSERT INTO order_items")) {
        const order = orders.find((o) => o.id === params[0]);
        if (order) {
          order.items.push({
            id:           nextItemId++,
            order_id:     params[0],
            product_id:   params[1],
            product_name: params[2],
            quantity:     params[3],
            unit_price:   params[4],
            subtotal:     params[5],
          });
        }
        return { rows: [] };
      }
      return { rows: [], rowCount: 0 };
    }),
    release: jest.fn(),
  };

  return {
    query: jest.fn(async (sql, params = []) => {
      // SELECT all orders
      if (sql.includes("SELECT") && sql.includes("GROUP BY")) {
        return { rows: orders };
      }
      // SELECT by id
      if (sql.includes("WHERE o.id")) {
        const found = orders.find((o) => o.id === parseInt(params[0]));
        return { rows: found ? [found] : [] };
      }
      // UPDATE status
      if (sql.includes("UPDATE orders")) {
        const order = orders.find((o) => o.id === parseInt(params[1]));
        if (!order) return { rows: [] };
        order.status = params[0];
        return { rows: [order] };
      }
      // DELETE
      if (sql.includes("DELETE")) {
        const idx = orders.findIndex((o) => o.id === parseInt(params[0]));
        if (idx === -1) return { rowCount: 0 };
        orders.splice(idx, 1);
        return { rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    }),
    connect: jest.fn(async () => mockClient),
  };
});

// ── Mock RabbitMQ ─────────────────────────────────────────
jest.mock("../src/config/rabbitmq", () => ({
  connect:          jest.fn(async () => {}),
  publishMessage:   jest.fn(async () => {}),
  closeConnection:  jest.fn(async () => {}),
  QUEUE_NAME:       "order.events",
}));

// ── Mock Axios (Product Service calls) ────────────────────
jest.mock("axios");
const axios = require("axios");

const mockProducts = {
  1: { id: 1, name: "Wireless Keyboard", price: 49.99, stock: 120 },
  2: { id: 2, name: "USB-C Hub",         price: 34.99, stock: 85  },
};

axios.get.mockImplementation(async (url) => {
  const id = parseInt(url.split("/").pop());
  if (mockProducts[id]) return { data: mockProducts[id] };
  const err = new Error("Not found");
  err.response = { status: 404 };
  throw err;
});

axios.post.mockImplementation(async (url, body) => {
  if (url.includes("reserve-stock")) {
    const id = parseInt(url.split("/products/")[1].split("/")[0]);
    const product = mockProducts[id];
    if (!product || product.stock < body.quantity) {
      const err = new Error("Insufficient stock");
      err.response = { status: 409 };
      throw err;
    }
    product.stock -= body.quantity;
    return { data: { message: "Stock reserved", product } };
  }
});

const app = require("../src/app");
const { publishMessage } = require("../src/config/rabbitmq");

// ── Health ────────────────────────────────────────────────
describe("GET /health", () => {
  it("should return status ok", async () => {
    const res = await request(app).get("/health");
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("service", "order-service");
    expect(res.body).toHaveProperty("company", "Servipro Ltd.");
  });
});

// ── GET /orders ───────────────────────────────────────────
describe("GET /orders", () => {
  it("should return empty list initially", async () => {
    const res = await request(app).get("/orders");
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("total");
    expect(Array.isArray(res.body.orders)).toBe(true);
  });
});

// ── POST /orders ──────────────────────────────────────────
describe("POST /orders", () => {
  it("should create a new order and publish an event", async () => {
    const res = await request(app).post("/orders").send({
      customerId:    "CUST-001",
      customerName:  "Alice Johnson",
      customerEmail: "alice@servipro.com",
      items: [{ productId: 1, quantity: 2 }],
    });
    expect(res.statusCode).toBe(201);
    expect(res.body).toHaveProperty("id");
    expect(res.body).toHaveProperty("status", "pending");
    expect(publishMessage).toHaveBeenCalledWith(
      "ORDER_PLACED",
      expect.objectContaining({ customerEmail: "alice@servipro.com" })
    );
  });

  it("should calculate the correct total", async () => {
    const res = await request(app).post("/orders").send({
      customerId:    "CUST-002",
      customerName:  "Bob Smith",
      customerEmail: "bob@servipro.com",
      items: [{ productId: 2, quantity: 3 }],
    });
    expect(res.statusCode).toBe(201);
    // 3 x USB-C Hub @ £34.99 = £104.97
    expect(parseFloat(res.body.total)).toBeCloseTo(104.97);
  });

  it("should return 400 if required fields are missing", async () => {
    const res = await request(app).post("/orders").send({
      customerId: "CUST-003",
      items: [{ productId: 1, quantity: 1 }],
    });
    expect(res.statusCode).toBe(400);
  });

  it("should return 400 if items array is empty", async () => {
    const res = await request(app).post("/orders").send({
      customerId:    "CUST-004",
      customerName:  "Carol",
      customerEmail: "carol@servipro.com",
      items: [],
    });
    expect(res.statusCode).toBe(400);
  });

  it("should return 404 if product does not exist", async () => {
    const res = await request(app).post("/orders").send({
      customerId:    "CUST-005",
      customerName:  "Dave",
      customerEmail: "dave@servipro.com",
      items: [{ productId: 999, quantity: 1 }],
    });
    expect(res.statusCode).toBe(404);
  });
});

// ── PATCH /orders/:id/status ──────────────────────────────
describe("PATCH /orders/:id/status", () => {
  it("should update order status and publish event", async () => {
    const res = await request(app)
      .patch("/orders/1/status")
      .send({ status: "processing" });
    expect(res.statusCode).toBe(200);
    expect(res.body.order).toHaveProperty("status", "processing");
    expect(publishMessage).toHaveBeenCalledWith(
      "ORDER_STATUS_UPDATED",
      expect.objectContaining({ newStatus: "processing" })
    );
  });

  it("should return 400 for an invalid status", async () => {
    const res = await request(app)
      .patch("/orders/1/status")
      .send({ status: "exploded" });
    expect(res.statusCode).toBe(400);
  });

  it("should return 404 for non-existent order", async () => {
    const res = await request(app)
      .patch("/orders/999/status")
      .send({ status: "shipped" });
    expect(res.statusCode).toBe(404);
  });
});

// ── DELETE /orders/:id ────────────────────────────────────
describe("DELETE /orders/:id", () => {
  it("should cancel a pending order", async () => {
    const res = await request(app).delete("/orders/1");
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("message");
    expect(publishMessage).toHaveBeenCalledWith(
      "ORDER_CANCELLED",
      expect.objectContaining({ orderId: 1 })
    );
  });

  it("should return 404 for non-existent order", async () => {
    const res = await request(app).delete("/orders/999");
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



