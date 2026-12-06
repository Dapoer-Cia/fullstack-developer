import {
  addKomposisiItems,
  createResep,
  getResepDetail,
  listKomposisiResep,
  listResep,
  removeKomposisiItem,
  removeOrDeactivateResep,
  replaceAllKomposisi,
  setResepActiveStatus,
  updateKomposisiItem,
  updateResep,
} from "./resep.service.js";
import {
  validateAddKomposisi,
  validateCreateResep,
  validateListResepQuery,
  validateReplaceKomposisi,
  validateUpdateKomposisiDetail,
  validateUpdateResep,
  validateUuid,
} from "./resep.validation.js";

export async function handleListResep(req, res, next) {
  try {
    const filters = validateListResepQuery(req.query);
    const result = await listResep(filters);

    return res.status(200).json({
      success: true,
      message: "Daftar resep berhasil diambil",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleGetResep(req, res, next) {
  try {
    const id = validateUuid(req.params.id, "ID resep");
    const resep = await getResepDetail(id);

    return res.status(200).json({
      success: true,
      message: "Detail resep berhasil diambil",
      data: { resep },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleCreateResep(req, res, next) {
  try {
    const payload = validateCreateResep(req.body);
    const resep = await createResep(req.admin.id, payload);

    return res.status(201).json({
      success: true,
      message: "Resep berhasil dibuat",
      data: { resep },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleUpdateResep(req, res, next) {
  try {
    const id = validateUuid(req.params.id, "ID resep");
    const payload = validateUpdateResep(req.body);
    const resep = await updateResep(id, payload);

    return res.status(200).json({
      success: true,
      message: "Resep berhasil diperbarui",
      data: { resep },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleDeactivateResep(req, res, next) {
  try {
    const id = validateUuid(req.params.id, "ID resep");
    const resep = await setResepActiveStatus(id, false);

    return res.status(200).json({
      success: true,
      message: "Resep berhasil dinonaktifkan",
      data: { resep },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleActivateResep(req, res, next) {
  try {
    const id = validateUuid(req.params.id, "ID resep");
    const resep = await setResepActiveStatus(id, true);

    return res.status(200).json({
      success: true,
      message: "Resep berhasil diaktifkan kembali",
      data: { resep },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleDeleteResep(req, res, next) {
  try {
    const id = validateUuid(req.params.id, "ID resep");
    const permanent = req.query?.permanent === "true";
    const result = await removeOrDeactivateResep(id, { permanent });

    const message =
      result.mode === "deleted"
        ? "Resep berhasil dihapus"
        : "Resep dinonaktifkan (soft deactivation)";

    return res.status(200).json({
      success: true,
      message,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleListKomposisi(req, res, next) {
  try {
    const resepId = validateUuid(req.params.id, "ID resep");
    const komposisi = await listKomposisiResep(resepId);

    return res.status(200).json({
      success: true,
      message: "Komposisi resep berhasil diambil",
      data: { komposisi },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleAddKomposisi(req, res, next) {
  try {
    const resepId = validateUuid(req.params.id, "ID resep");
    const items = validateAddKomposisi(req.body);
    const result = await addKomposisiItems(resepId, items);

    return res.status(201).json({
      success: true,
      message: "Komposisi bahan baku berhasil ditambahkan ke resep",
      data: {
        komposisi_ditambahkan:
          result.added.length === 1 ? result.added[0] : result.added,
        resep: result.resep,
      },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleReplaceKomposisi(req, res, next) {
  try {
    const resepId = validateUuid(req.params.id, "ID resep");
    const items = validateReplaceKomposisi(req.body);
    const resep = await replaceAllKomposisi(resepId, items);

    return res.status(200).json({
      success: true,
      message: "Seluruh komposisi resep berhasil diperbarui",
      data: { resep },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleUpdateKomposisiDetail(req, res, next) {
  try {
    const resepId = validateUuid(req.params.id, "ID resep");
    const detailId = validateUuid(req.params.detailId, "ID detail komposisi");
    const payload = validateUpdateKomposisiDetail(req.body);

    const detail = await updateKomposisiItem(resepId, detailId, payload);

    return res.status(200).json({
      success: true,
      message: "Detail komposisi resep berhasil diperbarui",
      data: { detail_komposisi: detail },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleDeleteKomposisiDetail(req, res, next) {
  try {
    const resepId = validateUuid(req.params.id, "ID resep");
    const detailId = validateUuid(req.params.detailId, "ID detail komposisi");
    const deleted = await removeKomposisiItem(resepId, detailId);

    return res.status(200).json({
      success: true,
      message: "Detail komposisi berhasil dihapus dari resep",
      data: { detail_komposisi: deleted },
    });
  } catch (error) {
    return next(error);
  }
}
