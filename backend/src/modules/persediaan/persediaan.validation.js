import { z } from "zod";

const MAX_QUANTITY = 9999999999.9999;
const MAX_UNIT_COST = 99999999999.9999;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const ALL_JENIS_MUTASI = [
  "masuk_pembelian",
  "keluar_produksi",
  "penyesuaian_masuk",
  "penyesuaian_keluar",
  "rusak_kadaluarsa",
];

const ADJUSTMENT_JENIS_MUTASI = [
  "penyesuaian_masuk",
  "penyesuaian_keluar",
  "rusak_kadaluarsa",
];

function createDecimalSchema(fieldName, { allowZero, max, decimals }) {
  return z.union([z.number(), z.string()]).transform((raw, ctx) => {
    if (
      raw === "" ||
      raw === null ||
      raw === undefined ||
      typeof raw === "boolean"
    ) {
      ctx.addIssue({
        code: "custom",
        message: `${fieldName} harus berupa angka yang valid`,
      });
      return z.NEVER;
    }

    const str = typeof raw === "string" ? raw.trim() : String(raw);
    if (!/^-?\d+(\.\d+)?$/.test(str)) {
      ctx.addIssue({
        code: "custom",
        message: `${fieldName} harus berupa angka desimal yang valid`,
      });
      return z.NEVER;
    }

    const num = Number(str);
    if (!Number.isFinite(num) || (allowZero ? num < 0 : num <= 0)) {
      ctx.addIssue({
        code: "custom",
        message: allowZero
          ? `${fieldName} tidak boleh negatif`
          : `${fieldName} harus lebih besar dari 0`,
      });
      return z.NEVER;
    }

    if (num > max) {
      ctx.addIssue({
        code: "custom",
        message: `${fieldName} melebihi batas maksimum`,
      });
      return z.NEVER;
    }

    return Number(num.toFixed(decimals));
  });
}

const uuidSchema = z.uuid("ID harus berupa UUID yang valid");

const dateStringSchema = z
  .string()
  .trim()
  .regex(ISO_DATE_REGEX, "Format tanggal harus YYYY-MM-DD")
  .refine((val) => !Number.isNaN(Date.parse(`${val}T00:00:00Z`)), {
    message: "Tanggal tidak valid",
  });

const listPersediaanQuerySchema = z.object({
  search: z.string().trim().max(150).optional(),
  aktif: z
    .enum(["true", "false"])
    .transform((val) => val === "true")
    .optional(),
  page: z.preprocess(
    (val) => (val === undefined || val === "" ? 1 : Number(val)),
    z.number().int().min(1)
  ),
  limit: z.preprocess(
    (val) => (val === undefined || val === "" ? 20 : Number(val)),
    z.number().int().min(1).max(100)
  ),
});

const detailPersediaanQuerySchema = z.object({
  page: z.preprocess(
    (val) => (val === undefined || val === "" ? 1 : Number(val)),
    z.number().int().min(1)
  ),
  limit: z.preprocess(
    (val) => (val === undefined || val === "" ? 20 : Number(val)),
    z.number().int().min(1).max(100)
  ),
});

const listMutasiQuerySchema = z.object({
  bahan_baku_id: z.uuid("bahan_baku_id harus berupa UUID yang valid").optional(),
  jenis_mutasi: z.enum(ALL_JENIS_MUTASI).optional(),
  tanggal_dari: dateStringSchema.optional(),
  tanggal_sampai: dateStringSchema.optional(),
  page: z.preprocess(
    (val) => (val === undefined || val === "" ? 1 : Number(val)),
    z.number().int().min(1)
  ),
  limit: z.preprocess(
    (val) => (val === undefined || val === "" ? 20 : Number(val)),
    z.number().int().min(1).max(100)
  ),
});

const createAdjustmentBodySchema = z.object({
  bahan_baku_id: z.uuid({
    error: "bahan_baku_id wajib berupa UUID yang valid",
  }),
  jenis_mutasi: z.enum(ADJUSTMENT_JENIS_MUTASI, {
    error:
      "jenis_mutasi penyesuaian harus salah satu dari penyesuaian_masuk, penyesuaian_keluar, atau rusak_kadaluarsa",
  }),
  jumlah: createDecimalSchema("jumlah", {
    allowZero: false,
    max: MAX_QUANTITY,
    decimals: 4,
  }),
  biaya_satuan: createDecimalSchema("biaya_satuan", {
    allowZero: true,
    max: MAX_UNIT_COST,
    decimals: 4,
  }).optional(),
  keterangan: z
    .string({ error: "keterangan alasan penyesuaian wajib diisi" })
    .trim()
    .min(3, "keterangan minimal 3 karakter")
    .max(2000, "keterangan maksimal 2000 karakter"),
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

export function validatePersediaanUuid(id, label = "ID") {
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) {
    throwValidationError(`${label} tidak valid`, parsed.error);
  }
  return parsed.data;
}

export function validateListPersediaanQuery(query) {
  const parsed = listPersediaanQuerySchema.safeParse(query ?? {});
  if (!parsed.success) {
    throwValidationError("Parameter filter persediaan tidak valid", parsed.error);
  }
  return parsed.data;
}

export function validateDetailPersediaanQuery(query) {
  const parsed = detailPersediaanQuerySchema.safeParse(query ?? {});
  if (!parsed.success) {
    throwValidationError("Parameter paginasi mutasi tidak valid", parsed.error);
  }
  return parsed.data;
}

export function validateListMutasiQuery(query) {
  const parsed = listMutasiQuerySchema.safeParse(query ?? {});
  if (!parsed.success) {
    throwValidationError("Parameter filter mutasi persediaan tidak valid", parsed.error);
  }
  return parsed.data;
}

export function validateCreateAdjustmentBody(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const error = new Error("Invalid request body");
    error.statusCode = 400;
    error.publicMessage = "Request body harus berupa objek JSON";
    throw error;
  }

  const parsed = createAdjustmentBodySchema.safeParse(body);
  if (!parsed.success) {
    throwValidationError("Input penyesuaian stok tidak valid", parsed.error);
  }
  return parsed.data;
}
