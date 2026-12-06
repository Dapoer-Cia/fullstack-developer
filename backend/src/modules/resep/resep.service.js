import pool from "../../config/database.js";
import {
  clearAllDetailResep,
  deleteDetailResepRow,
  findAllResep,
  findBahanBakuBasicById,
  findDefaultSatuanForBahan,
  findDuplicateBahanInResep,
  findDuplicateResepVersi,
  findKomposisiByResepId,
  findKomposisiDetailById,
  findProdukBasicById,
  findResepById,
  findSatuanBasicById,
  findSatuanByBahanAndName,
  hardDeleteResepWithKomposisi,
  insertDetailResepRow,
  insertResepRow,
  isResepUsedInBatchProduksi,
  updateDetailResepRow,
  updateResepRow,
} from "./resep.repository.js";

function createHttpError(statusCode, publicMessage, details = undefined) {
  const error = new Error(publicMessage);
  error.statusCode = statusCode;
  error.publicMessage = publicMessage;
  if (details !== undefined) {
    error.details = details;
  }
  return error;
}

async function resolveAndValidateKomposisiItem(item, db) {
  const bahan = await findBahanBakuBasicById(item.bahan_baku_id, db);
  if (!bahan) {
    throw createHttpError(404, "Bahan baku tidak ditemukan");
  }

  if (!bahan.aktif) {
    throw createHttpError(
      409,
      `Bahan baku "${bahan.nama_bahan}" sedang tidak aktif dan tidak dapat digunakan dalam resep`
    );
  }

  let satuanRow = null;

  if (item.satuan_id) {
    satuanRow = await findSatuanBasicById(item.satuan_id, db);
    if (!satuanRow) {
      throw createHttpError(404, "Satuan bahan tidak ditemukan");
    }

    if (satuanRow.bahan_baku_id !== bahan.id) {
      throw createHttpError(
        400,
        `Satuan "${satuanRow.nama_satuan}" tidak konsisten dengan bahan baku "${bahan.nama_bahan}"`
      );
    }
  } else if (item.satuan) {
    satuanRow = await findSatuanByBahanAndName(bahan.id, item.satuan, db);
    if (!satuanRow) {
      throw createHttpError(
        400,
        `Satuan "${item.satuan}" belum terdaftar pada bahan baku "${bahan.nama_bahan}". Gunakan satuan dasar (${bahan.satuan_dasar}) atau tambahkan konversi satuan pada Master Satuan.`
      );
    }
  } else {
    satuanRow = await findDefaultSatuanForBahan(
      bahan.id,
      bahan.satuan_dasar,
      db
    );
    if (!satuanRow) {
      throw createHttpError(
        400,
        `Bahan baku "${bahan.nama_bahan}" belum memiliki entri satuan dasar terdaftar`
      );
    }
  }

  return {
    bahan_baku_id: bahan.id,
    satuan_id: satuanRow.id,
    jumlah: item.jumlah,
  };
}

function ensureNoDuplicateBahanInArray(items) {
  const seen = new Set();
  for (const item of items) {
    if (seen.has(item.bahan_baku_id)) {
      throw createHttpError(
        409,
        "Bahan baku yang sama tidak boleh tercatat lebih dari satu kali dalam satu resep"
      );
    }
    seen.add(item.bahan_baku_id);
  }
}

async function assertResepMutable(resepId, db) {
  const existing = await findResepById(resepId, db);
  if (!existing) {
    throw createHttpError(404, "Resep tidak ditemukan");
  }

  const usedInProduction = await isResepUsedInBatchProduksi(resepId, db);
  if (usedInProduction) {
    throw createHttpError(
      409,
      "Resep sudah digunakan pada batch produksi historis sehingga komposisinya tidak dapat diubah. Silakan buat versi resep baru."
    );
  }

  return existing;
}

export async function listResep(filters) {
  const { items, totalItems } = await findAllResep(filters);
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

export async function getResepDetail(id) {
  const resep = await findResepById(id);
  if (!resep) {
    throw createHttpError(404, "Resep tidak ditemukan");
  }
  return resep;
}

export async function createResep(adminId, payload) {
  if (Array.isArray(payload.komposisi) && payload.komposisi.length > 0) {
    ensureNoDuplicateBahanInArray(payload.komposisi);
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const produk = await findProdukBasicById(payload.produk_id, client);
    if (!produk) {
      throw createHttpError(404, "Produk tidak ditemukan");
    }

    if (!produk.aktif && payload.aktif !== false) {
      throw createHttpError(
        409,
        `Produk "${produk.nama_produk}" sedang tidak aktif sehingga tidak dapat dibuatkan resep aktif`
      );
    }

    const duplicateVersi = await findDuplicateResepVersi(
      payload.produk_id,
      payload.versi,
      null,
      client
    );
    if (duplicateVersi) {
      throw createHttpError(
        409,
        `Resep untuk produk "${produk.nama_produk}" dengan versi ${payload.versi} sudah terdaftar`
      );
    }

    const resepId = await insertResepRow(
      {
        produk_id: payload.produk_id,
        pengguna_admin_id: adminId,
        versi: payload.versi,
        hasil_produksi: payload.hasil_produksi,
        berlaku_mulai: payload.berlaku_mulai,
        catatan: payload.catatan,
        aktif: payload.aktif,
      },
      client
    );

    if (Array.isArray(payload.komposisi) && payload.komposisi.length > 0) {
      for (const item of payload.komposisi) {
        const resolved = await resolveAndValidateKomposisiItem(item, client);
        await insertDetailResepRow(
          {
            resep_id: resepId,
            ...resolved,
          },
          client
        );
      }
    }

    const fullResep = await findResepById(resepId, client);
    await client.query("COMMIT");

    return fullResep;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    if (error.code === "23505") {
      throw createHttpError(
        409,
        "Duplikasi versi resep atau bahan komposisi terdeteksi"
      );
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function updateResep(id, payload) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const existing = await findResepById(id, client);
    if (!existing) {
      throw createHttpError(404, "Resep tidak ditemukan");
    }

    const structuralChange =
      (payload.produk_id !== undefined &&
        payload.produk_id !== existing.produk_id) ||
      (payload.versi !== undefined && payload.versi !== existing.versi) ||
      (payload.hasil_produksi !== undefined &&
        Number(payload.hasil_produksi) !== existing.hasil_produksi);

    if (structuralChange && existing.digunakan_pada_produksi) {
      throw createHttpError(
        409,
        "Resep sudah tercatat pada batch produksi historis. Perubahan struktural memerlukan pembuatan versi resep baru."
      );
    }

    const targetProdukId = payload.produk_id ?? existing.produk_id;
    const targetVersi = payload.versi ?? existing.versi;
    const targetAktif = payload.aktif ?? existing.aktif;

    const produk = await findProdukBasicById(targetProdukId, client);
    if (!produk) {
      throw createHttpError(404, "Produk tidak ditemukan");
    }

    if (targetAktif && !produk.aktif) {
      throw createHttpError(
        409,
        `Produk "${produk.nama_produk}" sedang tidak aktif sehingga resep tidak dapat diaktifkan`
      );
    }

    if (payload.produk_id !== undefined || payload.versi !== undefined) {
      const duplicate = await findDuplicateResepVersi(
        targetProdukId,
        targetVersi,
        id,
        client
      );
      if (duplicate) {
        throw createHttpError(
          409,
          `Resep untuk produk "${produk.nama_produk}" dengan versi ${targetVersi} sudah terdaftar`
        );
      }
    }

    const updated = await updateResepRow(id, payload, client);
    await client.query("COMMIT");

    return updated;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    if (error.code === "23505") {
      throw createHttpError(
        409,
        "Versi resep tersebut sudah terdaftar pada produk ini"
      );
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function setResepActiveStatus(id, aktif) {
  return updateResep(id, { aktif });
}

export async function removeOrDeactivateResep(id, { permanent = false } = {}) {
  const existing = await findResepById(id);
  if (!existing) {
    throw createHttpError(404, "Resep tidak ditemukan");
  }

  const usedInProduction = await isResepUsedInBatchProduksi(id);

  if (!permanent || usedInProduction) {
    const updated = await updateResepRow(id, { aktif: false });
    return {
      mode: "deactivated",
      used_in_production: usedInProduction,
      resep: updated,
    };
  }

  await hardDeleteResepWithKomposisi(id);
  return {
    mode: "deleted",
    used_in_production: false,
    resep: existing,
  };
}

export async function listKomposisiResep(resepId) {
  const existing = await findResepById(resepId);
  if (!existing) {
    throw createHttpError(404, "Resep tidak ditemukan");
  }

  return {
    resep_id: existing.id,
    produk_id: existing.produk_id,
    nama_produk: existing.nama_produk,
    versi: existing.versi,
    hasil_produksi: existing.hasil_produksi,
    total_estimasi_biaya_referensi: existing.total_estimasi_biaya_referensi,
    items: existing.komposisi,
  };
}

export async function addKomposisiItems(
  resepId,
  items,
  { beforeCommitHook = null } = {}
) {
  ensureNoDuplicateBahanInArray(items);

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await assertResepMutable(resepId, client);

    const addedItems = [];

    for (const item of items) {
      const duplicateInDb = await findDuplicateBahanInResep(
        resepId,
        item.bahan_baku_id,
        null,
        client
      );
      if (duplicateInDb) {
        throw createHttpError(
          409,
          "Bahan baku sudah terdaftar dalam komposisi resep ini"
        );
      }

      const resolved = await resolveAndValidateKomposisiItem(item, client);
      const inserted = await insertDetailResepRow(
        {
          resep_id: resepId,
          ...resolved,
        },
        client
      );
      addedItems.push(inserted);
    }

    await client.query(
      "UPDATE resep SET diperbarui_pada = CURRENT_TIMESTAMP WHERE id = $1;",
      [resepId]
    );

    if (typeof beforeCommitHook === "function") {
      await beforeCommitHook(client);
    }

    const updatedResep = await findResepById(resepId, client);
    await client.query("COMMIT");

    return {
      added: addedItems,
      resep: updatedResep,
    };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    if (error.code === "23505") {
      throw createHttpError(
        409,
        "Bahan baku sudah terdaftar dalam komposisi resep ini"
      );
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function replaceAllKomposisi(
  resepId,
  items,
  { beforeCommitHook = null } = {}
) {
  ensureNoDuplicateBahanInArray(items);

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await assertResepMutable(resepId, client);
    await clearAllDetailResep(resepId, client);

    for (const item of items) {
      const resolved = await resolveAndValidateKomposisiItem(item, client);
      await insertDetailResepRow(
        {
          resep_id: resepId,
          ...resolved,
        },
        client
      );
    }

    await client.query(
      "UPDATE resep SET diperbarui_pada = CURRENT_TIMESTAMP WHERE id = $1;",
      [resepId]
    );

    if (typeof beforeCommitHook === "function") {
      await beforeCommitHook(client);
    }

    const updatedResep = await findResepById(resepId, client);
    await client.query("COMMIT");

    return updatedResep;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    if (error.code === "23505") {
      throw createHttpError(
        409,
        "Bahan baku yang sama tidak boleh tercatat dua kali dalam satu resep"
      );
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function updateKomposisiItem(resepId, detailId, payload) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await assertResepMutable(resepId, client);

    const existingDetail = await findKomposisiDetailById(
      resepId,
      detailId,
      client
    );
    if (!existingDetail) {
      throw createHttpError(404, "Detail komposisi resep tidak ditemukan");
    }

    const isChangingBahan =
      payload.bahan_baku_id !== undefined &&
      payload.bahan_baku_id !== existingDetail.bahan_baku_id;

    const targetBahanId = payload.bahan_baku_id ?? existingDetail.bahan_baku_id;

    if (isChangingBahan) {
      const duplicate = await findDuplicateBahanInResep(
        resepId,
        targetBahanId,
        detailId,
        client
      );
      if (duplicate) {
        throw createHttpError(
          409,
          "Bahan baku pengganti sudah terdaftar dalam komposisi resep ini"
        );
      }
    }

    const resolved = await resolveAndValidateKomposisiItem(
      {
        bahan_baku_id: targetBahanId,
        satuan_id:
          payload.satuan_id !== undefined
            ? payload.satuan_id
            : !isChangingBahan && payload.satuan === undefined
            ? existingDetail.satuan_id
            : undefined,
        satuan: payload.satuan,
        jumlah:
          payload.jumlah !== undefined
            ? payload.jumlah
            : existingDetail.jumlah.toFixed(4),
      },
      client
    );

    const updatedDetail = await updateDetailResepRow(
      resepId,
      detailId,
      resolved,
      client
    );

    await client.query(
      "UPDATE resep SET diperbarui_pada = CURRENT_TIMESTAMP WHERE id = $1;",
      [resepId]
    );

    await client.query("COMMIT");
    return updatedDetail;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    if (error.code === "23505") {
      throw createHttpError(
        409,
        "Bahan baku tersebut sudah terdaftar dalam komposisi resep ini"
      );
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function removeKomposisiItem(resepId, detailId) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await assertResepMutable(resepId, client);

    const existingDetail = await findKomposisiDetailById(
      resepId,
      detailId,
      client
    );
    if (!existingDetail) {
      throw createHttpError(404, "Detail komposisi resep tidak ditemukan");
    }

    await deleteDetailResepRow(resepId, detailId, client);
    await client.query(
      "UPDATE resep SET diperbarui_pada = CURRENT_TIMESTAMP WHERE id = $1;",
      [resepId]
    );

    await client.query("COMMIT");
    return existingDetail;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
