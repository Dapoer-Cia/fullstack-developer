const DEPLOYED_API_URL = "https://dapoer-cia-backend.vercel.app/api/v1";

const rawApiBaseUrl =
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  (process.env.NODE_ENV === "production"
    ? DEPLOYED_API_URL
    : "http://localhost:5000/api/v1");

export const API_BASE_URL = rawApiBaseUrl.replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(
    message,
    { status = 0, details = null, data = null, isNetworkError = false } = {}
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
    this.data = data;
    this.isNetworkError = isNetworkError;
  }
}

export function formatApiError(error, fallback = "Terjadi kesalahan pada permintaan ke server.") {
  if (!error) return fallback;
  const baseMessage = error.message || fallback;
  if (Array.isArray(error.details) && error.details.length > 0) {
    const detailText = error.details
      .map((item) => {
        if (typeof item === "string") return item;
        if (item?.field && item?.message) return `${item.field}: ${item.message}`;
        return item?.message || "";
      })
      .filter(Boolean)
      .slice(0, 3)
      .join("; ");
    if (detailText) {
      return `${baseMessage} (${detailText})`;
    }
  }
  return baseMessage;
}

function buildUrl(path, query) {
  if (!API_BASE_URL) {
    throw new ApiError(
      "Konfigurasi NEXT_PUBLIC_API_URL belum diatur untuk environment production.",
      {
        status: 0,
        isNetworkError: true,
      }
    );
  }
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = new URL(`${API_BASE_URL}${normalizedPath}`);

  if (query && typeof query === "object") {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, String(value));
      }
    }
  }

  return url.toString();
}

export async function apiRequest(
  path,
  {
    method = "GET",
    query,
    body,
    headers = {},
    signal,
    suppressUnauthorizedEvent = false,
  } = {}
) {
  const url = buildUrl(path, query);
  const requestHeaders = {
    Accept: "application/json",
    ...headers,
  };

  let requestBody;
  if (body !== undefined) {
    if (
      typeof FormData !== "undefined" &&
      (body instanceof FormData || body instanceof Blob)
    ) {
      requestBody = body;
    } else {
      requestHeaders["Content-Type"] = "application/json";
      requestBody = JSON.stringify(body);
    }
  }

  let response;
  try {
    response = await fetch(url, {
      method,
      headers: requestHeaders,
      body: requestBody,
      credentials: "include",
      cache: "no-store",
      signal,
    });
  } catch (networkError) {
    if (networkError?.name === "AbortError") {
      throw networkError;
    }
    throw new ApiError(
      "Tidak dapat terhubung ke server backend. Pastikan server berjalan.",
      {
        status: 0,
        isNetworkError: true,
      }
    );
  }

  const contentType = response.headers.get("content-type") || "";
  let payload = null;
  if (contentType.includes("application/json")) {
    payload = await response.json().catch(() => null);
  } else {
    const text = await response.text().catch(() => "");
    payload = text ? { message: text } : null;
  }

  if (!response.ok || payload?.success === false) {
    if (
      response.status === 401 &&
      !suppressUnauthorizedEvent &&
      typeof window !== "undefined"
    ) {
      window.dispatchEvent(new CustomEvent("dc:unauthorized"));
    }

    const message =
      payload?.message ||
      (response.status === 401
        ? "Sesi login telah berakhir. Silakan masuk kembali."
        : response.status === 403
        ? "Akses ditolak oleh server."
        : `Permintaan gagal diproses (HTTP ${response.status}).`);

    throw new ApiError(message, {
      status: response.status,
      details: payload?.errors || null,
      data: payload,
    });
  }

  return payload;
}

const INDONESIAN_MONTHS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

export function getCurrentYearMonth() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function formatYearMonthLabel(yearMonth) {
  if (!yearMonth || yearMonth === "all") return "Semua periode";
  const [yearStr, monthStr] = String(yearMonth).split("-");
  const monthIdx = Number(monthStr) - 1;
  if (!yearStr || monthIdx < 0 || monthIdx > 11) return String(yearMonth);
  return `${INDONESIAN_MONTHS[monthIdx]} ${yearStr}`;
}

export function getRecentMonthOptions(count = 12) {
  const now = new Date();
  const options = [];
  for (let offset = 0; offset < count; offset += 1) {
    const dt = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const ym = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
    options.push({
      value: ym,
      label: formatYearMonthLabel(ym),
    });
  }
  return options;
}

export function yearMonthToDateRange(yearMonth) {
  if (!yearMonth || yearMonth === "all") {
    return {};
  }
  const [yearStr, monthStr] = String(yearMonth).split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  if (!Number.isInteger(year) || !Number.isInteger(month)) {
    return {};
  }
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const mm = String(month).padStart(2, "0");
  const dd = String(lastDay).padStart(2, "0");
  return {
    tanggal_dari: `${year}-${mm}-01`,
    tanggal_sampai: `${year}-${mm}-${dd}`,
  };
}

export function formatShortIndonesianDate(isoDate) {
  if (!isoDate) return "-";
  const str = String(isoDate).slice(0, 10);
  const [yearStr, monthStr, dayStr] = str.split("-");
  const monthIdx = Number(monthStr) - 1;
  if (!yearStr || monthIdx < 0 || monthIdx > 11 || !dayStr) return str;
  const shortMonth = INDONESIAN_MONTHS[monthIdx].slice(0, 3);
  return `${Number(dayStr)} ${shortMonth} ${yearStr}`;
}

export function formatRupiah(value) {
  const num = Number(value ?? 0);
  const safe = Number.isFinite(num) ? Math.round(num) : 0;
  if (safe < 0) {
    return `-Rp ${Math.abs(safe).toLocaleString("id-ID")}`;
  }
  return `Rp ${safe.toLocaleString("id-ID")}`;
}

export const healthApi = {
  check: () => apiRequest("/health", { suppressUnauthorizedEvent: true }),
  checkDb: () => apiRequest("/health/db", { suppressUnauthorizedEvent: true }),
};

export const authApi = {
  login: ({ email, password }) =>
    apiRequest("/auth/login", {
      method: "POST",
      body: { email, password },
      suppressUnauthorizedEvent: true,
    }),
  me: () =>
    apiRequest("/auth/me", {
      suppressUnauthorizedEvent: true,
    }),
  logout: () =>
    apiRequest("/auth/logout", {
      method: "POST",
      suppressUnauthorizedEvent: true,
    }),
};

export const dashboardApi = {
  summary: (query) => apiRequest("/dashboard/summary", { query }),
  charts: (query) => apiRequest("/dashboard/charts", { query }),
  recentTransactions: (query) =>
    apiRequest("/dashboard/recent-transactions", { query }),
};

export const satuanApi = {
  list: (query) => apiRequest("/satuan", { query }),
  detail: (id) => apiRequest(`/satuan/${id}`),
  create: (body) => apiRequest("/satuan", { method: "POST", body }),
  update: (id, body) => apiRequest(`/satuan/${id}`, { method: "PATCH", body }),
  remove: (id) => apiRequest(`/satuan/${id}`, { method: "DELETE" }),
};

export const bahanBakuApi = {
  list: (query) => apiRequest("/bahan-baku", { query }),
  detail: (id) => apiRequest(`/bahan-baku/${id}`),
  create: (body) => apiRequest("/bahan-baku", { method: "POST", body }),
  update: (id, body) =>
    apiRequest(`/bahan-baku/${id}`, { method: "PATCH", body }),
  activate: (id) =>
    apiRequest(`/bahan-baku/${id}/activate`, { method: "PATCH" }),
  deactivate: (id) =>
    apiRequest(`/bahan-baku/${id}/deactivate`, { method: "PATCH" }),
  remove: (id, query) =>
    apiRequest(`/bahan-baku/${id}`, { method: "DELETE", query }),
};

export const produkApi = {
  list: (query) => apiRequest("/produk", { query }),
  detail: (id) => apiRequest(`/produk/${id}`),
  create: (body) => apiRequest("/produk", { method: "POST", body }),
  update: (id, body) => apiRequest(`/produk/${id}`, { method: "PATCH", body }),
  activate: (id) => apiRequest(`/produk/${id}/activate`, { method: "PATCH" }),
  deactivate: (id) =>
    apiRequest(`/produk/${id}/deactivate`, { method: "PATCH" }),
  remove: (id, query) =>
    apiRequest(`/produk/${id}`, { method: "DELETE", query }),
};

export const resepApi = {
  list: (query) => apiRequest("/resep", { query }),
  detail: (id) => apiRequest(`/resep/${id}`),
  create: (body) => apiRequest("/resep", { method: "POST", body }),
  update: (id, body) => apiRequest(`/resep/${id}`, { method: "PATCH", body }),
  activate: (id) => apiRequest(`/resep/${id}/activate`, { method: "PATCH" }),
  deactivate: (id) =>
    apiRequest(`/resep/${id}/deactivate`, { method: "PATCH" }),
  remove: (id, query) =>
    apiRequest(`/resep/${id}`, { method: "DELETE", query }),
  listKomposisi: (id) => apiRequest(`/resep/${id}/komposisi`),
  addKomposisi: (id, body) =>
    apiRequest(`/resep/${id}/komposisi`, { method: "POST", body }),
  replaceKomposisi: (id, body) =>
    apiRequest(`/resep/${id}/komposisi`, { method: "PUT", body }),
  updateKomposisi: (id, detailId, body) =>
    apiRequest(`/resep/${id}/komposisi/${detailId}`, { method: "PATCH", body }),
  deleteKomposisi: (id, detailId) =>
    apiRequest(`/resep/${id}/komposisi/${detailId}`, { method: "DELETE" }),
};

export const pembelianApi = {
  listDrafts: (query) => apiRequest("/pembelian/draft", { query }),
  createDraft: (body) =>
    apiRequest("/pembelian/draft", { method: "POST", body }),
  createVoiceDraft: (file, { filename, contentType, query } = {}) =>
    apiRequest("/pembelian/draft/voice", {
      method: "POST",
      query,
      body: file,
      headers: {
        ...(contentType ? { "Content-Type": contentType } : {}),
        ...(filename ? { "x-audio-filename": encodeURIComponent(filename) } : {}),
      },
    }),
  getDraftMasterOptions: () => apiRequest("/pembelian/draft/master-options"),
  getDraft: (id) => apiRequest(`/pembelian/draft/${id}`),
  updateDraft: (id, body) =>
    apiRequest(`/pembelian/draft/${id}`, { method: "PATCH", body }),
  resolveDraftItem: (id, body) =>
    apiRequest(`/pembelian/draft/${id}/resolve-item`, {
      method: "POST",
      body,
    }),
  cancelDraft: (id) =>
    apiRequest(`/pembelian/draft/${id}`, { method: "DELETE" }),
  confirmDraft: (id) =>
    apiRequest(`/pembelian/draft/${id}/confirm`, { method: "POST" }),
  list: (query) => apiRequest("/pembelian", { query }),
  detail: (id) => apiRequest(`/pembelian/${id}`),
};

export const estimasiApi = {
  list: (query) => apiRequest("/estimasi-produksi", { query }),
  detail: (id) => apiRequest(`/estimasi-produksi/${id}`),
  create: (body) =>
    apiRequest("/estimasi-produksi", { method: "POST", body }),
  update: (id, body) =>
    apiRequest(`/estimasi-produksi/${id}`, { method: "PATCH", body }),
  cancel: (id) =>
    apiRequest(`/estimasi-produksi/${id}/cancel`, { method: "PATCH" }),
};

export const batchApi = {
  list: (query) => apiRequest("/batch-produksi", { query }),
  detail: (id) => apiRequest(`/batch-produksi/${id}`),
  create: (body) => apiRequest("/batch-produksi", { method: "POST", body }),
  update: (id, body) =>
    apiRequest(`/batch-produksi/${id}`, { method: "PATCH", body }),
  start: (id) =>
    apiRequest(`/batch-produksi/${id}/start`, { method: "PATCH" }),
  complete: (id, body) =>
    apiRequest(`/batch-produksi/${id}/complete`, { method: "PATCH", body }),
  cancel: (id) =>
    apiRequest(`/batch-produksi/${id}/cancel`, { method: "PATCH" }),
};

export const persediaanApi = {
  list: (query) => apiRequest("/persediaan", { query }),
  detailBahan: (bahanId, query) =>
    apiRequest(`/persediaan/${bahanId}`, { query }),
  listMutasi: (query) => apiRequest("/persediaan/mutasi", { query }),
  detailMutasi: (id) => apiRequest(`/persediaan/mutasi/${id}`),
  adjust: (body) =>
    apiRequest("/persediaan/penyesuaian", { method: "POST", body }),
};

export const penjualanApi = {
  list: (query) => apiRequest("/penjualan", { query }),
  stokProduk: (query) => apiRequest("/penjualan/stok-produk", { query }),
  detail: (id) => apiRequest(`/penjualan/${id}`),
  create: (body) => apiRequest("/penjualan", { method: "POST", body }),
  createPublic: (body) =>
    apiRequest("/penjualan/public", {
      method: "POST",
      body,
      suppressUnauthorizedEvent: true,
    }),
  update: (id, body) =>
    apiRequest(`/penjualan/${id}`, { method: "PATCH", body }),
  updateStatus: (id, body) =>
    apiRequest(`/penjualan/${id}/status`, { method: "PATCH", body }),
  cancel: (id, body) =>
    apiRequest(`/penjualan/${id}/cancel`, { method: "PATCH", body }),
};

export const biayaApi = {
  list: (query) => apiRequest("/biaya-operasional", { query }),
  kategori: () => apiRequest("/biaya-operasional/kategori"),
  detail: (id) => apiRequest(`/biaya-operasional/${id}`),
  create: (body) => apiRequest("/biaya-operasional", { method: "POST", body }),
  update: (id, body) =>
    apiRequest(`/biaya-operasional/${id}`, { method: "PATCH", body }),
  cancel: (id) =>
    apiRequest(`/biaya-operasional/${id}/cancel`, { method: "PATCH" }),
};

export const laporanApi = {
  penjualan: (query) => apiRequest("/laporan/penjualan", { query }),
  pembelian: (query) => apiRequest("/laporan/pembelian", { query }),
  biayaOperasional: (query) =>
    apiRequest("/laporan/biaya-operasional", { query }),
  pengeluaran: (query) => apiRequest("/laporan/pengeluaran", { query }),
  labaRugi: (query) => apiRequest("/laporan/laba-rugi", { query }),
  produkTerjual: (query) => apiRequest("/laporan/produk-terjual", { query }),
};
