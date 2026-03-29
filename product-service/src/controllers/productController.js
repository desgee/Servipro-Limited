// Servipro Ltd. — Product Controller

const Product          = require("../models/product");
const { redis, CACHE_TTL } = require("../config/redis");

// ── Cache helpers ─────────────────────────────────────────

async function getFromCache(key) {
  const cached = await redis.get(key);
  return cached ? JSON.parse(cached) : null;
}

async function setCache(key, data) {
  await redis.setex(key, CACHE_TTL, JSON.stringify(data));
}

async function invalidateProductCache(id) {
  // Clear both the individual product cache and the full list cache
  await redis.del(`product:${id}`);
  await redis.del("products:all");
  // Clear all category caches using pattern scan
  const keys = await redis.keys("products:category:*");
  if (keys.length > 0) await redis.del(...keys);
}

// ── Controllers ───────────────────────────────────────────

async function getAllProducts(req, res) {
  try {
    const { category } = req.query;
    const cacheKey = category
      ? `products:category:${category.toLowerCase()}`
      : "products:all";

    // Try cache first
    const cached = await getFromCache(cacheKey);
    if (cached) {
      return res.status(200).json({ total: cached.length, products: cached, cached: true });
    }

    // Cache miss — query PostgreSQL
    const products = await Product.findAll({ category });
    await setCache(cacheKey, products);

    res.status(200).json({ total: products.length, products, cached: false });
  } catch (err) {
    console.error("getAllProducts error:", err.message);
    res.status(500).json({ error: "Internal server error" });
  }
}

async function getProductById(req, res) {
  try {
    const id = parseInt(req.params.id);
    const cacheKey = `product:${id}`;

    // Try cache first
    const cached = await getFromCache(cacheKey);
    if (cached) {
      return res.status(200).json({ ...cached, cached: true });
    }

    const product = await Product.findById(id);
    if (!product) {
      return res.status(404).json({ error: `Product with id ${id} not found` });
    }

    await setCache(cacheKey, product);
    res.status(200).json({ ...product, cached: false });
  } catch (err) {
    console.error("getProductById error:", err.message);
    res.status(500).json({ error: "Internal server error" });
  }
}

async function createProduct(req, res) {
  try {
    const { name, description, category, price, stock, sku } = req.body;

    if (!name || !category || price === undefined || !sku) {
      return res.status(400).json({
        error: "name, category, price and sku are required",
      });
    }

    if (price < 0) {
      return res.status(400).json({ error: "price must be >= 0" });
    }

    const existing = await Product.findBySku(sku);
    if (existing) {
      return res.status(409).json({ error: `SKU '${sku}' already exists` });
    }

    const product = await Product.create({
      name, description, category,
      price, stock: stock || 0, sku,
    });

    // Invalidate list caches so next fetch reflects new product
    await invalidateProductCache(null);

    res.status(201).json(product);
  } catch (err) {
    console.error("createProduct error:", err.message);
    res.status(500).json({ error: "Internal server error" });
  }
}

async function updateProduct(req, res) {
  try {
    const id = parseInt(req.params.id);
    const updated = await Product.updateById(id, req.body);

    if (!updated) {
      return res.status(404).json({ error: `Product with id ${id} not found` });
    }

    await invalidateProductCache(id);
    res.status(200).json({ message: "Product updated", product: updated });
  } catch (err) {
    console.error("updateProduct error:", err.message);
    res.status(500).json({ error: "Internal server error" });
  }
}

async function deleteProduct(req, res) {
  try {
    const id = parseInt(req.params.id);
    const deleted = await Product.deleteById(id);

    if (!deleted) {
      return res.status(404).json({ error: `Product with id ${id} not found` });
    }

    await invalidateProductCache(id);
    res.status(200).json({ message: `Product ${id} deleted` });
  } catch (err) {
    console.error("deleteProduct error:", err.message);
    res.status(500).json({ error: "Internal server error" });
  }
}

// Internal endpoint — called by Order Service to decrement stock
async function reserveStock(req, res) {
  try {
    const id       = parseInt(req.params.id);
    const { quantity } = req.body;

    if (!quantity || quantity < 1) {
      return res.status(400).json({ error: "quantity must be >= 1" });
    }

    const updated = await Product.decrementStock(id, quantity);
    if (!updated) {
      return res.status(409).json({
        error: `Insufficient stock or product ${id} not found`,
      });
    }

    await invalidateProductCache(id);
    res.status(200).json({ message: "Stock reserved", product: updated });
  } catch (err) {
    console.error("reserveStock error:", err.message);
    res.status(500).json({ error: "Internal server error" });
  }
}

module.exports = {
  getAllProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  reserveStock,
};