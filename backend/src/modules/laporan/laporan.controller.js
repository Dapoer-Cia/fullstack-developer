import {
  generateLaporanBiayaOperasional,
  generateLaporanLabaRugi,
  generateLaporanPembelian,
  generateLaporanPengeluaran,
  generateLaporanPenjualan,
  generateLaporanProdukTerjual,
} from "./laporan.service.js";
import {
  validateLaporanBiayaQuery,
  validateLaporanLabaRugiQuery,
  validateLaporanPembelianQuery,
  validateLaporanPengeluaranQuery,
  validateLaporanPenjualanQuery,
  validateLaporanProdukTerjualQuery,
} from "./laporan.validation.js";

function sendReportResponse(res, result, message) {
  if (result.isCsv) {
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${result.filename}"`
    );
    return res.status(200).send(result.csv);
  }

  return res.status(200).json({
    success: true,
    message,
    data: result.data,
  });
}

export async function handleLaporanPenjualan(req, res, next) {
  try {
    const query = req.forceCsvExport
      ? { ...req.query, format: "csv" }
      : req.query;
    const params = validateLaporanPenjualanQuery(query);
    const result = await generateLaporanPenjualan(params);
    return sendReportResponse(
      res,
      result,
      "Laporan penjualan berhasil diambil"
    );
  } catch (error) {
    return next(error);
  }
}

export async function handleLaporanPembelian(req, res, next) {
  try {
    const query = req.forceCsvExport
      ? { ...req.query, format: "csv" }
      : req.query;
    const params = validateLaporanPembelianQuery(query);
    const result = await generateLaporanPembelian(params);
    return sendReportResponse(
      res,
      result,
      "Laporan pembelian bahan baku berhasil diambil"
    );
  } catch (error) {
    return next(error);
  }
}

export async function handleLaporanBiayaOperasional(req, res, next) {
  try {
    const query = req.forceCsvExport
      ? { ...req.query, format: "csv" }
      : req.query;
    const params = validateLaporanBiayaQuery(query);
    const result = await generateLaporanBiayaOperasional(params);
    return sendReportResponse(
      res,
      result,
      "Laporan biaya operasional berhasil diambil"
    );
  } catch (error) {
    return next(error);
  }
}

export async function handleLaporanPengeluaran(req, res, next) {
  try {
    const query = req.forceCsvExport
      ? { ...req.query, format: "csv" }
      : req.query;
    const params = validateLaporanPengeluaranQuery(query);
    const result = await generateLaporanPengeluaran(params);
    return sendReportResponse(
      res,
      result,
      "Laporan pengeluaran berhasil diambil"
    );
  } catch (error) {
    return next(error);
  }
}

export async function handleLaporanLabaRugi(req, res, next) {
  try {
    const query = req.forceCsvExport
      ? { ...req.query, format: "csv" }
      : req.query;
    const params = validateLaporanLabaRugiQuery(query);
    const result = await generateLaporanLabaRugi(params);
    return sendReportResponse(
      res,
      result,
      "Laporan laba/rugi operasional berhasil diambil"
    );
  } catch (error) {
    return next(error);
  }
}

export async function handleLaporanProdukTerjual(req, res, next) {
  try {
    const query = req.forceCsvExport
      ? { ...req.query, format: "csv" }
      : req.query;
    const params = validateLaporanProdukTerjualQuery(query);
    const result = await generateLaporanProdukTerjual(params);
    return sendReportResponse(
      res,
      result,
      "Laporan ringkasan produk terjual berhasil diambil"
    );
  } catch (error) {
    return next(error);
  }
}
