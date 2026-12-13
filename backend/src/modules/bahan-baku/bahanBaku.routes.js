import { Router } from "express";
import { authenticateAdmin } from "../../middlewares/authMiddleware.js";
import {
  handleActivateBahanBaku,
  handleCreateBahanBaku,
  handleCreateBahanBakuAlias,
  handleDeactivateBahanBaku,
  handleDeleteBahanBaku,
  handleDeleteBahanBakuAlias,
  handleGetBahanBaku,
  handleListBahanBaku,
  handleListBahanBakuAliases,
  handleUpdateBahanBaku,
} from "./bahanBaku.controller.js";

const router = Router();

router.use(authenticateAdmin);

router.get("/", handleListBahanBaku);
router.get("/:id/alias", handleListBahanBakuAliases);
router.post("/:id/alias", handleCreateBahanBakuAlias);
router.delete("/:id/alias/:aliasId", handleDeleteBahanBakuAlias);
router.get("/:id", handleGetBahanBaku);
router.post("/", handleCreateBahanBaku);
router.patch("/:id", handleUpdateBahanBaku);
router.patch("/:id/deactivate", handleDeactivateBahanBaku);
router.patch("/:id/activate", handleActivateBahanBaku);
router.delete("/:id", handleDeleteBahanBaku);

export default router;
