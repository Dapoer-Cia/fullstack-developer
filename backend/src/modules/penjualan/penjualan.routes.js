import { Router } from "express";
import { authenticateAdmin } from "../../middlewares/authMiddleware.js";
import {
  handleCancelPenjualan,
  handleCreatePenjualan,
  handleGetPenjualan,
  handleListPenjualan,
  handleListStokProdukJadi,
  handleUpdatePenjualan,
} from "./penjualan.controller.js";

const router = Router();

router.use(authenticateAdmin);

router.get("/", handleListPenjualan);
router.get("/stok-produk", handleListStokProdukJadi);
router.get("/:id", handleGetPenjualan);
router.post("/", handleCreatePenjualan);
router.patch("/:id", handleUpdatePenjualan);
router.patch("/:id/cancel", handleCancelPenjualan);

export default router;
