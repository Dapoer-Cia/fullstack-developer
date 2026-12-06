import { Router } from "express";
import pool from "../config/database.js";
import { authenticateAdmin } from "../middlewares/authMiddleware.js";
import authRoutes from "../modules/auth/auth.routes.js";
import bahanBakuRoutes from "../modules/bahan-baku/bahanBaku.routes.js";
import batchProduksiRoutes from "../modules/batch-produksi/batchProduksi.routes.js";
import biayaOperasionalRoutes from "../modules/biaya-operasional/biayaOperasional.routes.js";
import dashboardRoutes from "../modules/dashboard/dashboard.routes.js";
import estimasiProduksiRoutes from "../modules/estimasi-produksi/estimasiProduksi.routes.js";
import laporanRoutes from "../modules/laporan/laporan.routes.js";
import pembelianRoutes from "../modules/pembelian/pembelian.routes.js";
import penjualanRoutes from "../modules/penjualan/penjualan.routes.js";
import persediaanRoutes from "../modules/persediaan/persediaan.routes.js";
import produkRoutes from "../modules/produk/produk.routes.js";
import resepRoutes from "../modules/resep/resep.routes.js";
import satuanRoutes from "../modules/satuan/satuan.routes.js";

const router = Router();

router.use("/auth", authRoutes);
router.use("/satuan", satuanRoutes);
router.use("/bahan-baku", bahanBakuRoutes);
router.use("/produk", produkRoutes);
router.use("/resep", resepRoutes);
router.use("/pembelian", pembelianRoutes);
router.use("/estimasi-produksi", estimasiProduksiRoutes);
router.use("/batch-produksi", batchProduksiRoutes);
router.use("/persediaan", persediaanRoutes);
router.use("/penjualan", penjualanRoutes);
router.use("/biaya-operasional", biayaOperasionalRoutes);
router.use("/dashboard", dashboardRoutes);
router.use("/laporan", laporanRoutes);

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

// Mount every private/business API after this guard. Public auth and health routes stay above it.
router.use(authenticateAdmin);

export default router;
