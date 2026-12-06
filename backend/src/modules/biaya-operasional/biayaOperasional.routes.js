import { Router } from "express";
import { authenticateAdmin } from "../../middlewares/authMiddleware.js";
import {
  handleCancelBiaya,
  handleCreateBiaya,
  handleGetBiaya,
  handleListBiaya,
  handleListKategoriBiaya,
  handleUpdateBiaya,
} from "./biayaOperasional.controller.js";

const router = Router();

router.use(authenticateAdmin);

router.get("/", handleListBiaya);
router.get("/kategori", handleListKategoriBiaya);
router.get("/:id", handleGetBiaya);
router.post("/", handleCreateBiaya);
router.patch("/:id", handleUpdateBiaya);
router.patch("/:id/cancel", handleCancelBiaya);

export default router;
