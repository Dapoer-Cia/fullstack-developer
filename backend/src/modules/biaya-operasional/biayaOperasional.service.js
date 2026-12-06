import pool from "../../config/database.js";
import {
  cancelBiayaRow,
  findAllBiayaOperasional,
  findBatchBasicById,
  findBiayaById,
  insertBiayaRow,
  updateBiayaRow,
} from "./biayaOperasional.repository.js";
import {
  KATEGORI_BIAYA_LABELS,
  KATEGORI_BIAYA_OPERASIONAL,
} from "./biayaOperasional.validation.js";

function createHttpError(statusCode, publicMessage, details = undefined) {
  const error = new Error(publicMessage);
  error.statusCode = statusCode;
  error.publicMessage = publicMessage;
  if (details !== undefined) {
    error.details = details;
  }
  return error;
}

export function getDaftarKategoriBiaya() {
  return KATEGORI_BIAYA_OPERASIONAL.map((kode) => ({
    kode,
    label: KATEGORI_BIAYA_LABELS[kode] || kode,
  }));
}

export async function listBiayaOperasional(filters) {
  const { items, totalItems, ringkasan } =
    await findAllBiayaOperasional(filters);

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

export async function getBiayaOperasionalDetail(id) {
  const biaya = await findBiayaById(id);
  if (!biaya) {
    throw createHttpError(404, "Data biaya operasional tidak ditemukan");
  }
  return biaya;
}

export async function createBiayaOperasional(adminId, payload) {
  if (payload.batch_produksi_id) {
    const batch = await findBatchBasicById(payload.batch_produksi_id);
    if (!batch) {
      throw createHttpError(404, "Batch produksi tidak ditemukan");
    }
    if (batch.status === "dibatalkan") {
      throw createHttpError(
        409,
        `Batch produksi "${batch.kode_batch}" berstatus dibatalkan dan tidak dapat dikaitkan dengan biaya operasional`
      );
    }
  }

  return insertBiayaRow({
    pengguna_admin_id: adminId,
    batch_produksi_id: payload.batch_produksi_id ?? null,
    tanggal_biaya: payload.tanggal_biaya ?? null,
    kategori: payload.kategori,
    keterangan: payload.keterangan,
    jumlah_biaya: payload.jumlah_biaya,
    metode_pembayaran: payload.metode_pembayaran ?? null,
    catatan: payload.catatan ?? null,
  });
}

export async function updateBiayaOperasional(id, payload) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const existing = await findBiayaById(id, { forUpdate: true }, client);
    if (!existing) {
      throw createHttpError(404, "Data biaya operasional tidak ditemukan");
    }

    if (existing.status === "dibatalkan") {
      throw createHttpError(
        409,
        "Biaya operasional yang sudah dibatalkan tidak dapat diubah"
      );
    }

    const targetBatchId =
      payload.batch_produksi_id !== undefined
        ? payload.batch_produksi_id
        : existing.batch_produksi_id;

    if (targetBatchId) {
      const batch = await findBatchBasicById(targetBatchId, client);
      if (!batch) {
        throw createHttpError(404, "Batch produksi tidak ditemukan");
      }
      if (batch.status === "dibatalkan") {
        throw createHttpError(
          409,
          `Batch produksi "${batch.kode_batch}" berstatus dibatalkan dan tidak dapat dikaitkan dengan biaya operasional`
        );
      }
    }

    const updated = await updateBiayaRow(
      id,
      {
        batch_produksi_id: targetBatchId,
        tanggal_biaya: payload.tanggal_biaya ?? existing.tanggal_biaya,
        kategori: payload.kategori ?? existing.kategori,
        keterangan: payload.keterangan ?? existing.keterangan,
        jumlah_biaya: payload.jumlah_biaya ?? existing.jumlah_biaya,
        metode_pembayaran:
          payload.metode_pembayaran !== undefined
            ? payload.metode_pembayaran
            : existing.metode_pembayaran,
        catatan: payload.catatan !== undefined ? payload.catatan : existing.catatan,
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

export async function cancelBiayaOperasional(id, payload) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const existing = await findBiayaById(id, { forUpdate: true }, client);
    if (!existing) {
      throw createHttpError(404, "Data biaya operasional tidak ditemukan");
    }

    if (existing.status === "dibatalkan") {
      throw createHttpError(
        409,
        "Biaya operasional sudah berstatus dibatalkan"
      );
    }

    const cancelled = await cancelBiayaRow(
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
