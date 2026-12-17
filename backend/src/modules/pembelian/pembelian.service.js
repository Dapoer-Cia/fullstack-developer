import {
  findAllPurchases,
  findPurchaseByIdWithDetails,
} from "./pembelian.repository.js";
import {
  cancelPurchaseDraft,
  confirmPurchaseDraft,
  createPurchaseDraft,
  createVoicePurchaseDraft,
  getPurchaseDraft,
  getPurchaseDraftMasterOptions,
  listPurchaseDrafts,
  resolvePurchaseDraftItem,
  updatePurchaseDraft,
} from "./services/purchaseDraft.service.js";
import { verifyTelegramIntegrationHeader } from "./services/purchaseExtraction.interface.js";

function createHttpError(statusCode, publicMessage) {
  const error = new Error(publicMessage);
  error.statusCode = statusCode;
  error.publicMessage = publicMessage;
  return error;
}

export function resolveVerifiedInputSource(
  requestedSource,
  telegramSecretHeader,
  isTelegramService = false
) {
  if (isTelegramService) {
    return "telegram";
  }

  if (!requestedSource || requestedSource === "web") {
    return "web";
  }

  if (requestedSource === "telegram") {
    const verified = verifyTelegramIntegrationHeader(telegramSecretHeader);
    if (!verified) {
      throw createHttpError(
        403,
        "Sumber input Telegram ditolak karena kredensial integrasi bot tidak terverifikasi"
      );
    }
    return "telegram";
  }

  throw createHttpError(400, "Sumber input tidak didukung");
}

export {
  createPurchaseDraft,
  createVoicePurchaseDraft,
  getPurchaseDraftMasterOptions,
  listPurchaseDrafts,
  getPurchaseDraft,
  updatePurchaseDraft,
  resolvePurchaseDraftItem,
  cancelPurchaseDraft,
  confirmPurchaseDraft,
};

export async function listConfirmedPurchases(filters) {
  const { items, totalItems } = await findAllPurchases(filters);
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

export async function getPurchaseDetail(id) {
  const purchase = await findPurchaseByIdWithDetails(id);
  if (!purchase) {
    throw createHttpError(404, "Data pembelian tidak ditemukan");
  }
  return purchase;
}
