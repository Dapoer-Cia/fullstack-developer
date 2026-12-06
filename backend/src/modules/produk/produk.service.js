import {
  checkProdukUsage,
  findAllProduk,
  findProdukById,
  findProdukByNormalizedName,
  hardDeleteProduk,
  insertProduk,
  updateProdukById,
} from "./produk.repository.js";

function createHttpError(statusCode, publicMessage) {
  const error = new Error(publicMessage);
  error.statusCode = statusCode;
  error.publicMessage = publicMessage;
  return error;
}

export async function listProduk(filters) {
  const { items, totalItems } = await findAllProduk(filters);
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

export async function getProdukDetail(id) {
  const produk = await findProdukById(id);
  if (!produk) {
    throw createHttpError(404, "Produk tidak ditemukan");
  }
  return produk;
}

export async function createProduk(payload) {
  const duplicate = await findProdukByNormalizedName(payload.nama_produk);
  if (duplicate) {
    throw createHttpError(
      409,
      `Produk dengan nama "${duplicate.nama_produk}" sudah terdaftar`
    );
  }

  try {
    return await insertProduk(payload);
  } catch (error) {
    if (error.code === "23505") {
      throw createHttpError(409, "Nama produk sudah terdaftar");
    }
    throw error;
  }
}

export async function updateProduk(id, payload) {
  const existing = await findProdukById(id);
  if (!existing) {
    throw createHttpError(404, "Produk tidak ditemukan");
  }

  if (payload.nama_produk !== undefined) {
    const duplicate = await findProdukByNormalizedName(
      payload.nama_produk,
      id
    );
    if (duplicate) {
      throw createHttpError(
        409,
        `Produk dengan nama "${duplicate.nama_produk}" sudah terdaftar`
      );
    }
  }

  try {
    return await updateProdukById(id, payload);
  } catch (error) {
    if (error.code === "23505") {
      throw createHttpError(409, "Nama produk sudah terdaftar");
    }
    throw error;
  }
}

export async function setProdukActiveStatus(id, aktif) {
  const existing = await findProdukById(id);
  if (!existing) {
    throw createHttpError(404, "Produk tidak ditemukan");
  }

  return updateProdukById(id, { aktif });
}

export async function removeOrDeactivateProduk(id, { permanent = false } = {}) {
  const existing = await findProdukById(id);
  if (!existing) {
    throw createHttpError(404, "Produk tidak ditemukan");
  }

  const isUsed = await checkProdukUsage(id);

  if (!permanent || isUsed) {
    const updated = await updateProdukById(id, { aktif: false });
    return {
      mode: "deactivated",
      used_in_relations: isUsed,
      produk: updated,
    };
  }

  try {
    await hardDeleteProduk(id);
    return {
      mode: "deleted",
      used_in_relations: false,
      produk: existing,
    };
  } catch (error) {
    if (error.code === "23503") {
      const updated = await updateProdukById(id, { aktif: false });
      return {
        mode: "deactivated",
        used_in_relations: true,
        produk: updated,
      };
    }
    throw error;
  }
}
