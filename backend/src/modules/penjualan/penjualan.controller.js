import {
  cancelPenjualan,
  completePenjualanOrder,
  createPenjualan,
  createPublicOrder,
  getPenjualanDetail,
  listPenjualan,
  listStokProdukJadi,
  updatePenjualan,
} from "./penjualan.service.js";
import {
  validateCancelPenjualanBody,
  validateCreatePenjualanBody,
  validateCreatePublicOrderBody,
  validateListPenjualanQuery,
  validatePenjualanUuid,
  validateStokProdukQuery,
  validateUpdatePenjualanBody,
  validateUpdatePenjualanStatusBody,
} from "./penjualan.validation.js";

export async function handleListPenjualan(req, res, next) {
  try {
    const filters = validateListPenjualanQuery(req.query);
    const result = await listPenjualan(filters);

    return res.status(200).json({
      success: true,
      message: "Daftar transaksi penjualan berhasil diambil",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleListStokProdukJadi(req, res, next) {
  try {
    const query = validateStokProdukQuery(req.query);
    const result = await listStokProdukJadi(query);

    return res.status(200).json({
      success: true,
      message: "Ringkasan stok produk jadi berhasil diambil",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleGetPenjualan(req, res, next) {
  try {
    const id = validatePenjualanUuid(req.params.id);
    const penjualan = await getPenjualanDetail(id);

    return res.status(200).json({
      success: true,
      message: "Detail transaksi penjualan berhasil diambil",
      data: { penjualan },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleCreatePublicOrder(req, res, next) {
  try {
    const payload = validateCreatePublicOrderBody(req.body);
    const result = await createPublicOrder(payload);

    return res.status(201).json({
      success: true,
      message: "Pesanan berhasil disimpan",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleCreatePenjualan(req, res, next) {
  try {
    const payload = validateCreatePenjualanBody(req.body);
    const result = await createPenjualan(req.admin.id, payload);

    return res.status(201).json({
      success: true,
      message: "Transaksi penjualan berhasil dicatat",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleUpdatePenjualan(req, res, next) {
  try {
    const id = validatePenjualanUuid(req.params.id);
    const payload = validateUpdatePenjualanBody(req.body);
    const penjualan = await updatePenjualan(id, payload);

    return res.status(200).json({
      success: true,
      message: "Transaksi penjualan berhasil diperbarui",
      data: { penjualan },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleUpdatePenjualanStatus(req, res, next) {
  try {
    const id = validatePenjualanUuid(req.params.id);
    const payload = validateUpdatePenjualanStatusBody(req.body);
    const result = await completePenjualanOrder(id, payload);

    return res.status(200).json({
      success: true,
      message: "Status pesanan berhasil diperbarui menjadi selesai",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleCancelPenjualan(req, res, next) {
  try {
    const id = validatePenjualanUuid(req.params.id);
    const payload = validateCancelPenjualanBody(req.body);
    const penjualan = await cancelPenjualan(id, payload);

    return res.status(200).json({
      success: true,
      message:
        "Transaksi penjualan berhasil dibatalkan dan kuota stok produk jadi telah dikembalikan",
      data: { penjualan },
    });
  } catch (error) {
    return next(error);
  }
}
