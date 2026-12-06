import {
  createSatuan,
  getSatuanDetail,
  listSatuan,
  removeSatuan,
  updateSatuan,
} from "./satuan.service.js";
import {
  validateCreateSatuan,
  validateListSatuanQuery,
  validateSatuanId,
  validateUpdateSatuan,
} from "./satuan.validation.js";

export async function handleListSatuan(req, res, next) {
  try {
    const query = validateListSatuanQuery(req.query);
    const result = await listSatuan(query);

    return res.status(200).json({
      success: true,
      message: "Daftar satuan bahan berhasil diambil",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleGetSatuan(req, res, next) {
  try {
    const id = validateSatuanId(req.params.id);
    const satuan = await getSatuanDetail(id);

    return res.status(200).json({
      success: true,
      message: "Detail satuan bahan berhasil diambil",
      data: { satuan },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleCreateSatuan(req, res, next) {
  try {
    const payload = validateCreateSatuan(req.body);
    const satuan = await createSatuan(payload);

    return res.status(201).json({
      success: true,
      message: "Satuan bahan berhasil ditambahkan",
      data: { satuan },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleUpdateSatuan(req, res, next) {
  try {
    const id = validateSatuanId(req.params.id);
    const payload = validateUpdateSatuan(req.body);
    const satuan = await updateSatuan(id, payload);

    return res.status(200).json({
      success: true,
      message: "Satuan bahan berhasil diperbarui",
      data: { satuan },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleDeleteSatuan(req, res, next) {
  try {
    const id = validateSatuanId(req.params.id);
    const deleted = await removeSatuan(id);

    return res.status(200).json({
      success: true,
      message: "Satuan bahan berhasil dihapus",
      data: { satuan: deleted },
    });
  } catch (error) {
    return next(error);
  }
}
