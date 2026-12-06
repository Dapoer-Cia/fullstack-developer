import { Router } from "express";
import { authenticateAdmin } from "../../middlewares/authMiddleware.js";
import {
  handleCancelBatch,
  handleCompleteBatch,
  handleCreateBatch,
  handleGetBatch,
  handleListBatch,
  handleStartBatch,
  handleUpdateBatch,
} from "./batchProduksi.controller.js";

const router = Router();

router.use(authenticateAdmin);

router.get("/", handleListBatch);
router.get("/:id", handleGetBatch);
router.post("/", handleCreateBatch);
router.patch("/:id", handleUpdateBatch);
router.patch("/:id/start", handleStartBatch);
router.patch("/:id/complete", handleCompleteBatch);
router.patch("/:id/cancel", handleCancelBatch);

export default router;
