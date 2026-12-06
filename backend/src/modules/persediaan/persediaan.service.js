import pool from "../../config/database.js";
import {
  findAllInventoryBalances,
  findAllStockMovements,
  findInventoryDetailByBahanId,
  findStockMovementById,
  getLedgerStatsForBahanIds,
  insertLedgerMovement,
  lockBahanBakuRowsInOrder,
} from "./persediaan.repository.js";

function createHttpError(statusCode, publicMessage, details = undefined) {
  const error = new Error(publicMessage);
  error.statusCode = statusCode;
  error.publicMessage = publicMessage;
  if (details !== undefined) {
    error.details = details;
  }
  return error;
}

export async function listPersediaan(filters) {
  const { items, totalItems } = await findAllInventoryBalances(filters);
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

export async function getPersediaanBahanDetail(bahanId, pagination) {
  const detail = await findInventoryDetailByBahanId(bahanId, pagination);
  if (!detail) {
    throw createHttpError(404, "Bahan baku tidak ditemukan pada persediaan");
  }
  return detail;
}

export async function listMutasiPersediaan(filters) {
  const { items, totalItems } = await findAllStockMovements(filters);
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

export async function getMutasiDetail(id) {
  const mutasi = await findStockMovementById(id);
  if (!mutasi) {
    throw createHttpError(404, "Data mutasi persediaan tidak ditemukan");
  }
  return mutasi;
}

export async function createStockAdjustment(payload) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const lockedRows = await lockBahanBakuRowsInOrder(
      [payload.bahan_baku_id],
      client
    );
    const bahan = lockedRows[0];

    if (!bahan) {
      throw createHttpError(404, "Bahan baku tidak ditemukan");
    }

    const statsMap = await getLedgerStatsForBahanIds([bahan.id], client);
    const currentStats = statsMap.get(bahan.id) || {
      saldo_stok: 0,
      rata_biaya_masuk: 0,
    };

    const isOutbound =
      payload.jenis_mutasi === "penyesuaian_keluar" ||
      payload.jenis_mutasi === "rusak_kadaluarsa";

    if (isOutbound && currentStats.saldo_stok < payload.jumlah) {
      throw createHttpError(
        409,
        `Stok "${bahan.nama_bahan}" tidak mencukupi untuk pengurangan. Saldo tersedia: ${currentStats.saldo_stok} ${bahan.satuan_dasar}, diminta: ${payload.jumlah} ${bahan.satuan_dasar}.`,
        [
          {
            bahan_baku_id: bahan.id,
            nama_bahan: bahan.nama_bahan,
            satuan_dasar: bahan.satuan_dasar,
            stok_tersedia: currentStats.saldo_stok,
            jumlah_diminta: payload.jumlah,
          },
        ]
      );
    }

    const biayaSatuan =
      payload.biaya_satuan !== undefined
        ? payload.biaya_satuan
        : currentStats.rata_biaya_masuk > 0
        ? currentStats.rata_biaya_masuk
        : Number(bahan.harga_referensi);

    const totalBiaya = Number((payload.jumlah * biayaSatuan).toFixed(2));

    const mutasi = await insertLedgerMovement(
      {
        bahan_baku_id: bahan.id,
        jenis_mutasi: payload.jenis_mutasi,
        jumlah: payload.jumlah,
        biaya_satuan: biayaSatuan,
        total_biaya: totalBiaya,
        keterangan: payload.keterangan,
      },
      client
    );

    const updatedStatsMap = await getLedgerStatsForBahanIds([bahan.id], client);
    const updatedSaldo = updatedStatsMap.get(bahan.id)?.saldo_stok ?? 0;

    await client.query("COMMIT");

    return {
      mutasi,
      saldo_stok_terbaru: updatedSaldo,
    };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
