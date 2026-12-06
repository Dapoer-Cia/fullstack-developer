import { Router } from "express";
import { authenticateAdmin } from "../../middlewares/authMiddleware.js";
import {
  handleLaporanBiayaOperasional,
  handleLaporanLabaRugi,
  handleLaporanPembelian,
  handleLaporanPengeluaran,
  handleLaporanPenjualan,
  handleLaporanProdukTerjual,
} from "./laporan.controller.js";

const router = Router();

router.use(authenticateAdmin);

function markCsvExport(req, _res, next) {
  req.forceCsvExport = true;
  next();
}

router.get("/penjualan", handleLaporanPenjualan);
router.get("/penjualan/export", markCsvExport, handleLaporanPenjualan);

router.get("/pembelian", handleLaporanPembelian);
router.get("/pembelian/export", markCsvExport, handleLaporanPembelian);

router.get("/biaya-operasional", handleLaporanBiayaOperasional);
router.get(
  "/biaya-operasional/export",
  markCsvExport,
  handleLaporanBiayaOperasional
);

router.get("/pengeluaran", handleLaporanPengeluaran);
router.get("/pengeluaran/export", markCsvExport, handleLaporanPengeluaran);

router.get("/laba-rugi", handleLaporanLabaRugi);
router.get("/laba-rugi/export", markCsvExport, handleLaporanLabaRugi);

router.get("/produk-terjual", handleLaporanProdukTerjual);
router.get("/produk-terjual/export", markCsvExport, handleLaporanProdukTerjual);

export default router;
