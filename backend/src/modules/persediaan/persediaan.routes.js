import { Router } from "express";
import { authenticateAdmin } from "../../middlewares/authMiddleware.js";
import {
  handleCreateAdjustment,
  handleGetMutasi,
  handleGetPersediaanBahan,
  handleListMutasi,
  handleListPersediaan,
} from "./persediaan.controller.js";

const router = Router();

router.use(authenticateAdmin);

router.get("/", handleListPersediaan);
router.get("/mutasi", handleListMutasi);
router.get("/mutasi/:id", handleGetMutasi);
router.post("/penyesuaian", handleCreateAdjustment);
router.get("/:bahanId", handleGetPersediaanBahan);

export default router;
