import { Router } from "express";
import { authenticateAdmin } from "../../middlewares/authMiddleware.js";
import {
  handleCancelEstimasi,
  handleCreateEstimasi,
  handleGetEstimasi,
  handleListEstimasi,
  handleUpdateEstimasi,
} from "./estimasiProduksi.controller.js";

const router = Router();

router.use(authenticateAdmin);

router.get("/", handleListEstimasi);
router.get("/:id", handleGetEstimasi);
router.post("/", handleCreateEstimasi);
router.patch("/:id", handleUpdateEstimasi);
router.patch("/:id/cancel", handleCancelEstimasi);

export default router;
