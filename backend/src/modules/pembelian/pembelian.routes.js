import { Router } from "express";
import { authenticateAdmin } from "../../middlewares/authMiddleware.js";
import {
  handleCancelDraft,
  handleConfirmDraft,
  handleCreateDraft,
  handleGetDraft,
  handleGetPurchase,
  handleListPurchases,
  handleUpdateDraft,
} from "./pembelian.controller.js";

const router = Router();

router.use(authenticateAdmin);

router.post("/draft", handleCreateDraft);
router.get("/draft/:id", handleGetDraft);
router.patch("/draft/:id", handleUpdateDraft);
router.delete("/draft/:id", handleCancelDraft);
router.post("/draft/:id/confirm", handleConfirmDraft);

router.get("/", handleListPurchases);
router.get("/:id", handleGetPurchase);

export default router;
