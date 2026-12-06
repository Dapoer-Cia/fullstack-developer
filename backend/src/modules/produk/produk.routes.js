import { Router } from "express";
import { authenticateAdmin } from "../../middlewares/authMiddleware.js";
import {
  handleActivateProduk,
  handleCreateProduk,
  handleDeactivateProduk,
  handleDeleteProduk,
  handleGetProduk,
  handleListProduk,
  handleUpdateProduk,
} from "./produk.controller.js";

const router = Router();

router.use(authenticateAdmin);

router.get("/", handleListProduk);
router.get("/:id", handleGetProduk);
router.post("/", handleCreateProduk);
router.patch("/:id", handleUpdateProduk);
router.patch("/:id/deactivate", handleDeactivateProduk);
router.patch("/:id/activate", handleActivateProduk);
router.delete("/:id", handleDeleteProduk);

export default router;
