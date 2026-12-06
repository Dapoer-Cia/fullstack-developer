import {
  checkBahanExists,
  checkSatuanInUse,
  deleteSatuanById,
  findAllSatuan,
  findDuplicateSatuanName,
  findSatuanById,
  insertSatuan,
  updateSatuanById,
} from "./satuan.repository.js";

function createHttpError(statusCode, publicMessage) {
  const error = new Error(publicMessage);
  error.statusCode = statusCode;
  error.publicMessage = publicMessage;
  return error;
}

export async function listSatuan(filters) {
  const { items, totalItems } = await findAllSatuan(filters);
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

export async function getSatuanDetail(id) {
  const satuan = await findSatuanById(id);
  if (!satuan) {
    throw createHttpError(404, "Satuan bahan tidak ditemukan");
  }
  return satuan;
}

export async function createSatuan(payload) {
  const bahanExists = await checkBahanExists(payload.bahan_baku_id);
  if (!bahanExists) {
    throw createHttpError(404, "Bahan baku tidak ditemukan");
  }

  const duplicate = await findDuplicateSatuanName(
    payload.bahan_baku_id,
    payload.nama_satuan
  );
  if (duplicate) {
    throw createHttpError(
      409,
      `Satuan "${duplicate.nama_satuan}" sudah terdaftar pada bahan baku ini`
    );
  }

  try {
    return await insertSatuan(payload);
  } catch (error) {
    if (error.code === "23505") {
      throw createHttpError(
        409,
        "Satuan dengan nama tersebut sudah terdaftar pada bahan baku ini"
      );
    }
    throw error;
  }
}

export async function updateSatuan(id, payload) {
  const existing = await findSatuanById(id);
  if (!existing) {
    throw createHttpError(404, "Satuan bahan tidak ditemukan");
  }

  if (payload.nama_satuan !== undefined) {
    const duplicate = await findDuplicateSatuanName(
      existing.bahan_baku_id,
      payload.nama_satuan,
      id
    );
    if (duplicate) {
      throw createHttpError(
        409,
        `Satuan "${duplicate.nama_satuan}" sudah terdaftar pada bahan baku ini`
      );
    }
  }

  try {
    return await updateSatuanById(id, existing.bahan_baku_id, payload);
  } catch (error) {
    if (error.code === "23505") {
      throw createHttpError(
        409,
        "Satuan dengan nama tersebut sudah terdaftar pada bahan baku ini"
      );
    }
    throw error;
  }
}

export async function removeSatuan(id) {
  const existing = await findSatuanById(id);
  if (!existing) {
    throw createHttpError(404, "Satuan bahan tidak ditemukan");
  }

  const inUse = await checkSatuanInUse(id);
  if (inUse) {
    throw createHttpError(
      409,
      "Satuan tidak dapat dihapus karena masih digunakan pada resep atau transaksi pembelian"
    );
  }

  try {
    await deleteSatuanById(id);
    return existing;
  } catch (error) {
    if (error.code === "23503") {
      throw createHttpError(
        409,
        "Satuan tidak dapat dihapus karena masih digunakan pada data lain"
      );
    }
    throw error;
  }
}
