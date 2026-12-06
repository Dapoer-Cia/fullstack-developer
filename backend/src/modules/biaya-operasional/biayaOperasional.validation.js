import { z } from "zod";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MAX_EXPENSE_AMOUNT = 999999999999.99;
const uuidSchema = z.uuid("ID harus berupa UUID yang valid");

export const KATEGORI_BIAYA_OPERASIONAL = [
  "kemasan",
  "operasional",
  "transportasi",
  "listrik_air",
  "tenaga_kerja",
  "pemasaran",
  "perawatan_peralatan",
  "lainnya",
];

export const KATEGORI_BIAYA_LABELS = {
  kemasan: "Kemasan & Label",
  operasional: "Operasional Dapur & Gas",
  transportasi: "Transportasi & Pengiriman",
  listrik_air: "Listrik dan Air",
  tenaga_kerja: "Tenaga Kerja",
  pemasaran: "Pemasaran & Promosi",
  perawatan_peralatan: "Perawatan & Peralatan",
  lainnya: "Lainnya",
};

export const METODE_PEMBAYARAN_BIAYA = ["tunai", "transfer", "qris", "lainnya"];

const dateStringSchema = z
  .string()
  .trim()
  .regex(ISO_DATE_REGEX, "Format tanggal harus YYYY-MM-DD")
  .refine((val) => {
    const [y, m, d] = val.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return (
      dt.getUTCFullYear() === y &&
      dt.getUTCMonth() === m - 1 &&
      dt.getUTCDate() === d
    );
  }, {
    message: "Tanggal kalender tidak valid",
  });

function createPositiveCurrencySchema(fieldName) {
  return z.union([z.number(), z.string()]).transform((raw, ctx) => {
    if (
      raw === "" ||
      raw === null ||
      raw === undefined ||
      typeof raw === "boolean"
    ) {
      ctx.addIssue({
        code: "custom",
        message: `${fieldName} wajib berupa nominal angka positif`,
      });
      return z.NEVER;
    }

    const str = typeof raw === "string" ? raw.trim() : String(raw);
    if (!/^-?\d+(\.\d+)?$/.test(str)) {
      ctx.addIssue({
        code: "custom",
        message: `${fieldName} harus berupa nominal angka yang valid`,
      });
      return z.NEVER;
    }

    const num = Number(str);
    if (!Number.isFinite(num) || num <= 0) {
      ctx.addIssue({
        code: "custom",
        message: `${fieldName} harus lebih besar dari 0`,
      });
      return z.NEVER;
    }

    if (num > MAX_EXPENSE_AMOUNT) {
      ctx.addIssue({
        code: "custom",
        message: `${fieldName} melebihi batas maksimum`,
      });
      return z.NEVER;
    }

    return Math.round((num + Number.EPSILON) * 100) / 100;
  });
}

const kategoriSchema = z.string({ error: "kategori wajib diisi" }).trim().transform((val, ctx) => {
  const normalized = val.toLowerCase();
  if (normalized === "bahan_baku" || normalized === "bahan baku") {
    ctx.addIssue({
      code: "custom",
      message:
        "Pembelian bahan baku harus dicatat melalui modul Pembelian (/api/v1/pembelian) agar stok persediaan tercatat dan tidak terjadi double counting",
    });
    return z.NEVER;
  }

  if (!KATEGORI_BIAYA_OPERASIONAL.includes(normalized)) {
    ctx.addIssue({
      code: "custom",
      message: `Kategori tidak valid. Gunakan salah satu dari: ${KATEGORI_BIAYA_OPERASIONAL.join(", ")}`,
    });
    return z.NEVER;
  }

  return normalized;
});

const listBiayaQuerySchema = z
  .object({
    kategori: kategoriSchema.optional(),
    status: z.enum(["aktif", "dibatalkan"]).optional(),
    batch_produksi_id: z
      .uuid("batch_produksi_id harus berupa UUID yang valid")
      .optional(),
    tanggal_dari: dateStringSchema.optional(),
    tanggal_sampai: dateStringSchema.optional(),
    search: z.string().trim().max(150).optional(),
    sort_by: z
      .enum(["tanggal_biaya", "jumlah_biaya", "kategori", "dibuat_pada"])
      .optional()
      .default("tanggal_biaya"),
    sort_order: z.enum(["asc", "desc"]).optional().default("desc"),
    page: z.preprocess(
      (val) => (val === undefined || val === "" ? 1 : Number(val)),
      z.number().int().min(1)
    ),
    limit: z.preprocess(
      (val) => (val === undefined || val === "" ? 20 : Number(val)),
      z.number().int().min(1).max(100)
    ),
  })
  .refine(
    (q) =>
      !q.tanggal_dari ||
      !q.tanggal_sampai ||
      q.tanggal_dari <= q.tanggal_sampai,
    {
      path: ["tanggal_sampai"],
      message: "tanggal_sampai harus sama dengan atau setelah tanggal_dari",
    }
  );

const createBiayaSchema = z.object({
  kategori: kategoriSchema,
  keterangan: z
    .string({ error: "keterangan deskripsi biaya wajib diisi" })
    .trim()
    .min(3, "keterangan minimal 3 karakter")
    .max(1000, "keterangan maksimal 1000 karakter"),
  jumlah_biaya: createPositiveCurrencySchema("jumlah_biaya"),
  tanggal_biaya: dateStringSchema.optional(),
  batch_produksi_id: z
    .uuid("batch_produksi_id harus berupa UUID yang valid")
    .nullable()
    .optional(),
  metode_pembayaran: z.enum(METODE_PEMBAYARAN_BIAYA).nullable().optional(),
  catatan: z.string().trim().max(2000).nullable().optional(),
});

const updateBiayaSchema = z
  .object({
    kategori: kategoriSchema.optional(),
    keterangan: z
      .string()
      .trim()
      .min(3, "keterangan minimal 3 karakter")
      .max(1000, "keterangan maksimal 1000 karakter")
      .optional(),
    jumlah_biaya: createPositiveCurrencySchema("jumlah_biaya").optional(),
    tanggal_biaya: dateStringSchema.optional(),
    batch_produksi_id: z
      .uuid("batch_produksi_id harus berupa UUID yang valid")
      .nullable()
      .optional(),
    metode_pembayaran: z.enum(METODE_PEMBAYARAN_BIAYA).nullable().optional(),
    catatan: z.string().trim().max(2000).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Minimal satu field perubahan biaya operasional harus dikirimkan",
  });

const cancelBiayaSchema = z.object({
  alasan_pembatalan: z.string().trim().max(1000).nullable().optional(),
});

function throwValidationError(message, parsedError) {
  const error = new Error(message);
  error.statusCode = 400;
  error.publicMessage = message;
  error.details = parsedError.issues.map((issue) => ({
    field: issue.path.join(".") || "input",
    message: issue.message,
  }));
  throw error;
}

function assertPlainObjectBody(body, { allowUndefined = false } = {}) {
  if (allowUndefined && (body === undefined || body === null)) {
    return {};
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const error = new Error("Invalid request body");
    error.statusCode = 400;
    error.publicMessage = "Request body harus berupa objek JSON";
    throw error;
  }

  return body;
}

function normalizeExpenseBodyAliases(rawBody) {
  const normalized = { ...rawBody };
  if (normalized.keterangan === undefined && normalized.deskripsi !== undefined) {
    normalized.keterangan = normalized.deskripsi;
  }
  if (normalized.jumlah_biaya === undefined && normalized.nominal !== undefined) {
    normalized.jumlah_biaya = normalized.nominal;
  }
  if (
    normalized.tanggal_biaya === undefined &&
    normalized.tanggal_transaksi !== undefined
  ) {
    normalized.tanggal_biaya = normalized.tanggal_transaksi;
  }
  return normalized;
}

export function validateBiayaUuid(id, label = "ID biaya operasional") {
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) {
    throwValidationError(`${label} tidak valid`, parsed.error);
  }
  return parsed.data;
}

export function validateListBiayaQuery(query) {
  const parsed = listBiayaQuerySchema.safeParse(query ?? {});
  if (!parsed.success) {
    throwValidationError(
      "Parameter filter biaya operasional tidak valid",
      parsed.error
    );
  }
  return parsed.data;
}

export function validateCreateBiayaBody(body) {
  const rawBody = assertPlainObjectBody(body);

  if (rawBody.status !== undefined) {
    const error = new Error("Direct status assignment is not allowed");
    error.statusCode = 400;
    error.publicMessage =
      "Status biaya operasional ditetapkan otomatis oleh sistem";
    throw error;
  }

  const normalized = normalizeExpenseBodyAliases(rawBody);
  const parsed = createBiayaSchema.safeParse(normalized);
  if (!parsed.success) {
    throwValidationError("Input biaya operasional tidak valid", parsed.error);
  }
  return parsed.data;
}

export function validateUpdateBiayaBody(body) {
  const rawBody = assertPlainObjectBody(body);

  if (rawBody.status !== undefined) {
    const error = new Error("Direct status update is not allowed");
    error.statusCode = 400;
    error.publicMessage =
      "Pembatalan biaya operasional hanya dapat dilakukan melalui endpoint /cancel";
    throw error;
  }

  const normalized = normalizeExpenseBodyAliases(rawBody);
  const parsed = updateBiayaSchema.safeParse(normalized);
  if (!parsed.success) {
    throwValidationError(
      "Input perubahan biaya operasional tidak valid",
      parsed.error
    );
  }
  return parsed.data;
}

export function validateCancelBiayaBody(body) {
  const rawBody = assertPlainObjectBody(body, { allowUndefined: true });
  const parsed = cancelBiayaSchema.safeParse(rawBody);
  if (!parsed.success) {
    throwValidationError(
      "Input pembatalan biaya operasional tidak valid",
      parsed.error
    );
  }
  return parsed.data;
}
