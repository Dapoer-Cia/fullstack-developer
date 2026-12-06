import { Router } from "express";
import { authenticateAdmin } from "../../middlewares/authMiddleware.js";
import {
  handleDashboardCharts,
  handleDashboardRecentTransactions,
  handleDashboardSummary,
} from "./dashboard.controller.js";

const router = Router();

router.use(authenticateAdmin);

router.get("/summary", handleDashboardSummary);
router.get("/charts", handleDashboardCharts);
router.get("/recent-transactions", handleDashboardRecentTransactions);

export default router;
