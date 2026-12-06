import {
  cancelPurchaseDraft,
  confirmPurchaseDraft,
  createPurchaseDraft,
  getPurchaseDetail,
  getPurchaseDraft,
  listConfirmedPurchases,
  resolveVerifiedInputSource,
  updatePurchaseDraft,
} from "./pembelian.service.js";
import {
  validateCreateDraftBody,
  validateListPurchasesQuery,
  validateUpdateDraftBody,
  validateUuidParam,
} from "./pembelian.validation.js";

export async function handleCreateDraft(req, res, next) {
  try {
    const payload = validateCreateDraftBody(req.body);
    const telegramSecretHeader = req.headers["x-telegram-bot-api-secret-token"];
    const verifiedSource = resolveVerifiedInputSource(
      payload.sumber_input,
      telegramSecretHeader
    );

    const draft = await createPurchaseDraft({
      adminId: req.admin.id,
      verifiedSource,
      payload,
    });

    return res.status(201).json({
      success: true,
      message: "Draft pembelian berhasil dibuat",
      data: { draft },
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
      message: "Pembelian berhasil dikonfirmasi dan stok persediaan telah diperbarui",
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
