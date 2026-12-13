import {
  createBahanBaku,
  createBahanBakuAlias,
  getBahanBakuDetail,
  listBahanBaku,
  listBahanBakuAliases,
  removeBahanBakuAlias,
  removeOrDeactivateBahanBaku,
  setBahanBakuActiveStatus,
  updateBahanBaku,
} from "./bahanBaku.service.js";
import {
  validateAliasId,
  validateBahanBakuId,
  validateCreateAliasBody,
  validateCreateBahanBaku,
  validateListBahanBakuQuery,
  validateUpdateBahanBaku,
} from "./bahanBaku.validation.js";

export async function handleListBahanBaku(req, res, next) {
  try {
    const query = validateListBahanBakuQuery(req.query);
    const result = await listBahanBaku(query);

    return res.status(200).json({
      success: true,
      message: "Daftar bahan baku berhasil diambil",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleGetBahanBaku(req, res, next) {
  try {
    const id = validateBahanBakuId(req.params.id);
    const bahanBaku = await getBahanBakuDetail(id);

    return res.status(200).json({
      success: true,
      message: "Detail bahan baku berhasil diambil",
      data: { bahan_baku: bahanBaku },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleCreateBahanBaku(req, res, next) {
  try {
    const payload = validateCreateBahanBaku(req.body);
    const bahanBaku = await createBahanBaku(payload);

    return res.status(201).json({
      success: true,
      message: "Bahan baku berhasil ditambahkan",
      data: { bahan_baku: bahanBaku },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleUpdateBahanBaku(req, res, next) {
  try {
    const id = validateBahanBakuId(req.params.id);
    const payload = validateUpdateBahanBaku(req.body);
    const bahanBaku = await updateBahanBaku(id, payload);

    return res.status(200).json({
      success: true,
      message: "Bahan baku berhasil diperbarui",
      data: { bahan_baku: bahanBaku },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleDeactivateBahanBaku(req, res, next) {
  try {
    const id = validateBahanBakuId(req.params.id);
    const bahanBaku = await setBahanBakuActiveStatus(id, false);

    return res.status(200).json({
      success: true,
      message: "Bahan baku berhasil dinonaktifkan",
      data: { bahan_baku: bahanBaku },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleActivateBahanBaku(req, res, next) {
  try {
    const id = validateBahanBakuId(req.params.id);
    const bahanBaku = await setBahanBakuActiveStatus(id, true);

    return res.status(200).json({
      success: true,
      message: "Bahan baku berhasil diaktifkan kembali",
      data: { bahan_baku: bahanBaku },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleDeleteBahanBaku(req, res, next) {
  try {
    const id = validateBahanBakuId(req.params.id);
    const permanent = req.query?.permanent === "true";
    const result = await removeOrDeactivateBahanBaku(id, { permanent });

    const message =
      result.mode === "deleted"
        ? "Bahan baku berhasil dihapus"
        : "Bahan baku dinonaktifkan (soft deactivation)";

    return res.status(200).json({
      success: true,
      message,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleListBahanBakuAliases(req, res, next) {
  try {
    const id = validateBahanBakuId(req.params.id);
    const result = await listBahanBakuAliases(id);

    return res.status(200).json({
      success: true,
      message: "Daftar alias bahan baku berhasil diambil",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleCreateBahanBakuAlias(req, res, next) {
  try {
    const id = validateBahanBakuId(req.params.id);
    const payload = validateCreateAliasBody(req.body);
    const alias = await createBahanBakuAlias(id, payload);

    return res.status(201).json({
      success: true,
      message: "Alias bahan baku berhasil ditambahkan",
      data: { alias },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleDeleteBahanBakuAlias(req, res, next) {
  try {
    const id = validateBahanBakuId(req.params.id);
    const aliasId = validateAliasId(req.params.aliasId);
    const alias = await removeBahanBakuAlias(id, aliasId);

    return res.status(200).json({
      success: true,
      message: "Alias bahan baku berhasil dihapus",
      data: { alias },
    });
  } catch (error) {
    return next(error);
  }
}
