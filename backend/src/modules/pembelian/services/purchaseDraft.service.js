import pool from "../../../config/database.js";
import env from "../../../config/env.js";
import {
  findDraftById,
  findPurchaseByIdWithDetails,
  insertConfirmedPurchaseDetail,
  insertConfirmedPurchaseHeader,
  insertDraftRecord,
  insertPurchaseStockMovement,
  mapDraftRow,
  markDraftCancelled,
  markDraftConfirmed,
  markDraftExpired,
  updateDraftRecord,
} from "../pembelian.repository.js";
import {
  extractPurchaseItemsViaAi,
  transcribePurchaseAudio,
} from "./purchaseExtraction.interface.js";
import { matchAndEvaluatePurchaseItems } from "./purchaseMatching.service.js";
import { lockBahanBakuRowsInOrder } from "../../persediaan/persediaan.repository.js";

function createHttpError(statusCode, publicMessage, details = undefined) {
  const error = new Error(publicMessage);
  error.statusCode = statusCode;
  error.publicMessage = publicMessage;
  if (details !== undefined) {
    error.details = details;
  }
  return error;
}

function assertDraftOwnership(draftRow, adminId) {
  if (!draftRow) {
    throw createHttpError(404, "Draft pembelian tidak ditemukan");
  }

  if (draftRow.pengguna_admin_id !== adminId) {
    throw createHttpError(
      403,
      "Anda tidak memiliki akses ke draft pembelian ini"
    );
  }
}

function isPastExpiration(kedaluwarsaPada) {
  return new Date(kedaluwarsaPada).getTime() <= Date.now();
}

export async function createPurchaseDraft({
  adminId,
  verifiedSource,
  payload,
}) {
  let transkrip = payload.transkrip ?? null;
  if (
    payload.metode_input === "suara" &&
    !transkrip &&
    payload.referensi_audio
  ) {
    transkrip = await transcribePurchaseAudio(payload.referensi_audio, {
      adminId,
      source: verifiedSource,
    });
  }

  const extractionSourceText = transkrip || payload.input_asli;
  const rawItems = payload.items
    ? payload.items
    : await extractPurchaseItemsViaAi(extractionSourceText, {
        adminId,
        source: verifiedSource,
      });

  const evaluated = await matchAndEvaluatePurchaseItems(rawItems);
  const kedaluwarsaPada = new Date(
    Date.now() + env.PURCHASE_DRAFT_TTL_MINUTES * 60 * 1000
  );

  return insertDraftRecord({
    pengguna_admin_id: adminId,
    sumber_input: verifiedSource,
    metode_input: payload.metode_input,
    input_asli: payload.input_asli,
    transkrip,
    referensi_audio: payload.referensi_audio ?? null,
    tanggal_pembelian: payload.tanggal_pembelian ?? null,
    nama_pemasok: payload.nama_pemasok ?? null,
    metode_pembayaran: payload.metode_pembayaran ?? null,
    catatan: payload.catatan ?? null,
    parsed_items: evaluated.items,
    total_estimasi: evaluated.total_estimasi,
    metadata_ekstraksi: {
      extraction_mode: payload.items ? "structured_input" : "ai_provider",
      summary: evaluated.summary,
    },
    kedaluwarsa_pada: kedaluwarsaPada,
  });
}

export async function getPurchaseDraft({ draftId, adminId }) {
  let row = await findDraftById(draftId);
  assertDraftOwnership(row, adminId);

  if (row.status === "draft" && isPastExpiration(row.kedaluwarsa_pada)) {
    const expiredRow = await markDraftExpired(draftId);
    if (expiredRow) row = expiredRow;
  }

  return mapDraftRow(row);
}

export async function updatePurchaseDraft({ draftId, adminId, payload }) {
  const client = await pool.connect();
  let expiredDuringCheck = false;

  try {
    await client.query("BEGIN");

    const draftRow = await findDraftById(draftId, { forUpdate: true }, client);
    assertDraftOwnership(draftRow, adminId);

    if (draftRow.status === "confirmed") {
      throw createHttpError(
        409,
        "Draft pembelian sudah dikonfirmasi dan tidak dapat diubah"
      );
    }

    if (draftRow.status === "cancelled") {
      throw createHttpError(
        409,
        "Draft pembelian sudah dibatalkan dan tidak dapat diubah"
      );
    }

    if (
      draftRow.status === "expired" ||
      isPastExpiration(draftRow.kedaluwarsa_pada)
    ) {
      if (draftRow.status === "draft") {
        await markDraftExpired(draftId, client);
        await client.query("COMMIT");
        expiredDuringCheck = true;
      }
      throw createHttpError(
        409,
        "Draft pembelian telah kedaluwarsa dan tidak dapat diubah"
      );
    }

    const itemsToEvaluate = payload.items
      ? payload.items
      : (draftRow.parsed_items || []).map((item) => ({
          item_id: item.item_id,
          bahan_baku_id: item.bahan_baku_id,
          nama_bahan: item.nama_bahan_input || item.nama_bahan,
          jumlah: item.jumlah,
          satuan_id: item.satuan_id,
          satuan: item.satuan_input || item.satuan,
          harga_satuan: item.harga_satuan,
        }));

    const evaluated = await matchAndEvaluatePurchaseItems(
      itemsToEvaluate,
      client
    );

    const updated = await updateDraftRecord(
      draftId,
      {
        tanggal_pembelian: payload.tanggal_pembelian,
        nama_pemasok:
          payload.nama_pemasok !== undefined
            ? payload.nama_pemasok
            : draftRow.nama_pemasok,
        metode_pembayaran:
          payload.metode_pembayaran !== undefined
            ? payload.metode_pembayaran
            : draftRow.metode_pembayaran,
        catatan:
          payload.catatan !== undefined ? payload.catatan : draftRow.catatan,
        parsed_items: evaluated.items,
        total_estimasi: evaluated.total_estimasi,
        metadata_ekstraksi: {
          ...(draftRow.metadata_ekstraksi || {}),
          summary: evaluated.summary,
          last_reviewed_at: new Date().toISOString(),
        },
      },
      client
    );

    await client.query("COMMIT");
    return updated;
  } catch (error) {
    if (!expiredDuringCheck) {
      await client.query("ROLLBACK").catch(() => {});
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function cancelPurchaseDraft({ draftId, adminId }) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const draftRow = await findDraftById(draftId, { forUpdate: true }, client);
    assertDraftOwnership(draftRow, adminId);

    if (draftRow.status === "confirmed") {
      throw createHttpError(
        409,
        "Draft pembelian yang sudah dikonfirmasi tidak dapat dibatalkan"
      );
    }

    if (draftRow.status === "cancelled") {
      await client.query("COMMIT");
      return mapDraftRow(draftRow);
    }

    const cancelled = await markDraftCancelled(draftId, client);
    await client.query("COMMIT");
    return cancelled;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function confirmPurchaseDraft({
  draftId,
  adminId,
  beforeCommitHook = null,
}) {
  const client = await pool.connect();
  let committedExpiration = false;

  try {
    await client.query("BEGIN");

    const draftRow = await findDraftById(draftId, { forUpdate: true }, client);
    assertDraftOwnership(draftRow, adminId);

    if (draftRow.status === "confirmed") {
      throw createHttpError(
        409,
        "Draft pembelian sudah pernah dikonfirmasi dan tidak dapat dikonfirmasi ulang"
      );
    }

    if (draftRow.status === "cancelled") {
      throw createHttpError(
        409,
        "Draft pembelian sudah dibatalkan dan tidak dapat dikonfirmasi"
      );
    }

    if (
      draftRow.status === "expired" ||
      isPastExpiration(draftRow.kedaluwarsa_pada)
    ) {
      if (draftRow.status === "draft") {
        await markDraftExpired(draftId, client);
        await client.query("COMMIT");
        committedExpiration = true;
      }
      throw createHttpError(
        409,
        "Draft pembelian telah kedaluwarsa. Silakan buat draft baru."
      );
    }

    const storedItems = Array.isArray(draftRow.parsed_items)
      ? draftRow.parsed_items
      : [];

    if (storedItems.length === 0) {
      throw createHttpError(
        422,
        "Draft pembelian tidak memiliki item untuk dikonfirmasi"
      );
    }

    const revalidated = await matchAndEvaluatePurchaseItems(
      storedItems.map((item) => ({
        item_id: item.item_id,
        bahan_baku_id: item.bahan_baku_id,
        nama_bahan: item.nama_bahan_input || item.nama_bahan,
        jumlah: item.jumlah,
        satuan_id: item.satuan_id,
        satuan: item.satuan_input || item.satuan,
        harga_satuan: item.harga_satuan,
      })),
      client
    );

    const readinessErrors = [];
    revalidated.items.forEach((item, index) => {
      if (item.match_status !== "matched" || !item.bahan_baku_id) {
        readinessErrors.push({
          field: `items.${index}.bahan_baku_id`,
          message: `Item "${item.nama_bahan_input}" belum dipetakan ke bahan baku master yang aktif`,
        });
      } else if (!item.unit_matched || !item.satuan_id) {
        readinessErrors.push({
          field: `items.${index}.satuan_id`,
          message: `Satuan "${item.satuan_input}" pada "${item.nama_bahan}" belum valid`,
        });
      } else if (!(item.jumlah > 0) || !(item.jumlah_dasar > 0)) {
        readinessErrors.push({
          field: `items.${index}.jumlah`,
          message: `Jumlah pembelian pada "${item.nama_bahan}" harus lebih besar dari 0`,
        });
      } else if (!(item.harga_satuan >= 0)) {
        readinessErrors.push({
          field: `items.${index}.harga_satuan`,
          message: `Harga satuan pada "${item.nama_bahan}" tidak valid`,
        });
      }
    });

    if (readinessErrors.length > 0) {
      throw createHttpError(
        422,
        "Draft pembelian belum siap dikonfirmasi. Pastikan seluruh bahan dan satuan sudah valid.",
        readinessErrors
      );
    }

    await lockBahanBakuRowsInOrder(
      revalidated.items.map((item) => item.bahan_baku_id),
      client
    );

    const purchaseHeader = await insertConfirmedPurchaseHeader(
      {
        pengguna_admin_id: adminId,
        tanggal_pembelian: draftRow.tanggal_pembelian,
        metode_input: draftRow.metode_input,
        input_asli: draftRow.input_asli,
        transkrip: draftRow.transkrip,
        referensi_audio: draftRow.referensi_audio,
        nama_pemasok: draftRow.nama_pemasok,
        metode_pembayaran: draftRow.metode_pembayaran,
        total_pembelian: revalidated.total_estimasi,
        catatan: draftRow.catatan,
      },
      client
    );

    for (const item of revalidated.items) {
      const detailRow = await insertConfirmedPurchaseDetail(
        item,
        purchaseHeader.id,
        draftRow.id,
        client
      );

      await insertPurchaseStockMovement(
        {
          bahanBakuId: item.bahan_baku_id,
          detailPembelianId: detailRow.id,
          jumlahDasar: item.jumlah_dasar,
          biayaSatuanDasar: item.harga_per_satuan_dasar,
          subtotal: item.subtotal,
          keterangan: `Pembelian terkonfirmasi (${item.jumlah} ${item.satuan})`,
        },
        client
      );
    }

    if (typeof beforeCommitHook === "function") {
      await beforeCommitHook(client, purchaseHeader.id);
    }

    const confirmedDraft = await markDraftConfirmed(
      draftRow.id,
      {
        pembelianId: purchaseHeader.id,
        parsedItems: revalidated.items,
        totalEstimasi: revalidated.total_estimasi,
        metadataEkstraksi: {
          ...(draftRow.metadata_ekstraksi || {}),
          summary: revalidated.summary,
        },
      },
      client
    );

    const confirmedPurchase = await findPurchaseByIdWithDetails(
      purchaseHeader.id,
      client
    );

    await client.query("COMMIT");

    return {
      draft: confirmedDraft,
      pembelian: confirmedPurchase,
    };
  } catch (error) {
    if (!committedExpiration) {
      await client.query("ROLLBACK").catch(() => {});
    }
    if (error.code === "23505") {
      throw createHttpError(
        409,
        "Pembelian untuk draft ini sudah tercatat sebelumnya"
      );
    }
    throw error;
  } finally {
    client.release();
  }
}
