import { Router } from "express";
import { authenticateAdmin } from "../../middlewares/authMiddleware.js";
import {
  getAuthenticatedAdmin,
  loginAdmin,
  logoutAdmin,
} from "./auth.controller.js";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 10;
const loginAttempts = new Map();

function loginRateLimiter(req, res, next) {
  const now = Date.now();
  const key = req.ip || "unknown";
  const record = loginAttempts.get(key);

  if (record && now > record.resetAt) {
    loginAttempts.delete(key);
  }

  const activeRecord = loginAttempts.get(key);
  if (activeRecord && activeRecord.count >= MAX_FAILED_ATTEMPTS) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((activeRecord.resetAt - now) / 1000)
    );
    res.set("Retry-After", String(retryAfterSeconds));
    return res.status(429).json({
      success: false,
      message: "Too many login attempts. Please try again later.",
    });
  }

  res.on("finish", () => {
    if (res.statusCode === 200) {
      loginAttempts.delete(key);
      return;
    }

    if (res.statusCode === 401 || res.statusCode === 403) {
      const current = loginAttempts.get(key);
      if (!current || Date.now() > current.resetAt) {
        loginAttempts.set(key, {
          count: 1,
          resetAt: Date.now() + WINDOW_MS,
        });
      } else {
        current.count += 1;
      }
    }
  });

  return next();
}

const router = Router();

router.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

router.post("/login", loginRateLimiter, loginAdmin);
router.get("/me", authenticateAdmin, getAuthenticatedAdmin);
router.post("/logout", authenticateAdmin, logoutAdmin);

export default router;
