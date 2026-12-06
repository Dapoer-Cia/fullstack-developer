import { DEFINISI_METRIK_KEUANGAN } from "../laporan/utils/reportHelpers.js";
import {
  queryDashboardCharts,
  queryDashboardSummary,
  queryRecentTransactions,
} from "./dashboard.repository.js";

export async function getDashboardSummary(period) {
  const summary = await queryDashboardSummary(period);

  return {
    periode: period,
    ...summary,
    definisi_metrik: DEFINISI_METRIK_KEUANGAN,
  };
}

export async function getDashboardCharts(period) {
  const charts = await queryDashboardCharts(period);

  return {
    periode: period,
    ...charts,
  };
}

export async function getDashboardRecentTransactions(params) {
  const items = await queryRecentTransactions(params);

  return {
    periode: {
      tanggal_dari: params.tanggal_dari,
      tanggal_sampai: params.tanggal_sampai,
      mode_filter: params.mode_filter,
    },
    items,
  };
}
