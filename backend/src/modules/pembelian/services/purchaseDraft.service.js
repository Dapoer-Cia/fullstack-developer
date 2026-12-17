import pool from "../../../config/database.js";
import env from "../../../config/env.js";
import { normalizeAliasName } from "../../bahan-baku/bahanBaku.validation.js";
import { lockBahanBakuRowsInOrder } from "../../persediaan/persediaan.repository.js";
import {
  findAllDrafts,
  findDraftByAdminAndIdempotencyKey,
  findDraftById,
  findPurchaseByIdWithDetails,
  insertConfirmedPurchaseDetail,
  insertConfirmedPurchaseHeader,
  insertDraftRecord,
  insertPurchaseStockMovement,
  listActiveMasterOptions,
  mapDraftRow,
  markDraftCancelled,
  markDraftConfirmed,
  markDraftExpired,
  updateDraftRecord,
} from "../pembelian.repository.js";
import {
  extractPurchaseItemsViaAi,
  transcribePurchaseAudio,
  transcribePurchaseAudioBuffer,
} from "./purchaseExtraction.interface.js";
import {
  matchAndEvaluatePurchaseItems,
  normalizeUnitToken,
} from "./purchaseMatching.service.js";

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

async function ensureAutoCreatedMaster(plan, client) {
  const existingBahanRes = await client.query(
    `SELECT id, nama_bahan, satuan_dasar
     FROM bahan_baku
     WHERE LOWER(btrim(nama_bahan)) = LOWER(btrim($1))
     LIMIT 1;`,
    [plan.nama_bahan]
  );

  let bahanId;
  let satuanDasar = plan.satuan_dasar;

  if (existingBahanRes.rowCount > 0) {
    bahanId = existingBahanRes.rows[0].id;
    satuanDasar = existingBahanRes.rows[0].satuan_dasar;
  } else {
    const insertedBahan = await client.query(
      `INSERT INTO bahan_baku (nama_bahan, satuan_dasar, harga_referensi, aktif)
       VALUES ($1, $2, $3::numeric, TRUE)
       RETURNING id;`,
      [
        plan.nama_bahan,
        plan.satuan_dasar,
        Number(plan.harga_referensi_awal || 0).toFixed(4),
      ]
    );
    bahanId = insertedBahan.rows[0].id;

    await client.query(
      `INSERT INTO satuan_bahan (bahan_baku_id, nama_satuan, simbol, faktor_konversi, adalah_default, konversi_tervalidasi)
       VALUES ($1, $2, $3, 1.000000, TRUE, TRUE);`,
      [
        bahanId,
        plan.satuan_dasar,
        (plan.simbol_satuan_dasar || plan.satuan_dasar).slice(0, 20),
      ]
    );
  }

  // Resolve or register the input unit (e.g. 'kg' -> 1000 'gram')
  const targetToken = normalizeUnitToken(plan.satuan_input);
  const existingUnits = await client.query(
    `SELECT id, nama_satuan, simbol, faktor_konversi
     FROM satuan_bahan
     WHERE bahan_baku_id = $1;`,
    [bahanId]
  );

  let matchedUnit = existingUnits.rows.find(
    (u) =>
      normalizeUnitToken(u.nama_satuan) === targetToken ||
      normalizeUnitToken(u.simbol) === targetToken
  );

  if (!matchedUnit) {
    const insertedUnit = await client.query(
      `INSERT INTO satuan_bahan (bahan_baku_id, nama_satuan, simbol, faktor_konversi, adalah_default, konversi_tervalidasi)
       VALUES ($1, $2, $3, $4::numeric, FALSE, TRUE)
       RETURNING id, nama_satuan, simbol, faktor_konversi;`,
      [
        bahanId,
        plan.satuan_input,
        plan.satuan_input.slice(0, 20),
        Number(plan.faktor_konversi || 1).toFixed(6),
      ]
    );
    matchedUnit = insertedUnit.rows[0];
  }

  return {
    bahan_baku_id: bahanId,
    satuan_id: matchedUnit.id,
    satuan_dasar: satuanDasar,
    faktor_konversi: Number(matchedUnit.faktor_konversi),
  };
}

export async function createPurchaseDraft({
  adminId,
  verifiedSource,
  payload,
  idempotencyKey = null,
}) {
  if (idempotencyKey) {
    const existingRow = await findDraftByAdminAndIdempotencyKey(
      adminId,
      idempotencyKey
    );
    if (existingRow) {
      const pembelian = existingRow.pembelian_terkonfirmasi_id
        ? await findPurchaseByIdWithDetails(existingRow.pembelian_terkonfirmasi_id)
        : undefined;
      return {
        draft: mapDraftRow(existingRow),
        ...(pembelian ? { pembelian } : {}),
        replayed: true,
      };
    }
  }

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

  if (verifiedSource === "telegram") {
    const clarificationErrors = [];
    evaluated.items.forEach((item, index) => {
      if (item.match_status !== "matched" || !item.bahan_baku_id) {
        clarificationErrors.push({
          field: `items.${index}.nama_bahan`,
          nama_bahan: item.nama_bahan_input,
          reason: "unmatched_material",
          message: `Bahan baku "${item.nama_bahan_input}" belum terdaftar atau ambigu. Mohon klarifikasi nama bahan.`,
        });
      } else if (!item.unit_matched || !item.satuan_id) {
        clarificationErrors.push({
          field: `items.${index}.satuan`,
          nama_bahan: item.nama_bahan,
          satuan: item.satuan_input,
          reason: "invalid_unit",
          message: `Satuan "${item.satuan_input}" untuk "${item.nama_bahan}" tidak valid atau konversi belum tervalidasi. Mohon klarifikasi satuan.`,
        });
      } else if (!(item.jumlah > 0) || !(item.jumlah_dasar > 0)) {
        clarificationErrors.push({
          field: `items.${index}.jumlah`,
          nama_bahan: item.nama_bahan,
          reason: "invalid_quantity",
          message: `Jumlah pembelian untuk "${item.nama_bahan}" harus lebih besar dari 0.`,
        });
      } else if (!(item.harga_satuan >= 0)) {
        clarificationErrors.push({
          field: `items.${index}.harga_satuan`,
          nama_bahan: item.nama_bahan,
          reason: "invalid_price",
          message: `Harga satuan untuk "${item.nama_bahan}" tidak valid.`,
        });
      }
    });

    if (clarificationErrors.length > 0) {
      throw createHttpError(
        422,
        "Data pembelian belum lengkap atau belum cocok dengan master bahan baku. Mohon klarifikasi melalui Telegram sebelum disimpan.",
        clarificationErrors
      );
    }
  }

  const kedaluwarsaPada = new Date(
    Date.now() + env.PURCHASE_DRAFT_TTL_MINUTES * 60 * 1000
  );

  try {
    const draft = await insertDraftRecord({
      pengguna_admin_id: adminId,
      idempotency_key: idempotencyKey,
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
        ...(verifiedSource === "telegram" && payload.telegram_user_id
          ? { telegram_user_id: payload.telegram_user_id }
          : {}),
        summary: evaluated.summary,
      },
      kedaluwarsa_pada: kedaluwarsaPada,
    });

    if (verifiedSource === "telegram") {
      const confirmed = await confirmPurchaseDraft({
        draftId: draft.id,
        adminId,
      });
      return {
        draft: confirmed.draft,
        pembelian: confirmed.pembelian,
        replayed: false,
      };
    }

    return {
      draft,
      replayed: false,
    };
  } catch (error) {
    if (
      error.code === "23505" &&
      idempotencyKey &&
      error.constraint === "uq_draft_pembelian_admin_idempotency_key"
    ) {
      const existingRow = await findDraftByAdminAndIdempotencyKey(
        adminId,
        idempotencyKey
      );
      if (existingRow) {
        const pembelian = existingRow.pembelian_terkonfirmasi_id
          ? await findPurchaseByIdWithDetails(existingRow.pembelian_terkonfirmasi_id)
          : undefined;
        return {
          draft: mapDraftRow(existingRow),
          ...(pembelian ? { pembelian } : {}),
          replayed: true,
        };
      }
    }
    throw error;
  }
}

export async function createVoicePurchaseDraft({
  adminId,
  verifiedSource,
  audioBuffer,
  filename,
  mimeType,
  idempotencyKey = null,
  metadata = {},
}) {
  if (idempotencyKey) {
    const existingRow = await findDraftByAdminAndIdempotencyKey(
      adminId,
      idempotencyKey
    );
    if (existingRow) {
      const pembelian = existingRow.pembelian_terkonfirmasi_id
        ? await findPurchaseByIdWithDetails(existingRow.pembelian_terkonfirmasi_id)
        : undefined;
      return {
        draft: mapDraftRow(existingRow),
        ...(pembelian ? { pembelian } : {}),
        replayed: true,
      };
    }
  }

  const transcript = await transcribePurchaseAudioBuffer(audioBuffer, {
    filename,
    mimeType,
  });

  return createPurchaseDraft({
    adminId,
    verifiedSource,
    idempotencyKey,
    payload: {
      metode_input: "suara",
      input_asli: transcript,
      transkrip: transcript,
      referensi_audio: filename || "voice-note.ogg",
      tanggal_pembelian: metadata.tanggal_pembelian,
      nama_pemasok: metadata.nama_pemasok ?? null,
      metode_pembayaran: metadata.metode_pembayaran ?? null,
      catatan: metadata.catatan ?? null,
    },
  });
}

export async function getPurchaseDraftMasterOptions() {
  const items = await listActiveMasterOptions();
  return { items };
}

export async function listPurchaseDrafts({ adminId, filters }) {
  const { items, totalItems } = await findAllDrafts({
    adminId,
    status: filters.status,
    sumber_input: filters.sumber_input,
    page: filters.page,
    limit: filters.limit,
  });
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

export async function resolvePurchaseDraftItem({ draftId, adminId, payload }) {
  const client = await pool.connect();
  let expiredDuringCheck = false;

  try {
    await client.query("BEGIN");

    const draftRow = await findDraftById(draftId, { forUpdate: true }, client);
    assertDraftOwnership(draftRow, adminId);

    if (draftRow.status !== "draft") {
      throw createHttpError(
        409,
        `Draft pembelian berstatus "${draftRow.status}" dan tidak dapat diselesaikan itemnya`
      );
    }

    if (isPastExpiration(draftRow.kedaluwarsa_pada)) {
      await markDraftExpired(draftId, client);
      await client.query("COMMIT");
      expiredDuringCheck = true;
      throw createHttpError(
        409,
        "Draft pembelian telah kedaluwarsa dan tidak dapat diubah"
      );
    }

    const storedItems = Array.isArray(draftRow.parsed_items)
      ? draftRow.parsed_items
      : [];
    const targetIdx = storedItems.findIndex(
      (it) => it.item_id === payload.item_id
    );
    if (targetIdx === -1) {
      throw createHttpError(
        404,
        "Item draft pembelian tidak ditemukan pada draft ini"
      );
    }

    const targetItem = storedItems[targetIdx];
    let resolvedBahanId = targetItem.bahan_baku_id;
    let resolvedSatuanId = targetItem.satuan_id;
    let resolvedSatuanText = targetItem.satuan_input || targetItem.satuan;

    if (payload.action === "create_master") {
      const dupMaster = await client.query(
        `SELECT id, nama_bahan FROM bahan_baku WHERE LOWER(btrim(nama_bahan)) = LOWER(btrim($1)) LIMIT 1;`,
        [payload.nama_bahan]
      );
      if (dupMaster.rowCount > 0) {
        throw createHttpError(
          409,
          `Bahan baku "${dupMaster.rows[0].nama_bahan}" sudah terdaftar. Gunakan action "link_master".`
        );
      }

      const insertedBahan = await client.query(
        `INSERT INTO bahan_baku (nama_bahan, satuan_dasar, harga_referensi, aktif)
         VALUES ($1, $2, $3::numeric, TRUE)
         RETURNING id;`,
        [
          payload.nama_bahan,
          payload.satuan_dasar,
          Number(payload.harga_referensi ?? 0).toFixed(4),
        ]
      );
      resolvedBahanId = insertedBahan.rows[0].id;

      const defaultUnitRes = await client.query(
        `INSERT INTO satuan_bahan (bahan_baku_id, nama_satuan, simbol, faktor_konversi, adalah_default, konversi_tervalidasi)
         VALUES ($1, $2, $3, 1.000000, TRUE, TRUE)
         RETURNING id;`,
        [
          resolvedBahanId,
          payload.satuan_dasar,
          (payload.simbol_satuan_dasar || payload.satuan_dasar).slice(0, 20),
        ]
      );
      resolvedSatuanId = defaultUnitRes.rows[0].id;
      resolvedSatuanText = payload.satuan_dasar;

      if (
        payload.satuan_input &&
        normalizeUnitToken(payload.satuan_input) !==
          normalizeUnitToken(payload.satuan_dasar)
      ) {
        const extraUnitRes = await client.query(
          `INSERT INTO satuan_bahan (bahan_baku_id, nama_satuan, simbol, faktor_konversi, adalah_default, konversi_tervalidasi)
           VALUES ($1, $2, $3, $4::numeric, FALSE, TRUE)
           RETURNING id;`,
          [
            resolvedBahanId,
            payload.satuan_input,
            (payload.simbol_satuan_input || payload.satuan_input).slice(0, 20),
            Number(payload.faktor_konversi ?? 1).toFixed(6),
          ]
        );
        resolvedSatuanId = extraUnitRes.rows[0].id;
        resolvedSatuanText = payload.satuan_input;
      }

      if (payload.save_as_alias && targetItem.nama_bahan_input) {
        const aliasNormal = normalizeAliasName(targetItem.nama_bahan_input);
        const masterNormal = normalizeAliasName(payload.nama_bahan);
        if (aliasNormal && aliasNormal !== masterNormal) {
          await client.query(
            `INSERT INTO alias_bahan_baku (bahan_baku_id, nama_alias, nama_alias_normal)
             VALUES ($1, $2, $3)
             ON CONFLICT (nama_alias_normal) DO NOTHING;`,
            [resolvedBahanId, targetItem.nama_bahan_input.trim(), aliasNormal]
          );
        }
      }
    } else if (payload.action === "link_master") {
      const bahanRes = await client.query(
        `SELECT id, nama_bahan, aktif FROM bahan_baku WHERE id = $1 LIMIT 1;`,
        [payload.bahan_baku_id]
      );
      if (bahanRes.rowCount === 0) {
        throw createHttpError(404, "Bahan baku master tidak ditemukan");
      }
      if (!bahanRes.rows[0].aktif) {
        throw createHttpError(
          409,
          `Bahan baku "${bahanRes.rows[0].nama_bahan}" sedang tidak aktif`
        );
      }

      resolvedBahanId = bahanRes.rows[0].id;
      resolvedSatuanId = payload.satuan_id ?? null;
      if (payload.satuan) {
        resolvedSatuanText = payload.satuan;
      }

      if (payload.save_as_alias && targetItem.nama_bahan_input) {
        const aliasNormal = normalizeAliasName(targetItem.nama_bahan_input);
        const masterNormal = normalizeAliasName(bahanRes.rows[0].nama_bahan);
        if (aliasNormal && aliasNormal !== masterNormal) {
          const conflictAlias = await client.query(
            `SELECT bahan_baku_id FROM alias_bahan_baku WHERE nama_alias_normal = $1 LIMIT 1;`,
            [aliasNormal]
          );
          if (
            conflictAlias.rowCount > 0 &&
            conflictAlias.rows[0].bahan_baku_id !== resolvedBahanId
          ) {
            throw createHttpError(
              409,
              `Alias "${targetItem.nama_bahan_input}" sudah digunakan oleh bahan baku lain`
            );
          }
          if (conflictAlias.rowCount === 0) {
            await client.query(
              `INSERT INTO alias_bahan_baku (bahan_baku_id, nama_alias, nama_alias_normal)
               VALUES ($1, $2, $3);`,
              [resolvedBahanId, targetItem.nama_bahan_input.trim(), aliasNormal]
            );
          }
        }
      }
    } else if (payload.action === "register_unit") {
      const bahanRes = await client.query(
        `SELECT id, nama_bahan, aktif FROM bahan_baku WHERE id = $1 LIMIT 1;`,
        [payload.bahan_baku_id]
      );
      if (bahanRes.rowCount === 0) {
        throw createHttpError(404, "Bahan baku master tidak ditemukan");
      }
      if (!bahanRes.rows[0].aktif) {
        throw createHttpError(
          409,
          `Bahan baku "${bahanRes.rows[0].nama_bahan}" sedang tidak aktif`
        );
      }

      const dupUnit = await client.query(
        `SELECT id FROM satuan_bahan
         WHERE bahan_baku_id = $1 AND LOWER(btrim(nama_satuan)) = LOWER(btrim($2))
         LIMIT 1;`,
        [payload.bahan_baku_id, payload.nama_satuan]
      );
      if (dupUnit.rowCount > 0) {
        throw createHttpError(
          409,
          `Satuan "${payload.nama_satuan}" sudah terdaftar pada bahan baku "${bahanRes.rows[0].nama_bahan}"`
        );
      }

      const insertedUnit = await client.query(
        `INSERT INTO satuan_bahan (bahan_baku_id, nama_satuan, simbol, faktor_konversi, adalah_default, konversi_tervalidasi)
         VALUES ($1, $2, $3, $4::numeric, FALSE, $5)
         RETURNING id;`,
        [
          payload.bahan_baku_id,
          payload.nama_satuan,
          payload.simbol,
          Number(payload.faktor_konversi).toFixed(6),
          payload.konversi_tervalidasi,
        ]
      );

      resolvedBahanId = payload.bahan_baku_id;
      resolvedSatuanId = insertedUnit.rows[0].id;
      resolvedSatuanText = payload.nama_satuan;
    }

    const updatedItemsInput = storedItems.map((it, idx) => {
      if (idx !== targetIdx) {
        return {
          item_id: it.item_id,
          bahan_baku_id: it.bahan_baku_id,
          nama_bahan: it.nama_bahan_input || it.nama_bahan,
          jumlah: it.jumlah,
          satuan_id: it.satuan_id,
          satuan: it.satuan_input || it.satuan,
          harga_satuan: it.harga_satuan,
        };
      }
      return {
        item_id: it.item_id,
        bahan_baku_id: resolvedBahanId,
        nama_bahan: it.nama_bahan_input || it.nama_bahan,
        jumlah: it.jumlah,
        satuan_id: resolvedSatuanId,
        satuan: resolvedSatuanText,
        harga_satuan: it.harga_satuan,
      };
    });

    const evaluated = await matchAndEvaluatePurchaseItems(
      updatedItemsInput,
      client
    );

    const updatedDraft = await updateDraftRecord(
      draftId,
      {
        tanggal_pembelian: undefined,
        nama_pemasok: draftRow.nama_pemasok,
        metode_pembayaran: draftRow.metode_pembayaran,
        catatan: draftRow.catatan,
        parsed_items: evaluated.items,
        total_estimasi: evaluated.total_estimasi,
        metadata_ekstraksi: {
          ...(draftRow.metadata_ekstraksi || {}),
          summary: evaluated.summary,
          last_resolved_at: new Date().toISOString(),
        },
      },
      client
    );

    await client.query("COMMIT");
    return updatedDraft;
  } catch (error) {
    if (!expiredDuringCheck) {
      await client.query("ROLLBACK").catch(() => {});
    }
    if (error.code === "23505") {
      throw createHttpError(
        409,
        "Data master, alias, atau satuan bertentangan dengan data yang sudah terdaftar"
      );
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
      if (item.match_status === "needs_review") {
        readinessErrors.push({
          field: `items.${index}.bahan_baku_id`,
          message: `Item "${item.nama_bahan_input}" memerlukan review sebelum konfirmasi`,
        });
      } else if (
        item.match_status === "matched" &&
        (!item.bahan_baku_id || !item.unit_matched || !item.satuan_id)
      ) {
        readinessErrors.push({
          field: `items.${index}.satuan_id`,
          message: `Satuan "${item.satuan_input}" pada "${item.nama_bahan}" belum valid atau belum tervalidasi`,
        });
      } else if (
        item.match_status === "auto_create" &&
        !item.auto_create_plan
      ) {
        readinessErrors.push({
          field: `items.${index}.bahan_baku_id`,
          message: `Rencana auto-create untuk "${item.nama_bahan_input}" tidak valid`,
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
        "Draft pembelian belum siap dikonfirmasi. Selesaikan item needs_review atau satuan tidak valid terlebih dahulu.",
        readinessErrors
      );
    }

    // Materialize auto_create masters atomically inside the confirmation transaction
    const finalizedItems = [];
    const autoCreatedMasters = [];
    for (const item of revalidated.items) {
      if (item.match_status === "auto_create" && item.auto_create_plan) {
        const created = await ensureAutoCreatedMaster(
          item.auto_create_plan,
          client
        );
        autoCreatedMasters.push({
          bahan_baku_id: created.bahan_baku_id,
          nama_bahan: item.auto_create_plan.nama_bahan,
          satuan_dasar: created.satuan_dasar,
        });
        finalizedItems.push({
          ...item,
          bahan_baku_id: created.bahan_baku_id,
          satuan_id: created.satuan_id,
          satuan_dasar: created.satuan_dasar,
          faktor_konversi: created.faktor_konversi,
          match_status: "matched",
          unit_matched: true,
        });
      } else {
        finalizedItems.push(item);
      }
    }

    await lockBahanBakuRowsInOrder(
      finalizedItems.map((item) => item.bahan_baku_id),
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

    for (const item of finalizedItems) {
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
        parsedItems: finalizedItems,
        totalEstimasi: revalidated.total_estimasi,
        metadataEkstraksi: {
          ...(draftRow.metadata_ekstraksi || {}),
          summary: {
            ...revalidated.summary,
            matched_count: finalizedItems.length,
            auto_create_count: 0,
            needs_review_count: 0,
            unmatched_count: 0,
            siap_dikonfirmasi: true,
          },
          auto_created_masters: autoCreatedMasters,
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
      auto_created_masters: autoCreatedMasters,
    };
  } catch (error) {
    if (!committedExpiration) {
      await client.query("ROLLBACK").catch(() => {});
    }
    if (error.code === "23505") {
      throw createHttpError(
        409,
        "Pembelian atau mutasi stok untuk draft ini sudah tercatat sebelumnya"
      );
    }
    throw error;
  } finally {
    client.release();
  }
}
