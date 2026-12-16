import { Router } from "express";
import { authenticateAdmin } from "../../middlewares/authMiddleware.js";
import {
  handleCancelPenjualan,
  handleCreatePenjualan,
  handleCreatePublicOrder,
  handleGetPenjualan,
  handleListPenjualan,
  handleListStokProdukJadi,
  handleUpdatePenjualan,
  handleUpdatePenjualanStatus,
} from "./penjualan.controller.js";

const PUBLIC_ORDER_WINDOW_MS = 15 * 60 * 1000;
const PUBLIC_ORDER_MAX_REQUESTS = 20;
const publicOrderAttempts = new Map();

export function resetPublicOrderRateLimiter() {
  publicOrderAttempts.clear();
}

export function publicOrderRateLimiter(req, res, next) {
  const now = Date.now();
  const key = req.ip || req.socket?.remoteAddress || "unknown";
  const record = publicOrderAttempts.get(key);

  if (record && now > record.resetAt) {
    publicOrderAttempts.delete(key);
  }

  const current = publicOrderAttempts.get(key);
  if (current && current.count >= PUBLIC_ORDER_MAX_REQUESTS) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((current.resetAt - now) / 1000)
    );
    res.set("Retry-After", String(retryAfterSeconds));
    return res.status(429).json({
      success: false,
      message: "Terlalu banyak permintaan pesanan. Silakan coba lagi nanti.",
    });
  }

  if (!current) {
    publicOrderAttempts.set(key, {
      count: 1,
      resetAt: now + PUBLIC_ORDER_WINDOW_MS,
    });
  } else {
    current.count += 1;
  }

  return next();
}

const router = Router();

// Public unauthenticated order submission endpoint
router.post("/public", publicOrderRateLimiter, handleCreatePublicOrder);

// All administrative sales management endpoints remain strictly protected
router.use(authenticateAdmin);

router.get("/", handleListPenjualan);
router.get("/stok-produk", handleListStokProdukJadi);
router.get("/:id", handleGetPenjualan);
router.post("/", handleCreatePenjualan);
router.patch("/:id", handleUpdatePenjualan);
router.patch("/:id/status", handleUpdatePenjualanStatus);
router.patch("/:id/cancel", handleCancelPenjualan);

export default router;
