import {
  cancelBatchProduksi,
  completeBatchProduksi,
  createBatchProduksi,
  getBatchProduksiDetail,
  listBatchProduksi,
  startBatchProduksi,
  updateBatchProduksi,
} from "./batchProduksi.service.js";
import {
  validateBatchUuid,
  validateCancelBatchBody,
  validateCompleteBatchBody,
  validateCreateBatchBody,
  validateListBatchQuery,
  validateUpdateBatchBody,
} from "./batchProduksi.validation.js";

export async function handleListBatch(req, res, next) {
  try {
    const filters = validateListBatchQuery(req.query);
    const result = await listBatchProduksi(filters);

    return res.status(200).json({
      success: true,
      message: "Daftar batch produksi berhasil diambil",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleGetBatch(req, res, next) {
  try {
    const id = validateBatchUuid(req.params.id);
    const batch = await getBatchProduksiDetail(id);

    return res.status(200).json({
      success: true,
      message: "Detail batch produksi berhasil diambil",
      data: { batch },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleCreateBatch(req, res, next) {
  try {
    const payload = validateCreateBatchBody(req.body);
    const batch = await createBatchProduksi(req.admin.id, payload);

    return res.status(201).json({
      success: true,
      message: "Batch produksi berhasil dibuat",
      data: { batch },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleUpdateBatch(req, res, next) {
  try {
    const id = validateBatchUuid(req.params.id);
    const payload = validateUpdateBatchBody(req.body);
    const batch = await updateBatchProduksi(id, payload);

    return res.status(200).json({
      success: true,
      message: "Batch produksi berhasil diperbarui",
      data: { batch },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleStartBatch(req, res, next) {
  try {
    const id = validateBatchUuid(req.params.id);
    const batch = await startBatchProduksi(id);

    return res.status(200).json({
      success: true,
      message: "Batch produksi berhasil dimulai",
      data: { batch },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleCompleteBatch(req, res, next) {
  try {
    const id = validateBatchUuid(req.params.id);
    const payload = validateCompleteBatchBody(req.body);
    const batch = await completeBatchProduksi(id, payload);

    return res.status(200).json({
      success: true,
      message:
        "Batch produksi berhasil diselesaikan dan stok bahan baku telah dipotong secara atomik",
      data: { batch },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleCancelBatch(req, res, next) {
  try {
    const id = validateBatchUuid(req.params.id);
    const payload = validateCancelBatchBody(req.body);
    const batch = await cancelBatchProduksi(id, payload);

    return res.status(200).json({
      success: true,
      message: "Batch produksi berhasil dibatalkan",
      data: { batch },
    });
  } catch (error) {
    return next(error);
  }
}
