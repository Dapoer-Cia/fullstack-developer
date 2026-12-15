import {
  checkBahanExists,
  checkSatuanInUse,
  deleteSatuanById,
  findAllSatuan,
  findBahanSatuanDasar,
  findDuplicateSatuanName,
  findSatuanById,
  insertSatuan,
  updateSatuanById,
} from "./satuan.repository.js";

const UNIT_SYNONYM_GROUPS = [
  new Set(["gram", "gr", "g"]),
  new Set(["kilogram", "kg", "kilo"]),
  new Set(["liter", "l", "ltr"]),
  new Set(["mililiter", "ml", "cc"]),
  new Set(["butir", "btr"]),
  new Set(["pcs", "buah", "biji", "unit"]),
];

function areUnitsEquivalent(unitA, unitB) {
  const a = String(unitA ?? "").trim().toLowerCase();
  const b = String(unitB ?? "").trim().toLowerCase();
  if (!a || !b) return false;
  if (a === b) return true;
  return UNIT_SYNONYM_GROUPS.some((group) => group.has(a) && group.has(b));
}

function resolveKonversiTervalidasi({
  satuanDasar,
  namaSatuan,
  simbol,
  faktorKonversi,
  explicitFlag,
}) {
  if (typeof explicitFlag === "boolean") {
    return explicitFlag;
  }
  const factorNum = Number(faktorKonversi);
  if (
    factorNum === 1 &&
    !areUnitsEquivalent(satuanDasar, namaSatuan) &&
    !areUnitsEquivalent(satuanDasar, simbol)
  ) {
    return false;
  }
  return true;
}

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
  const bahan = await findBahanSatuanDasar(payload.bahan_baku_id);
  if (!bahan) {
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

  const konversiTervalidasi = resolveKonversiTervalidasi({
    satuanDasar: bahan.satuan_dasar,
    namaSatuan: payload.nama_satuan,
    simbol: payload.simbol,
    faktorKonversi: payload.faktor_konversi,
    explicitFlag: payload.konversi_tervalidasi,
  });

  try {
    return await insertSatuan({
      ...payload,
      konversi_tervalidasi: konversiTervalidasi,
    });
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

  const effectiveFactor = Number(
    payload.faktor_konversi !== undefined
      ? payload.faktor_konversi
      : existing.faktor_konversi
  );

  if (payload.konversi_tervalidasi === true) {
    if (!Number.isFinite(effectiveFactor) || effectiveFactor <= 0) {
      throw createHttpError(
        400,
        "Faktor konversi harus berupa angka finite lebih besar dari 0 sebelum konversi dapat diverifikasi"
      );
    }

    if (
      !existing.konversi_tervalidasi &&
      payload.faktor_konversi === undefined
    ) {
      throw createHttpError(
        400,
        "Faktor konversi wajib diisi dan diverifikasi untuk mengaktifkan status konversi_tervalidasi"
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
