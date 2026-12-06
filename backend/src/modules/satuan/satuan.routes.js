import { Router } from "express";
import { authenticateAdmin } from "../../middlewares/authMiddleware.js";
import {
  handleCreateSatuan,
  handleDeleteSatuan,
  handleGetSatuan,
  handleListSatuan,
  handleUpdateSatuan,
} from "./satuan.controller.js";

const router = Router();

router.use(authenticateAdmin);

router.get("/", handleListSatuan);
router.get("/:id", handleGetSatuan);
router.post("/", handleCreateSatuan);
router.patch("/:id", handleUpdateSatuan);
router.delete("/:id", handleDeleteSatuan);

export default router;
