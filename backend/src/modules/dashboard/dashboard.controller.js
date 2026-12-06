import {
  getDashboardCharts,
  getDashboardRecentTransactions,
  getDashboardSummary,
} from "./dashboard.service.js";
import {
  validateDashboardPeriodQuery,
  validateRecentTransactionsQuery,
} from "./dashboard.validation.js";

export async function handleDashboardSummary(req, res, next) {
  try {
    const period = validateDashboardPeriodQuery(req.query);
    const data = await getDashboardSummary(period);

    return res.status(200).json({
      success: true,
      message: "Ringkasan dashboard berhasil diambil",
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleDashboardCharts(req, res, next) {
  try {
    const period = validateDashboardPeriodQuery(req.query);
    const data = await getDashboardCharts(period);

    return res.status(200).json({
      success: true,
      message: "Data grafik dashboard berhasil diambil",
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleDashboardRecentTransactions(req, res, next) {
  try {
    const params = validateRecentTransactionsQuery(req.query);
    const data = await getDashboardRecentTransactions(params);

    return res.status(200).json({
      success: true,
      message: "Transaksi terbaru dashboard berhasil diambil",
      data,
    });
  } catch (error) {
    return next(error);
  }
}
