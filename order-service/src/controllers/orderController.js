// Servipro Ltd. — Order Controller
// Coordinates: PostgreSQL (persist) + Product Service (validate + reserve stock)
// + RabbitMQ (publish order events to Notification Service)

const axios    = require("axios");
const Order    = require("../models/order");
const { publishMessage } = require("../config/rabbitmq");

const PRODUCT_SERVICE_URL = process.env.PRODUCT_SERVICE_URL || "http://localhost:3002";

const VALID_STATUSES = ["pending", "processing", "shipped", "delivered", "cancelled"];

// ── Helpers ───────────────────────────────────────────────

async function validateAndEnrichItems(items) {
  const enriched = [];

  for (const item of items) {
    if (!item.productId || !item.quantity || item.quantity < 1) {
      throw { status: 400, message: "Each item needs a valid productId and quantity >= 1" };
    }

    // Call Product Service to get product details
    let product;
    try {
      const response = await axios.get(
        `${PRODUCT_SERVICE_URL}/products/${item.productId}`
      );
      product = response.data;
    } catch (err) {
      if (err.response?.status === 404) {
        throw { status: 404, message: `Product ${item.productId} not found` };
      }
      throw { status: 502, message: "Product Service unavailable" };
    }

    enriched.push({
      productId:   product.id,
      productName: product.name,
      quantity:    item.quantity,
      unitPrice:   parseFloat(product.price),
    });
  }

  return enriched;
}

async function reserveStockForItems(items) {
  for (const item of items) {
    try {
      await axios.post(
        `${PRODUCT_SERVICE_URL}/products/${item.productId}/reserve-stock`,
        { quantity: item.quantity }
      );
    } catch (err) {
      if (err.response?.status === 409) {
        throw { status: 409, message: `Insufficient stock for product ${item.productId}` };
      }
      throw { status: 502, message: "Product Service unavailable during stock reservation" };
    }
  }
}

// ── Controllers ───────────────────────────────────────────

async function getAllOrders(req, res) {
  try {
    const { customerId, status } = req.query;
    const orders = await Order.findAll({ customerId, status });
    res.status(200).json({ total: orders.length, orders });
  } catch (err) {
    console.error("getAllOrders error:", err.message);
    res.status(500).json({ error: "Internal server error" });
  }
}

async function getOrderById(req, res) {
  try {
    const id    = parseInt(req.params.id);
    const order = await Order.findById(id);
    if (!order) {
      return res.status(404).json({ error: `Order ${id} not found` });
    }
    res.status(200).json(order);
  } catch (err) {
    console.error("getOrderById error:", err.message);
    res.status(500).json({ error: "Internal server error" });
  }
}

async function createOrder(req, res) {
  try {
    const { customerId, customerName, customerEmail, items } = req.body;

    // ── Validate input ────────────────────────────────────
    if (!customerId || !customerName || !customerEmail) {
      return res.status(400).json({
        error: "customerId, customerName and customerEmail are required",
      });
    }
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: "items must be a non-empty array" });
    }

    // ── Enrich items from Product Service ─────────────────
    let enrichedItems;
    try {
      enrichedItems = await validateAndEnrichItems(items);
    } catch (err) {
      return res.status(err.status || 400).json({ error: err.message });
    }

    // ── Reserve stock in Product Service ──────────────────
    try {
      await reserveStockForItems(enrichedItems);
    } catch (err) {
      return res.status(err.status || 500).json({ error: err.message });
    }

    // ── Calculate total ───────────────────────────────────
    const total = enrichedItems.reduce(
      (sum, i) => sum + i.unitPrice * i.quantity, 0
    );

    // ── Persist order ─────────────────────────────────────
    const order = await Order.create({
      customerId,
      customerName,
      customerEmail,
      items: enrichedItems,
      total: parseFloat(total.toFixed(2)),
    });

    // ── Publish event to RabbitMQ ─────────────────────────
    // Fire-and-forget — order is already saved, notification is async
    await publishMessage("ORDER_PLACED", {
      orderId:       order.id,
      customerName,
      customerEmail,
      total:         order.total,
      items:         enrichedItems,
    });

    res.status(201).json(order);
  } catch (err) {
    console.error("createOrder error:", err.message);
    res.status(500).json({ error: "Internal server error" });
  }
}

async function updateOrderStatus(req, res) {
  try {
    const id     = parseInt(req.params.id);
    const { status } = req.body;

    if (!status) {
      return res.status(400).json({ error: "status is required" });
    }
    if (!VALID_STATUSES.includes(status)) {
      return res.status(400).json({
        error: `Invalid status. Must be one of: ${VALID_STATUSES.join(", ")}`,
      });
    }

    const order = await Order.updateStatus(id, status);
    if (!order) {
      return res.status(404).json({ error: `Order ${id} not found` });
    }

    // Publish status change event to notify the customer
    await publishMessage("ORDER_STATUS_UPDATED", {
      orderId:       order.id,
      customerEmail: order.customer_email,
      customerName:  order.customer_name,
      newStatus:     status,
    });

    res.status(200).json({ message: "Order status updated", order });
  } catch (err) {
    console.error("updateOrderStatus error:", err.message);
    res.status(500).json({ error: "Internal server error" });
  }
}

async function cancelOrder(req, res) {
  try {
    const id    = parseInt(req.params.id);
    const order = await Order.findById(id);

    if (!order) {
      return res.status(404).json({ error: `Order ${id} not found` });
    }
    if (["shipped", "delivered"].includes(order.status)) {
      return res.status(409).json({
        error: `Cannot cancel an order that has already been ${order.status}`,
      });
    }

    await Order.updateStatus(id, "cancelled");

    // Notify customer of cancellation
    await publishMessage("ORDER_CANCELLED", {
      orderId:       order.id,
      customerEmail: order.customer_email,
      customerName:  order.customer_name,
    });

    res.status(200).json({ message: `Order ${id} cancelled successfully` });
  } catch (err) {
    console.error("cancelOrder error:", err.message);
    res.status(500).json({ error: "Internal server error" });
  }
}

module.exports = {
  getAllOrders,
  getOrderById,
  createOrder,
  updateOrderStatus,
  cancelOrder,
};