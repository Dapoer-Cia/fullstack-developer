import {
  createProduk,
  getProdukDetail,
  listProduk,
  removeOrDeactivateProduk,
  setProdukActiveStatus,
  updateProduk,
} from "./produk.service.js";
import {
  validateCreateProduk,
  validateListProdukQuery,
  validateProdukId,
  validateUpdateProduk,
} from "./produk.validation.js";

export async function handleListProduk(req, res, next) {
  try {
    const query = validateListProdukQuery(req.query);
    const result = await listProduk(query);

    return res.status(200).json({
      success: true,
      message: "Daftar produk berhasil diambil",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleGetProduk(req, res, next) {
  try {
    const id = validateProdukId(req.params.id);
    const produk = await getProdukDetail(id);

    return res.status(200).json({
      success: true,
      message: "Detail produk berhasil diambil",
      data: { produk },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleCreateProduk(req, res, next) {
  try {
    const payload = validateCreateProduk(req.body);
    const produk = await createProduk(payload);

    return res.status(201).json({
      success: true,
      message: "Produk berhasil ditambahkan",
      data: { produk },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleUpdateProduk(req, res, next) {
  try {
    const id = validateProdukId(req.params.id);
    const payload = validateUpdateProduk(req.body);
    const produk = await updateProduk(id, payload);

    return res.status(200).json({
      success: true,
      message: "Produk berhasil diperbarui",
      data: { produk },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleDeactivateProduk(req, res, next) {
  try {
    const id = validateProdukId(req.params.id);
    const produk = await setProdukActiveStatus(id, false);

    return res.status(200).json({
      success: true,
      message: "Produk berhasil dinonaktifkan",
      data: { produk },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleActivateProduk(req, res, next) {
  try {
    const id = validateProdukId(req.params.id);
    const produk = await setProdukActiveStatus(id, true);

    return res.status(200).json({
      success: true,
      message: "Produk berhasil diaktifkan kembali",
      data: { produk },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleDeleteProduk(req, res, next) {
  try {
    const id = validateProdukId(req.params.id);
    const permanent = req.query?.permanent === "true";
    const result = await removeOrDeactivateProduk(id, { permanent });

    const message =
      result.mode === "deleted"
        ? "Produk berhasil dihapus"
        : "Produk dinonaktifkan (soft deactivation)";

    return res.status(200).json({
      success: true,
      message,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}
