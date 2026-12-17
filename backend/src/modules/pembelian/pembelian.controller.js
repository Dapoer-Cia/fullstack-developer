import {
  cancelPurchaseDraft,
  confirmPurchaseDraft,
  createPurchaseDraft,
  createVoicePurchaseDraft,
  getPurchaseDetail,
  getPurchaseDraft,
  getPurchaseDraftMasterOptions,
  listConfirmedPurchases,
  listPurchaseDrafts,
  resolvePurchaseDraftItem,
  resolveVerifiedInputSource,
  updatePurchaseDraft,
} from "./pembelian.service.js";
import {
  validateCreateDraftBody,
  validateIdempotencyKeyHeader,
  validateListDraftsQuery,
  validateListPurchasesQuery,
  validateResolveItemBody,
  validateUpdateDraftBody,
  validateUuidParam,
} from "./pembelian.validation.js";

const ALLOWED_AUDIO_MIME_PREFIXES = [
  "audio/",
  "video/ogg",
  "video/webm",
  "application/ogg",
  "application/octet-stream",
];

function isSupportedAudioContentType(contentTypeHeader) {
  const clean = String(contentTypeHeader || "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  if (!clean) return false;
  return ALLOWED_AUDIO_MIME_PREFIXES.some((prefix) =>
    prefix.endsWith("/") ? clean.startsWith(prefix) : clean === prefix
  );
}

export async function handleCreateDraft(req, res, next) {
  try {
    const payload = validateCreateDraftBody(req.body);
    const idempotencyKey = validateIdempotencyKeyHeader(
      req.headers["idempotency-key"]
    );
    const telegramSecretHeader = req.headers["x-telegram-bot-api-secret-token"];
    const verifiedSource = resolveVerifiedInputSource(
      payload.sumber_input,
      telegramSecretHeader,
      Boolean(req.isTelegramService)
    );

    const { draft, pembelian, replayed } = await createPurchaseDraft({
      adminId: req.admin.id,
      verifiedSource,
      payload,
      idempotencyKey,
    });

    return res.status(replayed ? 200 : 201).json({
      success: true,
      message: replayed
        ? pembelian
          ? "Pembelian existing dikembalikan (idempotent)"
          : "Draft pembelian existing dikembalikan (idempotent)"
        : pembelian
        ? "Pembelian berhasil dicatat dan dikonfirmasi"
        : "Draft pembelian berhasil dibuat",
      data: {
        draft,
        ...(pembelian ? { pembelian } : {}),
        idempotent_replayed: replayed,
      },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleCreateVoiceDraft(req, res, next) {
  try {
    const contentType = req.headers["content-type"] || "";
    if (!isSupportedAudioContentType(contentType)) {
      return res.status(415).json({
        success: false,
        message:
          "Format media tidak didukung. Gunakan Content-Type audio/* (ogg, wav, mp3, m4a, webm).",
      });
    }

    const audioBuffer = req.body;
    if (!Buffer.isBuffer(audioBuffer) || audioBuffer.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Body audio biner wajib disertakan dan tidak boleh kosong",
      });
    }

    const idempotencyKey = validateIdempotencyKeyHeader(
      req.headers["idempotency-key"]
    );
    const telegramSecretHeader = req.headers["x-telegram-bot-api-secret-token"];
    const verifiedSource = resolveVerifiedInputSource(
      req.query?.sumber_input,
      telegramSecretHeader,
      Boolean(req.isTelegramService)
    );

    const rawFilename = String(
      req.headers["x-audio-filename"] || "voice-note.ogg"
    );
    let filename = "voice-note.ogg";
    try {
      filename = decodeURIComponent(rawFilename);
    } catch {
      filename = rawFilename;
    }

    const { draft, pembelian, replayed } = await createVoicePurchaseDraft({
      adminId: req.admin.id,
      verifiedSource,
      audioBuffer,
      filename,
      mimeType: contentType.split(";")[0].trim(),
      idempotencyKey,
      metadata: {
        tanggal_pembelian: req.query?.tanggal_pembelian,
        nama_pemasok: req.query?.nama_pemasok,
        metode_pembayaran: req.query?.metode_pembayaran,
        catatan: req.query?.catatan,
      },
    });

    return res.status(replayed ? 200 : 201).json({
      success: true,
      message: replayed
        ? pembelian
          ? "Pembelian suara existing dikembalikan (idempotent)"
          : "Draft pembelian suara existing dikembalikan (idempotent)"
        : pembelian
        ? "Pembelian dari rekaman suara berhasil dicatat dan dikonfirmasi"
        : "Draft pembelian dari rekaman suara berhasil dibuat",
      data: {
        draft,
        ...(pembelian ? { pembelian } : {}),
        idempotent_replayed: replayed,
      },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleGetDraftMasterOptions(_req, res, next) {
  try {
    const result = await getPurchaseDraftMasterOptions();
    return res.status(200).json({
      success: true,
      message: "Opsi master bahan baku untuk draft pembelian berhasil diambil",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleGetDraft(req, res, next) {
  try {
    const draftId = validateUuidParam(req.params.id, "ID draft pembelian");
    const draft = await getPurchaseDraft({
      draftId,
      adminId: req.admin.id,
    });

    return res.status(200).json({
      success: true,
      message: "Detail draft pembelian berhasil diambil",
      data: { draft },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleUpdateDraft(req, res, next) {
  try {
    const draftId = validateUuidParam(req.params.id, "ID draft pembelian");
    const payload = validateUpdateDraftBody(req.body);

    const draft = await updatePurchaseDraft({
      draftId,
      adminId: req.admin.id,
      payload,
    });

    return res.status(200).json({
      success: true,
      message: "Draft pembelian berhasil diperbarui",
      data: { draft },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleResolveDraftItem(req, res, next) {
  try {
    const draftId = validateUuidParam(req.params.id, "ID draft pembelian");
    const payload = validateResolveItemBody(req.body);

    const draft = await resolvePurchaseDraftItem({
      draftId,
      adminId: req.admin.id,
      payload,
    });

    return res.status(200).json({
      success: true,
      message: "Item draft pembelian berhasil diselesaikan",
      data: { draft },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleCancelDraft(req, res, next) {
  try {
    const draftId = validateUuidParam(req.params.id, "ID draft pembelian");
    const draft = await cancelPurchaseDraft({
      draftId,
      adminId: req.admin.id,
    });

    return res.status(200).json({
      success: true,
      message: "Draft pembelian berhasil dibatalkan",
      data: { draft },
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleConfirmDraft(req, res, next) {
  try {
    const draftId = validateUuidParam(req.params.id, "ID draft pembelian");
    const result = await confirmPurchaseDraft({
      draftId,
      adminId: req.admin.id,
    });

    return res.status(201).json({
      success: true,
      message:
        "Pembelian berhasil dikonfirmasi dan stok persediaan telah diperbarui",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleListDrafts(req, res, next) {
  try {
    const filters = validateListDraftsQuery(req.query);
    const result = await listPurchaseDrafts({
      adminId: req.admin.id,
      filters,
    });

    return res.status(200).json({
      success: true,
      message: "Daftar draft pembelian berhasil diambil",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleListPurchases(req, res, next) {
  try {
    const filters = validateListPurchasesQuery(req.query);
    const result = await listConfirmedPurchases(filters);

    return res.status(200).json({
      success: true,
      message: "Daftar pembelian berhasil diambil",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function handleGetPurchase(req, res, next) {
  try {
    const id = validateUuidParam(req.params.id, "ID pembelian");
    const pembelian = await getPurchaseDetail(id);

    return res.status(200).json({
      success: true,
      message: "Detail pembelian berhasil diambil",
      data: { pembelian },
    });
  } catch (error) {
    return next(error);
  }
}
