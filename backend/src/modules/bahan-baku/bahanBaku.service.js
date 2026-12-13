import {
  checkBahanBakuUsage,
  deleteAliasBahanBaku,
  findAliasByIdAndBahanId,
  findAliasByNormalName,
  findAliasesByBahanId,
  findAllBahanBaku,
  findBahanBakuById,
  findBahanBakuByNormalizedName,
  hardDeleteBahanBaku,
  insertAliasBahanBaku,
  insertBahanBakuWithDefaultUnit,
  updateBahanBakuById,
} from "./bahanBaku.repository.js";

function createHttpError(statusCode, publicMessage) {
  const error = new Error(publicMessage);
  error.statusCode = statusCode;
  error.publicMessage = publicMessage;
  return error;
}

export async function listBahanBaku(filters) {
  const { items, totalItems } = await findAllBahanBaku(filters);
  const totalPages = Math.max(1, Math.ceil(totalItems / filters.limit));

  return {
    items,
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total_items: totalItems,
      total_pages: totalPages,
    },
  };
}

export async function getBahanBakuDetail(id) {
  const bahan = await findBahanBakuById(id);
  if (!bahan) {
    throw createHttpError(404, "Bahan baku tidak ditemukan");
  }
  return bahan;
}

export async function createBahanBaku(payload) {
  const duplicate = await findBahanBakuByNormalizedName(payload.nama_bahan);
  if (duplicate) {
    throw createHttpError(
      409,
      `Bahan baku dengan nama "${duplicate.nama_bahan}" sudah terdaftar`
    );
  }

  try {
    return await insertBahanBakuWithDefaultUnit(payload);
  } catch (error) {
    if (error.code === "23505") {
      throw createHttpError(409, "Nama bahan baku sudah terdaftar");
    }
    throw error;
  }
}

export async function updateBahanBaku(id, payload) {
  const existing = await findBahanBakuById(id);
  if (!existing) {
    throw createHttpError(404, "Bahan baku tidak ditemukan");
  }

  if (payload.nama_bahan !== undefined) {
    const duplicate = await findBahanBakuByNormalizedName(
      payload.nama_bahan,
      id
    );
    if (duplicate) {
      throw createHttpError(
        409,
        `Bahan baku dengan nama "${duplicate.nama_bahan}" sudah terdaftar`
      );
    }
  }

  try {
    return await updateBahanBakuById(id, payload);
  } catch (error) {
    if (error.code === "23505") {
      throw createHttpError(409, "Nama bahan baku sudah terdaftar");
    }
    throw error;
  }
}

export async function setBahanBakuActiveStatus(id, aktif) {
  const existing = await findBahanBakuById(id);
  if (!existing) {
    throw createHttpError(404, "Bahan baku tidak ditemukan");
  }

  return updateBahanBakuById(id, { aktif });
}

export async function removeOrDeactivateBahanBaku(id, { permanent = false } = {}) {
  const existing = await findBahanBakuById(id);
  if (!existing) {
    throw createHttpError(404, "Bahan baku tidak ditemukan");
  }

  const isUsed = await checkBahanBakuUsage(id);

  if (!permanent || isUsed) {
    const updated = await updateBahanBakuById(id, { aktif: false });
    return {
      mode: "deactivated",
      used_in_transactions: isUsed,
      bahan_baku: updated,
    };
  }

  await hardDeleteBahanBaku(id);
  return {
    mode: "deleted",
    used_in_transactions: false,
    bahan_baku: existing,
  };
}

export async function listBahanBakuAliases(bahanBakuId) {
  const existing = await findBahanBakuById(bahanBakuId);
  if (!existing) {
    throw createHttpError(404, "Bahan baku tidak ditemukan");
  }

  const items = await findAliasesByBahanId(bahanBakuId);
  return {
    bahan_baku_id: existing.id,
    nama_bahan: existing.nama_bahan,
    items,
  };
}

export async function createBahanBakuAlias(
  bahanBakuId,
  { nama_alias, nama_alias_normal }
) {
  const existing = await findBahanBakuById(bahanBakuId);
  if (!existing) {
    throw createHttpError(404, "Bahan baku tidak ditemukan");
  }

  const masterConflict = await findBahanBakuByNormalizedName(nama_alias_normal);
  if (masterConflict) {
    if (masterConflict.id === bahanBakuId) {
      throw createHttpError(
        409,
        `Nama alias "${nama_alias}" sama dengan nama master bahan baku ini`
      );
    }
    throw createHttpError(
      409,
      `Nama alias "${nama_alias}" bertentangan dengan nama master bahan baku "${masterConflict.nama_bahan}"`
    );
  }

  const existingAlias = await findAliasByNormalName(nama_alias_normal);
  if (existingAlias) {
    if (existingAlias.bahan_baku_id === bahanBakuId) {
      throw createHttpError(
        409,
        `Alias "${nama_alias}" sudah terdaftar pada bahan baku ini`
      );
    }
    throw createHttpError(
      409,
      `Alias "${nama_alias}" sudah digunakan oleh bahan baku "${existingAlias.nama_bahan}"`
    );
  }

  try {
    return await insertAliasBahanBaku({
      bahan_baku_id: bahanBakuId,
      nama_alias,
      nama_alias_normal,
    });
  } catch (error) {
    if (error.code === "23505") {
      throw createHttpError(409, `Alias "${nama_alias}" sudah terdaftar`);
    }
    throw error;
  }
}

export async function removeBahanBakuAlias(bahanBakuId, aliasId) {
  const existing = await findBahanBakuById(bahanBakuId);
  if (!existing) {
    throw createHttpError(404, "Bahan baku tidak ditemukan");
  }

  const alias = await findAliasByIdAndBahanId(aliasId, bahanBakuId);
  if (!alias) {
    throw createHttpError(404, "Alias bahan baku tidak ditemukan");
  }

  await deleteAliasBahanBaku(aliasId, bahanBakuId);
  return alias;
}
