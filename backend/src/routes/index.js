import { Router } from "express";
import pool from "../config/database.js";
import env from "../config/env.js";
import authRoutes from "../modules/auth/auth.routes.js";
import bahanBakuRoutes from "../modules/bahan-baku/bahanBaku.routes.js";
import pembelianRoutes from "../modules/pembelian/pembelian.routes.js";
import satuanRoutes from "../modules/satuan/satuan.routes.js";

const router = Router();

router.use("/auth", authRoutes);
router.use("/satuan", satuanRoutes);
router.use("/bahan-baku", bahanBakuRoutes);
router.use("/pembelian", pembelianRoutes);

router.get("/health", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Dapoer Cia API is running",
    timestamp: new Date().toISOString(),
  });
});

router.get("/health/db", async (_req, res, next) => {
  try {
    const result = await pool.query("SELECT NOW() AS current_time;");
    const rawTimestamp = result.rows[0]?.current_time;
    const timestamp =
      rawTimestamp instanceof Date
        ? rawTimestamp.toISOString()
        : String(rawTimestamp);

    res.status(200).json({
      success: true,
      message: "PostgreSQL connection successful",
      database: env.DB_NAME,
      timestamp,
    });
  } catch (error) {
    const dbError = new Error("Database connection failed");
    dbError.statusCode = 503;
    dbError.publicMessage = "Database service is currently unavailable";
    dbError.cause = error;
    next(dbError);
  }
});

export default router;
