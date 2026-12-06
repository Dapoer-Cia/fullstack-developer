import { Router } from "express";
import { authenticateAdmin } from "../../middlewares/authMiddleware.js";
import {
  handleActivateBahanBaku,
  handleCreateBahanBaku,
  handleDeactivateBahanBaku,
  handleDeleteBahanBaku,
  handleGetBahanBaku,
  handleListBahanBaku,
  handleUpdateBahanBaku,
} from "./bahanBaku.controller.js";

const router = Router();

router.use(authenticateAdmin);

router.get("/", handleListBahanBaku);
router.get("/:id", handleGetBahanBaku);
router.post("/", handleCreateBahanBaku);
router.patch("/:id", handleUpdateBahanBaku);
router.patch("/:id/deactivate", handleDeactivateBahanBaku);
router.patch("/:id/activate", handleActivateBahanBaku);
router.delete("/:id", handleDeleteBahanBaku);

export default router;
