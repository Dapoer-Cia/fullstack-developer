import {
  createStockAdjustment,
  getMutasiDetail,
  getPersediaanBahanDetail,
  listMutasiPersediaan,
  listPersediaan,
} from "./persediaan.service.js";
import {
  validateCreateAdjustmentBody,
  validateDetailPersediaanQuery,
  validateListMutasiQuery,
  validateListPersediaanQuery,
  validatePersediaanUuid,
} from "./persediaan.validation.js";

export async function handleListPersediaan(req, res, next) {
  try {
    const filters = validateListPersediaanQuery(req.query);
    const result = await listPersediaan(filters);

    return res.status(200).json({
      success: true,
      message: "Daftar saldo persediaan bahan baku berhasil diambil",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleGetPersediaanBahan(req, res, next) {
  try {
    const bahanId = validatePersediaanUuid(req.params.bahanId, "ID bahan baku");
    const pagination = validateDetailPersediaanQuery(req.query);
    const persediaan = await getPersediaanBahanDetail(bahanId, pagination);

    return res.status(200).json({
      success: true,
      message: "Detail persediaan bahan baku berhasil diambil",
      data: { persediaan },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleListMutasi(req, res, next) {
  try {
    const filters = validateListMutasiQuery(req.query);
    const result = await listMutasiPersediaan(filters);

    return res.status(200).json({
      success: true,
      message: "Riwayat mutasi persediaan berhasil diambil",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleGetMutasi(req, res, next) {
  try {
    const id = validatePersediaanUuid(req.params.id, "ID mutasi persediaan");
    const mutasi = await getMutasiDetail(id);

    return res.status(200).json({
      success: true,
      message: "Detail mutasi persediaan berhasil diambil",
      data: { mutasi },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleCreateAdjustment(req, res, next) {
  try {
    const payload = validateCreateAdjustmentBody(req.body);
    const result = await createStockAdjustment(payload);

    return res.status(201).json({
      success: true,
      message: "Penyesuaian stok persediaan berhasil dicatat",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}
