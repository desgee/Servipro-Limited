// Servipro Ltd. — Notification Service Tests
// PostgreSQL and RabbitMQ are mocked.

const request = require("supertest");

// ── Mock PostgreSQL ───────────────────────────────────────
jest.mock("../src/config/db", () => {
  const notifications = [];
  let nextId = 1;

  return {
    query: jest.fn(async (sql, params = []) => {
      // INSERT
      if (sql.trim().startsWith("INSERT")) {
        const notification = {
          id:             nextId++,
          order_id:       params[0],
          customer_name:  params[1],
          customer_email: params[2],
          event_type:     params[3],
          message:        params[4],
          status:         "sent",
          created_at:     new Date().toISOString(),
        };
        notifications.push(notification);
        return { rows: [notification] };
      }
      // SELECT all
      if (sql.includes("SELECT") && !sql.includes("WHERE")) {
        return { rows: notifications };
      }
      // SELECT by order_id
      if (sql.includes("WHERE order_id")) {
        const found = notifications.filter(
          (n) => n.order_id === parseInt(params[0])
        );
        return { rows: found };
      }
      // SELECT by id
      if (sql.includes("WHERE id")) {
        const found = notifications.find(
          (n) => n.id === parseInt(params[0])
        );
        return { rows: found ? [found] : [] };
      }
      return { rows: [], rowCount: 0 };
    }),
    connect: jest.fn((cb) => cb(null, {}, jest.fn())),
  };
});

// ── Mock RabbitMQ ─────────────────────────────────────────
jest.mock("../src/config/rabbitmq", () => ({
  connect:         jest.fn(async () => {}),
  startConsuming:  jest.fn(async () => {}),
  closeConnection: jest.fn(async () => {}),
  QUEUE_NAME:      "order.events",
}));

const app = require("../src/app");
const Notification = require("../src/models/notification");
const { handleOrderEvent } = require("../src/messaging/consumer");

// ── Seed some notifications before tests ──────────────────
beforeAll(async () => {
  await Notification.create({
    orderId:       1,
    customerName:  "Alice Johnson",
    customerEmail: "alice@servipro.com",
    eventType:     "ORDER_PLACED",
    message:       "Your order #1 has been placed.",
  });
  await Notification.create({
    orderId:       1,
    customerName:  "Alice Johnson",
    customerEmail: "alice@servipro.com",
    eventType:     "ORDER_STATUS_UPDATED",
    message:       "Your order #1 is now PROCESSING.",
  });
  await Notification.create({
    orderId:       2,
    customerName:  "Bob Smith",
    customerEmail: "bob@servipro.com",
    eventType:     "ORDER_PLACED",
    message:       "Your order #2 has been placed.",
  });
});

// ── Health ────────────────────────────────────────────────
describe("GET /health", () => {
  it("should return status ok", async () => {
    const res = await request(app).get("/health");
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("service", "notification-service");
    expect(res.body).toHaveProperty("company", "Servipro Ltd.");
  });
});

// ── GET /notifications ────────────────────────────────────
describe("GET /notifications", () => {
  it("should return all notifications", async () => {
    const res = await request(app).get("/notifications");
    expect(res.statusCode).toBe(200);
    expect(res.body.total).toBeGreaterThanOrEqual(3);
    expect(Array.isArray(res.body.notifications)).toBe(true);
  });

  it("each notification should have required fields", async () => {
    const res = await request(app).get("/notifications");
    res.body.notifications.forEach((n) => {
      expect(n).toHaveProperty("id");
      expect(n).toHaveProperty("order_id");
      expect(n).toHaveProperty("customer_email");
      expect(n).toHaveProperty("event_type");
      expect(n).toHaveProperty("message");
    });
  });
});

// ── GET /notifications/order/:orderId ─────────────────────
describe("GET /notifications/order/:orderId", () => {
  it("should return all notifications for order 1", async () => {
    const res = await request(app).get("/notifications/order/1");
    expect(res.statusCode).toBe(200);
    expect(res.body.total).toBe(2);
    res.body.notifications.forEach((n) => {
      expect(n.order_id).toBe(1);
    });
  });

  it("should return empty array for order with no notifications", async () => {
    const res = await request(app).get("/notifications/order/999");
    expect(res.statusCode).toBe(200);
    expect(res.body.total).toBe(0);
  });
});

// ── GET /notifications/:id ────────────────────────────────
describe("GET /notifications/:id", () => {
  it("should return a notification by id", async () => {
    const res = await request(app).get("/notifications/1");
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("id", 1);
    expect(res.body).toHaveProperty("event_type", "ORDER_PLACED");
  });

  it("should return 404 for non-existent notification", async () => {
    const res = await request(app).get("/notifications/999");
    expect(res.statusCode).toBe(404);
  });
});

// ── Consumer: handleOrderEvent ────────────────────────────
describe("handleOrderEvent", () => {
  it("should handle ORDER_PLACED and persist to DB", async () => {
    const notification = await handleOrderEvent({
      eventType: "ORDER_PLACED",
      data: {
        orderId:       10,
        customerName:  "Carol White",
        customerEmail: "carol@servipro.com",
        total:         99.98,
      },
    });
    expect(notification).toHaveProperty("event_type", "ORDER_PLACED");
    expect(notification).toHaveProperty("order_id", 10);
    expect(notification.message).toContain("Carol White");
    expect(notification.message).toContain("£99.98");
  });

  it("should handle ORDER_STATUS_UPDATED and persist to DB", async () => {
    const notification = await handleOrderEvent({
      eventType: "ORDER_STATUS_UPDATED",
      data: {
        orderId:       10,
        customerName:  "Carol White",
        customerEmail: "carol@servipro.com",
        newStatus:     "shipped",
      },
    });
    expect(notification).toHaveProperty("event_type", "ORDER_STATUS_UPDATED");
    expect(notification.message).toContain("SHIPPED");
  });

  it("should handle ORDER_CANCELLED and persist to DB", async () => {
    const notification = await handleOrderEvent({
      eventType: "ORDER_CANCELLED",
      data: {
        orderId:       10,
        customerName:  "Carol White",
        customerEmail: "carol@servipro.com",
      },
    });
    expect(notification).toHaveProperty("event_type", "ORDER_CANCELLED");
    expect(notification.message).toContain("cancelled");
  });

  it("should handle unknown event types gracefully", async () => {
    const notification = await handleOrderEvent({
      eventType: "UNKNOWN_EVENT",
      data: {
        orderId:       10,
        customerName:  "Carol White",
        customerEmail: "carol@servipro.com",
      },
    });
    expect(notification).toHaveProperty("event_type", "UNKNOWN_EVENT");
  });
});

// ── 404 ───────────────────────────────────────────────────
describe("Unknown routes", () => {
  it("should return 404 for unknown route", async () => {
    const res = await request(app).get("/unknown");
    expect(res.statusCode).toBe(404);
  });
});
