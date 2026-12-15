import crypto from "node:crypto";
import pool from "../../config/database.js";
import {
  findEstimasiById,
  findLatestActiveResepForProduk,
  updateEstimasiStatusRow,
} from "../estimasi-produksi/estimasiProduksi.repository.js";
import {
  getLedgerStatsForBahanIds,
  insertLedgerMovement,
  lockBahanBakuRowsInOrder,
} from "../persediaan/persediaan.repository.js";
import { calculateMaterialRequirements } from "../produksi/services/materialRequirementCalculator.js";
import {
  findProdukBasicById,
  findResepById,
} from "../resep/resep.repository.js";
import {
  findActiveBatchByEstimasiId,
  findAllBatchProduksi,
  findBatchById,
  findBatchByKodeBatch,
  insertBatchRow,
  markBatchCancelledRow,
  markBatchCompletedRow,
  markBatchStartedRow,
  updateBatchFieldsRow,
} from "./batchProduksi.repository.js";

function createHttpError(statusCode, publicMessage, details = undefined) {
  const error = new Error(publicMessage);
  error.statusCode = statusCode;
  error.publicMessage = publicMessage;
  if (details !== undefined) {
    error.details = details;
  }
  return error;
}

function roundTo(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round((Number(value) + Number.EPSILON) * factor) / factor;
}

function formatCompactDate(dateStr) {
  if (dateStr) {
    return dateStr.replace(/-/g, "");
  }
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}${m}${d}`;
}

async function generateUniqueKodeBatch(tanggalProduksi, db) {
  const compactDate = formatCompactDate(tanggalProduksi);

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
    const candidate = `BATCH-${compactDate}-${suffix}`;
    const existing = await findBatchByKodeBatch(candidate, null, db);
    if (!existing) {
      return candidate;
    }
  }

  throw createHttpError(500, "Gagal menghasilkan kode_batch unik");
}

function mapDatabaseConflictError(error) {
  if (error?.code === "23505") {
    if (error.constraint === "uq_batch_produksi_kode_batch") {
      return createHttpError(409, "Kode batch sudah digunakan");
    }
    if (error.constraint === "uq_batch_produksi_estimasi_aktif") {
      return createHttpError(
        409,
        "Estimasi produksi sudah digunakan oleh batch produksi aktif lain"
      );
    }
    if (error.constraint === "uq_mutasi_persediaan_batch_bahan_unik") {
      return createHttpError(
        409,
        "Mutasi stok keluar untuk batch produksi ini sudah tercatat sebelumnya"
      );
    }
  }
  return error;
}

async function validateProdukAndResepForProduction(produkId, resepId, db) {
  const produk = await findProdukBasicById(produkId, db);
  if (!produk) {
    throw createHttpError(404, "Produk tidak ditemukan");
  }

  if (!produk.aktif) {
    throw createHttpError(
      409,
      `Produk "${produk.nama_produk}" sedang tidak aktif dan tidak dapat diproduksi`
    );
  }

  const resolvedResepId =
    resepId || (await findLatestActiveResepForProduk(produk.id, db));

  if (!resolvedResepId) {
    throw createHttpError(
      422,
      `Produk "${produk.nama_produk}" belum memiliki resep aktif`
    );
  }

  const resep = await findResepById(resolvedResepId, db);
  if (!resep) {
    throw createHttpError(404, "Resep tidak ditemukan");
  }

  if (resep.produk_id !== produk.id) {
    throw createHttpError(
      400,
      `Resep versi ${resep.versi} tidak sesuai dengan produk "${produk.nama_produk}"`
    );
  }

  if (!resep.aktif) {
    throw createHttpError(
      409,
      `Resep versi ${resep.versi} sedang tidak aktif`
    );
  }

  if (!Array.isArray(resep.komposisi) || resep.komposisi.length === 0) {
    throw createHttpError(
      422,
      "Resep belum memiliki komposisi bahan baku sehingga batch produksi tidak dapat dibuat"
    );
  }

  const inactiveBahan = resep.komposisi.find((item) => !item.bahan_aktif);
  if (inactiveBahan) {
    throw createHttpError(
      409,
      `Bahan baku "${inactiveBahan.nama_bahan}" dalam resep sedang tidak aktif`
    );
  }

  return { produk, resep };
}

export async function listBatchProduksi(filters) {
  const { items, totalItems } = await findAllBatchProduksi(filters);
  return {
    items,
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total_items: totalItems,
      total_pages: Math.max(1, Math.ceil(totalItems / filters.limit)),
    },
  };
}

export async function getBatchProduksiDetail(id) {
  const batch = await findBatchById(id, { includeMutasi: true });
  if (!batch) {
    throw createHttpError(404, "Batch produksi tidak ditemukan");
  }
  return batch;
}

export async function createBatchProduksi(adminId, payload) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    let estimasi = null;
    if (payload.estimasi_id) {
      estimasi = await findEstimasiById(
        payload.estimasi_id,
        { forUpdate: true },
        client
      );

      if (!estimasi) {
        throw createHttpError(404, "Estimasi produksi tidak ditemukan");
      }

      if (estimasi.status === "digunakan") {
        throw createHttpError(
          409,
          "Estimasi produksi sudah digunakan oleh batch produksi lain"
        );
      }

      if (estimasi.status === "dibatalkan") {
        throw createHttpError(
          409,
          "Estimasi produksi yang sudah dibatalkan tidak dapat digunakan untuk membuat batch produksi"
        );
      }

      const activeLinkedBatch = await findActiveBatchByEstimasiId(
        estimasi.id,
        null,
        client
      );
      if (activeLinkedBatch) {
        throw createHttpError(
          409,
          `Estimasi produksi sudah digunakan pada batch "${activeLinkedBatch.kode_batch}"`
        );
      }

      if (
        payload.produk_id &&
        estimasi.produk_id &&
        payload.produk_id !== estimasi.produk_id
      ) {
        throw createHttpError(
          400,
          "produk_id tidak sesuai dengan produk pada estimasi produksi"
        );
      }
    }

    const targetProdukId = payload.produk_id ?? estimasi?.produk_id;
    if (!targetProdukId) {
      throw createHttpError(
        400,
        "produk_id wajib disertakan apabila estimasi tidak memiliki referensi produk"
      );
    }

    const requestedResepId = payload.resep_id ?? estimasi?.resep_id;
    const { produk, resep } = await validateProdukAndResepForProduction(
      targetProdukId,
      requestedResepId,
      client
    );

    let kodeBatch = payload.kode_batch;
    if (kodeBatch) {
      const duplicateKode = await findBatchByKodeBatch(kodeBatch, null, client);
      if (duplicateKode) {
        throw createHttpError(
          409,
          `Kode batch "${kodeBatch}" sudah digunakan`
        );
      }
    } else {
      kodeBatch = await generateUniqueKodeBatch(
        payload.tanggal_produksi,
        client
      );
    }

    const initialJumlahProduksi =
      payload.jumlah_produksi !== undefined
        ? payload.jumlah_produksi
        : estimasi
          ? estimasi.jumlah_target_pouch
          : 0;

    const createdBatch = await insertBatchRow(
      {
        produk_id: produk.id,
        resep_id: resep.id,
        estimasi_id: estimasi ? estimasi.id : null,
        pengguna_admin_id: adminId,
        kode_batch: kodeBatch,
        tanggal_produksi: payload.tanggal_produksi,
        jumlah_produksi: initialJumlahProduksi,
        catatan: payload.catatan ?? null,
      },
      client
    );

    if (estimasi) {
      await updateEstimasiStatusRow(estimasi.id, "digunakan", client);
    }

    const finalBatch = await findBatchById(
      createdBatch.id,
      { includeMutasi: true },
      client
    );

    await client.query("COMMIT");
    return finalBatch;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw mapDatabaseConflictError(error);
  } finally {
    client.release();
  }
}

export async function updateBatchProduksi(id, payload) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const existing = await findBatchById(
      id,
      { forUpdate: true, includeMutasi: false },
      client
    );
    if (!existing) {
      throw createHttpError(404, "Batch produksi tidak ditemukan");
    }

    if (existing.status === "selesai" || existing.status === "dibatalkan") {
      throw createHttpError(
        409,
        `Batch produksi berstatus "${existing.status}" bersifat final dan tidak dapat diubah`
      );
    }

    if (payload.kode_batch !== undefined) {
      const duplicateKode = await findBatchByKodeBatch(
        payload.kode_batch,
        id,
        client
      );
      if (duplicateKode) {
        throw createHttpError(
          409,
          `Kode batch "${payload.kode_batch}" sudah digunakan`
        );
      }
    }

    if (
      payload.resep_id !== undefined &&
      payload.resep_id !== existing.resep_id
    ) {
      if (existing.status !== "direncanakan") {
        throw createHttpError(
          409,
          "Resep tidak dapat diganti setelah batch produksi berstatus berlangsung"
        );
      }

      await validateProdukAndResepForProduction(
        existing.produk_id,
        payload.resep_id,
        client
      );
    }

    const updated = await updateBatchFieldsRow(
      id,
      {
        kode_batch: payload.kode_batch,
        resep_id: payload.resep_id,
        tanggal_produksi: payload.tanggal_produksi,
        jumlah_produksi: payload.jumlah_produksi,
        catatan: payload.catatan,
      },
      client
    );

    await client.query("COMMIT");
    return updated;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw mapDatabaseConflictError(error);
  } finally {
    client.release();
  }
}

export async function startBatchProduksi(id) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const existing = await findBatchById(
      id,
      { forUpdate: true, includeMutasi: false },
      client
    );
    if (!existing) {
      throw createHttpError(404, "Batch produksi tidak ditemukan");
    }

    if (existing.status !== "direncanakan") {
      throw createHttpError(
        409,
        `Transisi status tidak valid: batch berstatus "${existing.status}" tidak dapat dimulai (hanya dari status "direncanakan")`
      );
    }

    const resep = await findResepById(existing.resep_id, client);
    if (!resep || !Array.isArray(resep.komposisi) || resep.komposisi.length === 0) {
      throw createHttpError(
        422,
        "Resep pada batch belum memiliki komposisi bahan baku sehingga produksi tidak dapat dimulai"
      );
    }

    const started = await markBatchStartedRow(id, client);
    await client.query("COMMIT");
    return started;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function completeBatchProduksi(id, payload) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const existing = await findBatchById(
      id,
      { forUpdate: true, includeMutasi: false },
      client
    );
    if (!existing) {
      throw createHttpError(404, "Batch produksi tidak ditemukan");
    }

    if (existing.status === "selesai") {
      throw createHttpError(
        409,
        "Batch produksi sudah diselesaikan sebelumnya; pemotongan stok tidak dapat dilakukan dua kali"
      );
    }

    if (existing.status !== "berlangsung") {
      throw createHttpError(
        409,
        `Transisi status tidak valid: batch berstatus "${existing.status}" tidak dapat diselesaikan langsung (harus melalui status "berlangsung")`
      );
    }

    const jumlahAktual =
      payload.jumlah_produksi !== undefined
        ? payload.jumlah_produksi
        : existing.jumlah_produksi;

    if (!Number.isInteger(jumlahAktual) || jumlahAktual <= 0) {
      throw createHttpError(
        400,
        "Jumlah produksi aktual pada batch selesai harus lebih besar dari 0"
      );
    }

    const produk = await findProdukBasicById(existing.produk_id, client);
    const resep = await findResepById(existing.resep_id, client);

    if (!resep || !Array.isArray(resep.komposisi) || resep.komposisi.length === 0) {
      throw createHttpError(
        422,
        "Resep batch tidak memiliki komposisi bahan baku"
      );
    }

    const bahanIds = resep.komposisi.map((item) => item.bahan_baku_id);

    // Lock raw material rows in deterministic UUID order to prevent race conditions and deadlocks
    await lockBahanBakuRowsInOrder(bahanIds, client);

    const ledgerStatsMap = await getLedgerStatsForBahanIds(bahanIds, client);

    // Always calculate actual consumption using actual produced quantity (jumlahAktual)
    const calculation = calculateMaterialRequirements({
      hasilProduksiResep: resep.hasil_produksi,
      jumlahTargetProduksi: jumlahAktual,
      komposisiItems: resep.komposisi,
      ledgerStatsByBahanId: ledgerStatsMap,
    });

    const invalidConversions = calculation.items.filter(
      (item) => item.status_stok === "konversi_tidak_valid"
    );

    if (invalidConversions.length > 0) {
      throw createHttpError(
        422,
        "Terdapat satuan resep dengan konversi yang belum tervalidasi sehingga pemotongan stok tidak dapat dilakukan",
        invalidConversions.map((item) => ({
          bahan_baku_id: item.bahan_baku_id,
          nama_bahan: item.nama_bahan,
          satuan_resep: item.nama_satuan_resep,
          satuan_dasar: item.satuan_dasar,
        }))
      );
    }

    const shortages = calculation.items.filter(
      (item) =>
        item.status_stok === "stok_tidak_cukup" || item.status_stok === "kurang"
    );

    if (shortages.length > 0) {
      throw createHttpError(
        409,
        "Stok bahan baku tidak mencukupi untuk menyelesaikan batch produksi",
        shortages.map((item) => ({
          bahan_baku_id: item.bahan_baku_id,
          nama_bahan: item.nama_bahan,
          satuan_dasar: item.satuan_dasar,
          dibutuhkan: item.kebutuhan_jumlah_dasar,
          tersedia: item.stok_tersedia,
          kekurangan: item.kekurangan_stok,
        }))
      );
    }

    for (const item of calculation.items) {
      if (item.kebutuhan_jumlah_dasar <= 0) {
        throw createHttpError(
          422,
          `Kebutuhan bahan baku "${item.nama_bahan}" terhitung terlalu kecil untuk dicatat pada mutasi persediaan`
        );
      }

      await insertLedgerMovement(
        {
          bahan_baku_id: item.bahan_baku_id,
          batch_produksi_id: existing.id,
          jenis_mutasi: "keluar_produksi",
          jumlah: item.kebutuhan_jumlah_dasar,
          biaya_satuan: item.biaya_satuan_dasar ?? 0,
          total_biaya: item.total_biaya_bahan ?? 0,
          keterangan: `Pemakaian bahan produksi batch ${existing.kode_batch} (${jumlahAktual} ${produk?.satuan_produk ?? "pouch"})`,
        },
        client
      );
    }

    const snapshotResep = {
      direkam_pada: new Date().toISOString(),
      produk: {
        id: existing.produk_id,
        nama_produk: produk?.nama_produk ?? existing.nama_produk,
        satuan_produk: produk?.satuan_produk ?? existing.satuan_produk,
      },
      resep: {
        id: resep.id,
        versi: resep.versi,
        hasil_produksi: resep.hasil_produksi,
        berlaku_mulai: resep.berlaku_mulai,
      },
      estimasi_acuan: existing.estimasi_id
        ? {
            estimasi_id: existing.estimasi_id,
            jumlah_target_pouch: existing.jumlah_target_estimasi,
          }
        : null,
      produksi_aktual: {
        jumlah_produksi: jumlahAktual,
        rasio_skala: calculation.rasio_skala,
      },
      komposisi_aktual: calculation.items.map((item) => ({
        bahan_baku_id: item.bahan_baku_id,
        nama_bahan: item.nama_bahan,
        satuan_id: item.satuan_id,
        nama_satuan_resep: item.nama_satuan_resep,
        simbol_satuan_resep: item.simbol_satuan_resep,
        faktor_konversi: item.faktor_konversi,
        satuan_dasar: item.satuan_dasar,
        jumlah_per_resep: item.jumlah_per_resep,
        jumlah_terpakai_resep: item.kebutuhan_jumlah_resep,
        jumlah_terpakai_dasar: item.kebutuhan_jumlah_dasar,
        stok_sebelum: item.stok_tersedia,
        stok_sesudah: roundTo(item.stok_tersedia - item.kebutuhan_jumlah_dasar, 4),
        biaya_satuan_dasar: item.biaya_satuan_dasar,
        total_biaya_bahan: item.total_biaya_bahan,
      })),
      ringkasan_biaya: {
        total_jenis_bahan: calculation.ringkasan.total_jenis_bahan,
        total_biaya_bahan_baku: calculation.ringkasan.total_biaya_bahan,
        hpp_bahan_per_pouch: calculation.ringkasan.biaya_bahan_per_pouch,
      },
    };

    const targetCatatan =
      payload.catatan !== undefined ? payload.catatan : existing.catatan;

    const completed = await markBatchCompletedRow(
      id,
      {
        jumlah_produksi: jumlahAktual,
        catatan: targetCatatan,
        snapshot_resep: snapshotResep,
      },
      client
    );

    await client.query("COMMIT");
    return completed;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw mapDatabaseConflictError(error);
  } finally {
    client.release();
  }
}

export async function cancelBatchProduksi(id, payload) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const existing = await findBatchById(
      id,
      { forUpdate: true, includeMutasi: false },
      client
    );
    if (!existing) {
      throw createHttpError(404, "Batch produksi tidak ditemukan");
    }

    if (existing.status === "selesai") {
      throw createHttpError(
        409,
        "Batch produksi yang sudah selesai tidak dapat dibatalkan"
      );
    }

    if (existing.status === "dibatalkan") {
      throw createHttpError(
        409,
        "Batch produksi sudah berstatus dibatalkan"
      );
    }

    const targetCatatan =
      payload.catatan !== undefined ? payload.catatan : existing.catatan;

    const cancelled = await markBatchCancelledRow(
      id,
      { catatan: targetCatatan },
      client
    );

    if (existing.estimasi_id) {
      const linkedEstimasi = await findEstimasiById(
        existing.estimasi_id,
        { forUpdate: true },
        client
      );
      if (linkedEstimasi && linkedEstimasi.status === "digunakan") {
        await updateEstimasiStatusRow(existing.estimasi_id, "selesai", client);
      }
    }

    const refreshed = await findBatchById(
      cancelled.id,
      { includeMutasi: true },
      client
    );

    await client.query("COMMIT");
    return refreshed;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
