import pool from "../../config/database.js";
import env from "../../config/env.js";
import { getLedgerStatsForBahanIds } from "../persediaan/persediaan.repository.js";
import { calculateMaterialRequirements } from "../produksi/services/materialRequirementCalculator.js";
import {
  findProdukBasicById,
  findResepById,
} from "../resep/resep.repository.js";
import {
  findAllEstimasi,
  findEstimasiById,
  findLatestActiveResepForProduk,
  insertEstimasiRow,
  updateEstimasiRow,
  updateEstimasiStatusRow,
} from "./estimasiProduksi.repository.js";

const BASELINE_MODEL_NAME = "deterministic_recipe_baseline";
const BASELINE_MODEL_VERSION = "1.0";

function createHttpError(statusCode, publicMessage, details = undefined) {
  const error = new Error(publicMessage);
  error.statusCode = statusCode;
  error.publicMessage = publicMessage;
  if (details !== undefined) {
    error.details = details;
  }
  return error;
}

async function resolveAndCalculateEstimation(
  { produkId, resepId, jumlahTargetPouch },
  db = pool
) {
  const produk = await findProdukBasicById(produkId, db);
  if (!produk) {
    throw createHttpError(404, "Produk tidak ditemukan");
  }

  if (!produk.aktif) {
    throw createHttpError(
      409,
      `Produk "${produk.nama_produk}" sedang tidak aktif dan tidak dapat diestimasi`
    );
  }

  const targetResepId =
    resepId || (await findLatestActiveResepForProduk(produk.id, db));

  if (!targetResepId) {
    throw createHttpError(
      422,
      `Produk "${produk.nama_produk}" belum memiliki resep aktif`
    );
  }

  const resep = await findResepById(targetResepId, db);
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
      "Resep belum memiliki komposisi bahan baku sehingga kebutuhan bahan tidak dapat dihitung"
    );
  }

  const inactiveBahan = resep.komposisi.find((item) => !item.bahan_aktif);
  if (inactiveBahan) {
    throw createHttpError(
      409,
      `Bahan baku "${inactiveBahan.nama_bahan}" dalam resep sedang tidak aktif`
    );
  }

  const bahanIds = resep.komposisi.map((item) => item.bahan_baku_id);
  const ledgerStatsMap = await getLedgerStatsForBahanIds(bahanIds, db);

  const calculation = calculateMaterialRequirements({
    hasilProduksiResep: resep.hasil_produksi,
    jumlahTargetProduksi: jumlahTargetPouch,
    komposisiItems: resep.komposisi,
    ledgerStatsByBahanId: ledgerStatsMap,
    fixedCosts: {
      tenaga_kerja: env.PRODUCTION_FIXED_LABOR_COST,
      transportasi: env.PRODUCTION_FIXED_TRANSPORT_COST,
    },
  });

  const hasilPrediksi = {
    sumber_perhitungan: BASELINE_MODEL_NAME,
    versi_kalkulator: BASELINE_MODEL_VERSION,
    menggunakan_ai: false,
    dihitung_pada: new Date().toISOString(),
    produk: {
      id: produk.id,
      nama_produk: produk.nama_produk,
      satuan_produk: produk.satuan_produk,
    },
    resep: {
      id: resep.id,
      versi: resep.versi,
      hasil_produksi: resep.hasil_produksi,
    },
    jumlah_target_pouch: jumlahTargetPouch,
    rasio_skala: calculation.rasio_skala,
    kebutuhan_bahan: calculation.items,
    ringkasan: calculation.ringkasan,
  };

  return {
    produk,
    resep,
    hasilPrediksi,
  };
}

export async function listEstimasiProduksi(filters) {
  const { items, totalItems } = await findAllEstimasi(filters);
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

export async function getEstimasiProduksiDetail(id) {
  const estimasi = await findEstimasiById(id);
  if (!estimasi) {
    throw createHttpError(404, "Estimasi produksi tidak ditemukan");
  }
  return estimasi;
}

export async function createEstimasiProduksi(adminId, payload) {
  const { produk, resep, hasilPrediksi } = await resolveAndCalculateEstimation({
    produkId: payload.produk_id,
    resepId: payload.resep_id,
    jumlahTargetPouch: payload.jumlah_target_pouch,
  });

  return insertEstimasiRow({
    pengguna_admin_id: adminId,
    produk_id: produk.id,
    resep_id: resep.id,
    jumlah_target_pouch: payload.jumlah_target_pouch,
    model: BASELINE_MODEL_NAME,
    versi_model: BASELINE_MODEL_VERSION,
    status: payload.status,
    catatan: payload.catatan ?? null,
    hasil_prediksi: hasilPrediksi,
  });
}

export async function updateEstimasiProduksi(id, payload) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const existing = await findEstimasiById(id, { forUpdate: true }, client);
    if (!existing) {
      throw createHttpError(404, "Estimasi produksi tidak ditemukan");
    }

    if (existing.status === "digunakan") {
      throw createHttpError(
        409,
        "Estimasi produksi sudah digunakan oleh batch produksi dan tidak dapat diubah"
      );
    }

    if (existing.status === "dibatalkan") {
      throw createHttpError(
        409,
        "Estimasi produksi sudah dibatalkan dan tidak dapat diubah"
      );
    }

    const targetProdukId = payload.produk_id ?? existing.produk_id;
    let targetResepId = payload.resep_id ?? existing.resep_id;

    if (
      payload.produk_id &&
      payload.produk_id !== existing.produk_id &&
      payload.resep_id === undefined
    ) {
      targetResepId = undefined;
    }

    const targetPouch =
      payload.jumlah_target_pouch ?? existing.jumlah_target_pouch;
    const targetStatus = payload.status ?? existing.status;
    const targetCatatan =
      payload.catatan !== undefined ? payload.catatan : existing.catatan;

    const { produk, resep, hasilPrediksi } =
      await resolveAndCalculateEstimation(
        {
          produkId: targetProdukId,
          resepId: targetResepId,
          jumlahTargetPouch: targetPouch,
        },
        client
      );

    const updated = await updateEstimasiRow(
      id,
      {
        produk_id: produk.id,
        resep_id: resep.id,
        jumlah_target_pouch: targetPouch,
        status: targetStatus,
        catatan: targetCatatan,
        hasil_prediksi: hasilPrediksi,
      },
      client
    );

    await client.query("COMMIT");
    return updated;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function cancelEstimasiProduksi(id) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const existing = await findEstimasiById(id, { forUpdate: true }, client);
    if (!existing) {
      throw createHttpError(404, "Estimasi produksi tidak ditemukan");
    }

    if (existing.status === "digunakan") {
      throw createHttpError(
        409,
        "Estimasi produksi sedang digunakan pada batch produksi dan tidak dapat dibatalkan"
      );
    }

    if (existing.status === "dibatalkan") {
      await client.query("COMMIT");
      return existing;
    }

    const cancelled = await updateEstimasiStatusRow(id, "dibatalkan", client);
    await client.query("COMMIT");
    return cancelled;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
