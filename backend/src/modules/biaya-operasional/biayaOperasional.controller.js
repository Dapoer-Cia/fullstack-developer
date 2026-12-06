import {
  cancelBiayaOperasional,
  createBiayaOperasional,
  getBiayaOperasionalDetail,
  getDaftarKategoriBiaya,
  listBiayaOperasional,
  updateBiayaOperasional,
} from "./biayaOperasional.service.js";
import {
  validateBiayaUuid,
  validateCancelBiayaBody,
  validateCreateBiayaBody,
  validateListBiayaQuery,
  validateUpdateBiayaBody,
} from "./biayaOperasional.validation.js";

export async function handleListKategoriBiaya(_req, res) {
  return res.status(200).json({
    success: true,
    message: "Daftar kategori biaya operasional berhasil diambil",
    data: {
      kategori: getDaftarKategoriBiaya(),
    },
  });
}

export async function handleListBiaya(req, res, next) {
  try {
    const filters = validateListBiayaQuery(req.query);
    const result = await listBiayaOperasional(filters);

    return res.status(200).json({
      success: true,
      message: "Daftar biaya operasional berhasil diambil",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleGetBiaya(req, res, next) {
  try {
    const id = validateBiayaUuid(req.params.id);
    const biaya = await getBiayaOperasionalDetail(id);

    return res.status(200).json({
      success: true,
      message: "Detail biaya operasional berhasil diambil",
      data: { biaya },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleCreateBiaya(req, res, next) {
  try {
    const payload = validateCreateBiayaBody(req.body);
    const biaya = await createBiayaOperasional(req.admin.id, payload);

    return res.status(201).json({
      success: true,
      message: "Biaya operasional berhasil dicatat",
      data: { biaya },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleUpdateBiaya(req, res, next) {
  try {
    const id = validateBiayaUuid(req.params.id);
    const payload = validateUpdateBiayaBody(req.body);
    const biaya = await updateBiayaOperasional(id, payload);

    return res.status(200).json({
      success: true,
      message: "Biaya operasional berhasil diperbarui",
      data: { biaya },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleCancelBiaya(req, res, next) {
  try {
    const id = validateBiayaUuid(req.params.id);
    const payload = validateCancelBiayaBody(req.body);
    const biaya = await cancelBiayaOperasional(id, payload);

    return res.status(200).json({
      success: true,
      message: "Biaya operasional berhasil dibatalkan",
      data: { biaya },
    });
  } catch (error) {
    return next(error);
  }
}
