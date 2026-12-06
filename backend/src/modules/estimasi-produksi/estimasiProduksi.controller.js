import {
  cancelEstimasiProduksi,
  createEstimasiProduksi,
  getEstimasiProduksiDetail,
  listEstimasiProduksi,
  updateEstimasiProduksi,
} from "./estimasiProduksi.service.js";
import {
  validateCreateEstimasiBody,
  validateEstimasiUuid,
  validateListEstimasiQuery,
  validateUpdateEstimasiBody,
} from "./estimasiProduksi.validation.js";

export async function handleListEstimasi(req, res, next) {
  try {
    const filters = validateListEstimasiQuery(req.query);
    const result = await listEstimasiProduksi(filters);

    return res.status(200).json({
      success: true,
      message: "Daftar estimasi produksi berhasil diambil",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleGetEstimasi(req, res, next) {
  try {
    const id = validateEstimasiUuid(req.params.id);
    const estimasi = await getEstimasiProduksiDetail(id);

    return res.status(200).json({
      success: true,
      message: "Detail estimasi produksi berhasil diambil",
      data: { estimasi },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleCreateEstimasi(req, res, next) {
  try {
    const payload = validateCreateEstimasiBody(req.body);
    const estimasi = await createEstimasiProduksi(req.admin.id, payload);

    return res.status(201).json({
      success: true,
      message: "Estimasi produksi berhasil dibuat",
      data: { estimasi },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleUpdateEstimasi(req, res, next) {
  try {
    const id = validateEstimasiUuid(req.params.id);
    const payload = validateUpdateEstimasiBody(req.body);
    const estimasi = await updateEstimasiProduksi(id, payload);

    return res.status(200).json({
      success: true,
      message: "Estimasi produksi berhasil diperbarui",
      data: { estimasi },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleCancelEstimasi(req, res, next) {
  try {
    const id = validateEstimasiUuid(req.params.id);
    const estimasi = await cancelEstimasiProduksi(id);

    return res.status(200).json({
      success: true,
      message: "Estimasi produksi berhasil dibatalkan",
      data: { estimasi },
    });
  } catch (error) {
    return next(error);
  }
}
