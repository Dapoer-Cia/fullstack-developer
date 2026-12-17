import crypto from "node:crypto";
import pool from "../../config/database.js";
import { findProdukBasicById } from "../resep/resep.repository.js";
import {
  cancelPenjualanRow,
  completePendingPenjualanRow,
  findActiveSingletonAdminId,
  findAllPenjualan,
  findCompletedBatchIdsForProdukIds,
  findDefaultActiveProdukForPublicOrder,
  findPenjualanById,
  findPenjualanByKodeTransaksi,
  findStokProdukJadiSummary,
  getActiveSoldQtyByBatchIds,
  insertPenjualanRow,
  insertPublicOrderRow,
  lockBatchesByIdsInOrder,
  updatePenjualanRow,
} from "./penjualan.repository.js";

function createHttpError(statusCode, publicMessage, details = undefined) {
  const error = new Error(publicMessage);
  error.statusCode = statusCode;
  error.publicMessage = publicMessage;
  if (details !== undefined) {
    error.details = details;
  }
  return error;
}

function roundTo2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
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

async function generateUniqueKodeTransaksi(tanggalPenjualan, db) {
  const compactDate = formatCompactDate(tanggalPenjualan);

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
    const candidate = `TRX-${compactDate}-${suffix}`;
    const existing = await findPenjualanByKodeTransaksi(candidate, null, db);
    if (!existing) {
      return candidate;
    }
  }

  throw createHttpError(500, "Gagal menghasilkan kode_transaksi unik");
}

function mapPgSalesConflict(error) {
  if (error?.code === "23505") {
    if (error.constraint === "uq_catatan_penjualan_kode_transaksi") {
      return createHttpError(
        409,
        "Kode transaksi penjualan sudah digunakan sebelumnya"
      );
    }
  }
  return error;
}

function extractHppPerUnitFromSnapshot(snapshotResep) {
  const raw = snapshotResep?.ringkasan_biaya?.hpp_bahan_per_pouch;
  const num = Number(raw);
  return Number.isFinite(num) && num >= 0 ? roundTo2(num) : 0;
}

function sortBatchesFifo(batches) {
  return [...batches].sort((a, b) => {
    const dateA =
      a.tanggal_produksi instanceof Date
        ? a.tanggal_produksi.getTime()
        : Date.parse(String(a.tanggal_produksi));
    const dateB =
      b.tanggal_produksi instanceof Date
        ? b.tanggal_produksi.getTime()
        : Date.parse(String(b.tanggal_produksi));
    if (dateA !== dateB) return dateA - dateB;

    const doneA = a.diselesaikan_pada
      ? new Date(a.diselesaikan_pada).getTime()
      : 0;
    const doneB = b.diselesaikan_pada
      ? new Date(b.diselesaikan_pada).getTime()
      : 0;
    if (doneA !== doneB) return doneA - doneB;

    return String(a.id).localeCompare(String(b.id));
  });
}

export async function listPenjualan(filters) {
  const { items, totalItems, ringkasan } = await findAllPenjualan(filters);
  return {
    items,
    ringkasan,
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total_items: totalItems,
      total_pages: Math.max(1, Math.ceil(totalItems / filters.limit)),
    },
  };
}

export async function getPenjualanDetail(id) {
  const penjualan = await findPenjualanById(id);
  if (!penjualan) {
    throw createHttpError(404, "Transaksi penjualan tidak ditemukan");
  }
  return penjualan;
}

export async function listStokProdukJadi({ produk_id }) {
  if (produk_id) {
    const produk = await findProdukBasicById(produk_id);
    if (!produk) {
      throw createHttpError(404, "Produk tidak ditemukan");
    }
  }
  const items = await findStokProdukJadiSummary(produk_id ?? null);
  return { items };
}

export async function createPenjualan(
  adminId,
  payload,
  { beforeCommitHook = null } = {}
) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    if (payload.kode_transaksi) {
      const duplicateKode = await findPenjualanByKodeTransaksi(
        payload.kode_transaksi,
        null,
        client
      );
      if (duplicateKode) {
        throw createHttpError(
          409,
          `Kode transaksi "${payload.kode_transaksi}" sudah digunakan`
        );
      }
    }

    // 1. Collect all explicit batch IDs and product IDs to validate & lock deterministically
    const explicitBatchIds = payload.items
      .map((item) => item.batch_produksi_id)
      .filter(Boolean);
    const explicitProdukIds = payload.items
      .map((item) => item.produk_id)
      .filter(Boolean);

    // Validate explicit products exist and are active
    const produkCache = new Map();
    for (const produkId of [...new Set(explicitProdukIds)]) {
      const produk = await findProdukBasicById(produkId, client);
      if (!produk) {
        throw createHttpError(404, "Produk tidak ditemukan", [
          { field: "produk_id", message: `Produk dengan ID ${produkId} tidak ditemukan` },
        ]);
      }
      if (!produk.aktif) {
        throw createHttpError(
          409,
          `Produk "${produk.nama_produk}" sedang tidak aktif dan tidak dapat dijual`
        );
      }
      produkCache.set(produkId, produk);
    }

    // Find candidate completed batches for items that did not specify batch_produksi_id
    const produkIdsNeedingFifo = payload.items
      .filter((item) => !item.batch_produksi_id && item.produk_id)
      .map((item) => item.produk_id);

    const fifoCandidateBatchIds = await findCompletedBatchIdsForProdukIds(
      produkIdsNeedingFifo,
      client
    );

    const allBatchIdsToLock = [
      ...new Set([...explicitBatchIds, ...fifoCandidateBatchIds]),
    ];

    // Lock all involved batch_produksi rows in ascending UUID order to prevent race conditions/deadlocks
    const lockedBatches = await lockBatchesByIdsInOrder(allBatchIdsToLock, client);
    const batchMap = new Map(lockedBatches.map((b) => [b.id, b]));

    // Ensure any product derived only from batch_produksi_id is also loaded & verified
    for (const item of payload.items) {
      if (item.batch_produksi_id) {
        const batch = batchMap.get(item.batch_produksi_id);
        if (!batch) {
          throw createHttpError(404, "Batch produksi tidak ditemukan", [
            {
              field: "batch_produksi_id",
              message: `Batch produksi dengan ID ${item.batch_produksi_id} tidak ditemukan`,
            },
          ]);
        }

        if (batch.status !== "selesai") {
          throw createHttpError(
            409,
            `Batch produksi "${batch.kode_batch}" berstatus "${batch.status}". Penjualan hanya dapat diambil dari batch produksi berstatus "selesai".`
          );
        }

        if (item.produk_id && item.produk_id !== batch.produk_id) {
          throw createHttpError(
            400,
            `Batch produksi "${batch.kode_batch}" bukan milik produk yang dipilih`
          );
        }

        if (!produkCache.has(batch.produk_id)) {
          const produk = await findProdukBasicById(batch.produk_id, client);
          if (!produk) {
            throw createHttpError(404, "Produk pada batch tidak ditemukan");
          }
          if (!produk.aktif) {
            throw createHttpError(
              409,
              `Produk "${produk.nama_produk}" sedang tidak aktif dan tidak dapat dijual`
            );
          }
          produkCache.set(produk.id, produk);
        }
      }
    }

    // 2. Compute current remaining finished-goods stock per locked batch
    const soldMap = await getActiveSoldQtyByBatchIds(
      lockedBatches.map((b) => b.id),
      null,
      client
    );

    const remainingStockByBatch = new Map();
    for (const batch of lockedBatches) {
      const sold = soldMap.get(batch.id) ?? 0;
      const available =
        batch.status === "selesai"
          ? Math.max(0, Number(batch.jumlah_produksi) - sold)
          : 0;
      remainingStockByBatch.set(batch.id, available);
    }

    // 3. Plan allocations & compute subtotals/totals strictly on backend
    const allocations = [];
    for (let idx = 0; idx < payload.items.length; idx += 1) {
      const item = payload.items[idx];

      if (item.batch_produksi_id) {
        const batch = batchMap.get(item.batch_produksi_id);
        const produk = produkCache.get(batch.produk_id);
        const available = remainingStockByBatch.get(batch.id) ?? 0;

        if (available < item.jumlah_terjual) {
          throw createHttpError(
            409,
            `Stok produk jadi pada batch "${batch.kode_batch}" tidak mencukupi. Tersedia: ${available} ${produk.satuan_produk}, diminta: ${item.jumlah_terjual} ${produk.satuan_produk}.`,
            [
              {
                field: `items.${idx}.jumlah_terjual`,
                produk_id: produk.id,
                nama_produk: produk.nama_produk,
                batch_produksi_id: batch.id,
                kode_batch: batch.kode_batch,
                stok_tersedia: available,
                jumlah_diminta: item.jumlah_terjual,
                kekurangan: item.jumlah_terjual - available,
              },
            ]
          );
        }

        remainingStockByBatch.set(batch.id, available - item.jumlah_terjual);
        const hppPerUnit = extractHppPerUnitFromSnapshot(batch.snapshot_resep);
        allocations.push({
          produk_id: produk.id,
          batch_produksi_id: batch.id,
          jumlah_terjual: item.jumlah_terjual,
          harga_satuan: item.harga_satuan,
          total_penjualan: roundTo2(item.jumlah_terjual * item.harga_satuan),
          hpp_per_unit: hppPerUnit,
          total_hpp_bahan: roundTo2(item.jumlah_terjual * hppPerUnit),
          catatan: item.catatan ?? payload.catatan ?? null,
        });
      } else {
        const produk = produkCache.get(item.produk_id);
        const fifoBatches = sortBatchesFifo(
          lockedBatches.filter(
            (b) =>
              b.produk_id === produk.id &&
              b.status === "selesai" &&
              (remainingStockByBatch.get(b.id) ?? 0) > 0
          )
        );

        const totalAvailable = fifoBatches.reduce(
          (sum, b) => sum + (remainingStockByBatch.get(b.id) ?? 0),
          0
        );

        if (totalAvailable < item.jumlah_terjual) {
          throw createHttpError(
            409,
            `Stok produk jadi "${produk.nama_produk}" tidak mencukupi. Total tersedia: ${totalAvailable} ${produk.satuan_produk}, diminta: ${item.jumlah_terjual} ${produk.satuan_produk}.`,
            [
              {
                field: `items.${idx}.jumlah_terjual`,
                produk_id: produk.id,
                nama_produk: produk.nama_produk,
                stok_tersedia: totalAvailable,
                jumlah_diminta: item.jumlah_terjual,
                kekurangan: item.jumlah_terjual - totalAvailable,
              },
            ]
          );
        }

        let needed = item.jumlah_terjual;
        for (const batch of fifoBatches) {
          if (needed <= 0) break;
          const avail = remainingStockByBatch.get(batch.id) ?? 0;
          if (avail <= 0) continue;

          const takeQty = Math.min(avail, needed);
          remainingStockByBatch.set(batch.id, avail - takeQty);
          needed -= takeQty;

          const hppPerUnit = extractHppPerUnitFromSnapshot(batch.snapshot_resep);
          allocations.push({
            produk_id: produk.id,
            batch_produksi_id: batch.id,
            jumlah_terjual: takeQty,
            harga_satuan: item.harga_satuan,
            total_penjualan: roundTo2(takeQty * item.harga_satuan),
            hpp_per_unit: hppPerUnit,
            total_hpp_bahan: roundTo2(takeQty * hppPerUnit),
            catatan: item.catatan ?? payload.catatan ?? null,
          });
        }
      }
    }

    // 4. Insert all sales records atomically
    const grupTransaksiId = crypto.randomUUID();
    const baseKode =
      payload.kode_transaksi ||
      (await generateUniqueKodeTransaksi(payload.tanggal_penjualan, client));

    const createdRows = [];
    for (let i = 0; i < allocations.length; i += 1) {
      const alloc = allocations[i];
      const rowKode =
        allocations.length === 1 ? baseKode : `${baseKode}-${i + 1}`;

      if (allocations.length > 1) {
        const dupSubKode = await findPenjualanByKodeTransaksi(
          rowKode,
          null,
          client
        );
        if (dupSubKode) {
          throw createHttpError(
            409,
            `Kode transaksi "${rowKode}" sudah digunakan`
          );
        }
      }

      const inserted = await insertPenjualanRow(
        {
          grup_transaksi_id: grupTransaksiId,
          kode_transaksi: rowKode,
          produk_id: alloc.produk_id,
          batch_produksi_id: alloc.batch_produksi_id,
          pengguna_admin_id: adminId,
          tanggal_penjualan: payload.tanggal_penjualan,
          kanal_penjualan: payload.kanal_penjualan,
          nama_pelanggan: payload.nama_pelanggan,
          metode_pembayaran: payload.metode_pembayaran,
          jumlah_terjual: alloc.jumlah_terjual,
          harga_satuan: alloc.harga_satuan,
          total_penjualan: alloc.total_penjualan,
          hpp_per_unit: alloc.hpp_per_unit,
          total_hpp_bahan: alloc.total_hpp_bahan,
          catatan: alloc.catatan,
        },
        client
      );
      createdRows.push(inserted);
    }

    if (typeof beforeCommitHook === "function") {
      await beforeCommitHook(client, createdRows);
    }

    await client.query("COMMIT");

    const grandTotalPenjualan = roundTo2(
      createdRows.reduce((sum, r) => sum + r.total_penjualan, 0)
    );
    const grandTotalPouch = createdRows.reduce(
      (sum, r) => sum + r.jumlah_terjual,
      0
    );

    if (!payload.isMultiItem && createdRows.length === 1) {
      return {
        penjualan: createdRows[0],
      };
    }

    return {
      penjualan: createdRows[0],
      items: createdRows,
      ringkasan_transaksi: {
        grup_transaksi_id: grupTransaksiId,
        jumlah_baris: createdRows.length,
        total_pouch_terjual: grandTotalPouch,
        total_penjualan: grandTotalPenjualan,
      },
    };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw mapPgSalesConflict(error);
  } finally {
    client.release();
  }
}

export async function updatePenjualan(id, payload) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const existing = await findPenjualanById(id, { forUpdate: true }, client);
    if (!existing) {
      throw createHttpError(404, "Transaksi penjualan tidak ditemukan");
    }

    if (existing.status === "dibatalkan") {
      throw createHttpError(
        409,
        "Transaksi penjualan yang sudah dibatalkan tidak dapat diubah"
      );
    }

    if (existing.batch_produksi_id) {
      const lockedBatches = await lockBatchesByIdsInOrder(
        [existing.batch_produksi_id],
        client
      );
      const batch = lockedBatches[0];

      const targetJumlahCheck = payload.jumlah_terjual ?? existing.jumlah_terjual;
      if (targetJumlahCheck !== existing.jumlah_terjual) {
        const otherSoldMap = await getActiveSoldQtyByBatchIds(
          [batch.id],
          existing.id,
          client
        );
        const otherSold = otherSoldMap.get(batch.id) ?? 0;
        const maxAllowed = Math.max(0, Number(batch.jumlah_produksi) - otherSold);

        if (targetJumlahCheck > maxAllowed) {
          throw createHttpError(
            409,
            `Stok produk jadi pada batch "${batch.kode_batch}" tidak mencukupi untuk perubahan jumlah. Maksimal tersedia: ${maxAllowed} ${existing.satuan_produk}, diminta: ${targetJumlahCheck} ${existing.satuan_produk}.`,
            [
              {
                field: "jumlah_terjual",
                batch_produksi_id: batch.id,
                kode_batch: batch.kode_batch,
                stok_tersedia: maxAllowed,
                jumlah_diminta: targetJumlahCheck,
              },
            ]
          );
        }
      }
    }

    const targetJumlah = payload.jumlah_terjual ?? existing.jumlah_terjual;
    const targetHarga = payload.harga_satuan ?? existing.harga_satuan;

    const totalPenjualan = roundTo2(targetJumlah * targetHarga);
    const totalHppBahan = roundTo2(targetJumlah * existing.hpp_per_unit);

    const updated = await updatePenjualanRow(
      id,
      {
        tanggal_penjualan:
          payload.tanggal_penjualan ?? existing.tanggal_penjualan,
        kanal_penjualan: payload.kanal_penjualan ?? existing.kanal_penjualan,
        nama_pelanggan:
          payload.nama_pelanggan !== undefined
            ? payload.nama_pelanggan
            : existing.nama_pelanggan,
        metode_pembayaran:
          payload.metode_pembayaran !== undefined
            ? payload.metode_pembayaran
            : existing.metode_pembayaran,
        jumlah_terjual: targetJumlah,
        harga_satuan: targetHarga,
        total_penjualan: totalPenjualan,
        total_hpp_bahan: totalHppBahan,
        catatan: payload.catatan !== undefined ? payload.catatan : existing.catatan,
      },
      client
    );

    await client.query("COMMIT");
    return updated;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw mapPgSalesConflict(error);
  } finally {
    client.release();
  }
}

export async function cancelPenjualan(id, payload) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const existing = await findPenjualanById(id, { forUpdate: true }, client);
    if (!existing) {
      throw createHttpError(404, "Transaksi penjualan tidak ditemukan");
    }

    if (existing.status === "dibatalkan") {
      throw createHttpError(
        409,
        "Transaksi penjualan sudah berstatus dibatalkan; pembalikan stok tidak dapat dilakukan dua kali"
      );
    }

    // Lock source production batch if linked so stock restoration is serialized
    if (existing.batch_produksi_id) {
      await lockBatchesByIdsInOrder([existing.batch_produksi_id], client);
    }

    const cancelled = await cancelPenjualanRow(
      id,
      { alasan_pembatalan: payload.alasan_pembatalan ?? null },
      client
    );

    await client.query("COMMIT");
    return cancelled;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function createPublicOrder({
  nama_pembeli,
  lokasi_pembeli,
  jumlah_beli,
}) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const [produk, adminId] = await Promise.all([
      findDefaultActiveProdukForPublicOrder(client),
      findActiveSingletonAdminId(client),
    ]);

    if (!produk) {
      throw createHttpError(
        503,
        "Produk aktif belum tersedia untuk menerima pesanan"
      );
    }

    if (!adminId) {
      throw createHttpError(
        503,
        "Konfigurasi admin belum tersedia untuk menerima pesanan"
      );
    }

    const compactDate = formatCompactDate(null);
    let kodeTransaksi = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
      const candidate = `ORD-${compactDate}-${suffix}`;
      const existing = await findPenjualanByKodeTransaksi(
        candidate,
        null,
        client
      );
      if (!existing) {
        kodeTransaksi = candidate;
        break;
      }
    }

    if (!kodeTransaksi) {
      throw createHttpError(500, "Gagal menghasilkan kode pesanan unik");
    }

    const inserted = await insertPublicOrderRow(
      {
        kode_transaksi: kodeTransaksi,
        produk_id: produk.id,
        pengguna_admin_id: adminId,
        nama_pembeli,
        lokasi_pembeli,
        jumlah_beli,
      },
      client
    );

    await client.query("COMMIT");

    return {
      id: inserted.id,
      nama_pembeli: inserted.nama_pelanggan,
      lokasi_pembeli: inserted.lokasi_pembeli,
      jumlah_beli: Number(inserted.jumlah_terjual),
    };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw mapPgSalesConflict(error);
  } finally {
    client.release();
  }
}

export async function completePenjualanOrder(
  id,
  { batch_produksi_id = null, harga_satuan }
) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const existing = await findPenjualanById(id, { forUpdate: true }, client);
    if (!existing) {
      throw createHttpError(404, "Transaksi penjualan tidak ditemukan");
    }

    if (existing.status === "dibatalkan") {
      throw createHttpError(
        409,
        "Transaksi penjualan yang sudah dibatalkan tidak dapat diselesaikan"
      );
    }

    if (existing.status === "selesai") {
      throw createHttpError(
        409,
        "Pesanan sudah berstatus selesai dan tidak dapat diproses dua kali"
      );
    }

    if (existing.status !== "menunggu_konfirmasi") {
      throw createHttpError(
        409,
        `Status pesanan "${existing.status}" tidak dapat diubah menjadi selesai`
      );
    }

    const produk = await findProdukBasicById(existing.produk_id, client);
    if (!produk || !produk.aktif) {
      throw createHttpError(
        409,
        `Produk "${existing.nama_produk}" sedang tidak aktif`
      );
    }

    let resolvedBatchId = null;
    let hppPerUnit = 0;

    if (batch_produksi_id) {
      const lockedBatches = await lockBatchesByIdsInOrder(
        [batch_produksi_id],
        client
      );
      if (lockedBatches.length === 0) {
        throw createHttpError(404, "Batch produksi tidak ditemukan", [
          { field: "batch_produksi_id", message: "Batch produksi tidak ditemukan" },
        ]);
      }

      const batch = lockedBatches[0];
      if (batch.status !== "selesai") {
        throw createHttpError(
          409,
          `Batch "${batch.kode_batch}" belum berstatus selesai (status saat ini: ${batch.status})`,
          [
            {
              field: "batch_produksi_id",
              message: "Batch produksi harus berstatus selesai",
            },
          ]
        );
      }

      if (batch.produk_id !== existing.produk_id) {
        throw createHttpError(
          409,
          `Batch "${batch.kode_batch}" bukan untuk produk pesanan ini`,
          [
            {
              field: "batch_produksi_id",
              message: "Produk pada batch tidak sesuai dengan pesanan",
            },
          ]
        );
      }

      const soldMap = await getActiveSoldQtyByBatchIds(
        [batch.id],
        existing.id,
        client
      );
      const alreadySold = soldMap.get(batch.id) ?? 0;
      const available = Math.max(0, Number(batch.jumlah_produksi) - alreadySold);

      if (available < existing.jumlah_terjual) {
        throw createHttpError(
          409,
          `Stok produk jadi pada batch "${batch.kode_batch}" tidak mencukupi. Tersedia: ${available} ${existing.satuan_produk}, diminta: ${existing.jumlah_terjual} ${existing.satuan_produk}.`,
          [
            {
              field: "batch_produksi_id",
              batch_produksi_id: batch.id,
              kode_batch: batch.kode_batch,
              stok_tersedia: available,
              jumlah_diminta: existing.jumlah_terjual,
              kekurangan: existing.jumlah_terjual - available,
            },
          ]
        );
      }

      resolvedBatchId = batch.id;
      hppPerUnit = extractHppPerUnitFromSnapshot(batch.snapshot_resep);
    } else if (existing.kanal_penjualan !== "public_web") {
      throw createHttpError(
        400,
        "batch_produksi_id wajib diisi untuk menyelesaikan transaksi non-publik",
        [
          {
            field: "batch_produksi_id",
            message: "batch_produksi_id wajib diisi",
          },
        ]
      );
    }

    const totalPenjualan = roundTo2(existing.jumlah_terjual * harga_satuan);
    const totalHppBahan = roundTo2(existing.jumlah_terjual * hppPerUnit);

    const updated = await completePendingPenjualanRow(
      id,
      {
        batch_produksi_id: resolvedBatchId,
        harga_satuan,
        total_penjualan: totalPenjualan,
        hpp_per_unit: hppPerUnit,
        total_hpp_bahan: totalHppBahan,
      },
      client
    );

    await client.query("COMMIT");
    return {
      penjualan: updated,
    };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw mapPgSalesConflict(error);
  } finally {
    client.release();
  }
}
