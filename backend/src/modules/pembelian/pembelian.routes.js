import express, { Router } from "express";
import {
  authenticateAdmin,
  authenticateAdminOrTelegramDraft,
  authenticateAdminOrTelegramDraftCreate,
} from "../../middlewares/authMiddleware.js";
import {
  handleCancelDraft,
  handleConfirmDraft,
  handleCreateDraft,
  handleCreateVoiceDraft,
  handleGetDraft,
  handleGetDraftMasterOptions,
  handleGetPurchase,
  handleListDrafts,
  handleListPurchases,
  handleResolveDraftItem,
  handleUpdateDraft,
} from "./pembelian.controller.js";

const router = Router();

const rawVoiceBodyParser = express.raw({
  type: () => true,
  limit: "15mb",
});

// Static draft routes must stay above /draft/:id
router.post(
  "/draft/voice",
  authenticateAdminOrTelegramDraftCreate,
  rawVoiceBodyParser,
  handleCreateVoiceDraft
);
router.get(
  "/draft/master-options",
  authenticateAdminOrTelegramDraftCreate,
  handleGetDraftMasterOptions
);
router.get("/draft", authenticateAdmin, handleListDrafts);
router.post("/draft", authenticateAdminOrTelegramDraftCreate, handleCreateDraft);
router.post(
  "/draft/:id/resolve-item",
  authenticateAdminOrTelegramDraft,
  handleResolveDraftItem
);
router.post(
  "/draft/:id/confirm",
  authenticateAdminOrTelegramDraft,
  handleConfirmDraft
);
router.get("/draft/:id", authenticateAdminOrTelegramDraft, handleGetDraft);
router.patch("/draft/:id", authenticateAdminOrTelegramDraft, handleUpdateDraft);
router.delete("/draft/:id", authenticateAdminOrTelegramDraft, handleCancelDraft);

// Confirmed purchase endpoints remain strictly admin-only
router.get("/", authenticateAdmin, handleListPurchases);
router.get("/:id", authenticateAdmin, handleGetPurchase);

export default router;
