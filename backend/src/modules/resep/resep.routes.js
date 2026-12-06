import { Router } from "express";
import { authenticateAdmin } from "../../middlewares/authMiddleware.js";
import {
  handleActivateResep,
  handleAddKomposisi,
  handleCreateResep,
  handleDeactivateResep,
  handleDeleteKomposisiDetail,
  handleDeleteResep,
  handleGetResep,
  handleListKomposisi,
  handleListResep,
  handleReplaceKomposisi,
  handleUpdateKomposisiDetail,
  handleUpdateResep,
} from "./resep.controller.js";

const router = Router();

router.use(authenticateAdmin);

router.get("/", handleListResep);
router.get("/:id", handleGetResep);
router.post("/", handleCreateResep);
router.patch("/:id", handleUpdateResep);
router.patch("/:id/deactivate", handleDeactivateResep);
router.patch("/:id/activate", handleActivateResep);
router.delete("/:id", handleDeleteResep);

router.get("/:id/komposisi", handleListKomposisi);
router.post("/:id/komposisi", handleAddKomposisi);
router.put("/:id/komposisi", handleReplaceKomposisi);
router.patch("/:id/komposisi/:detailId", handleUpdateKomposisiDetail);
router.delete("/:id/komposisi/:detailId", handleDeleteKomposisiDetail);

export default router;
