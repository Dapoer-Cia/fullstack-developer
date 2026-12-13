import { z } from "zod";

const MAX_HARGA_REFERENSI = 99999999999.9999;

function parseNumericField(fieldName, { allowZero = true, max, decimals }) {
  return z
    .union([z.number(), z.string()])
    .transform((raw, ctx) => {
      if (raw === "" || raw === null || raw === undefined || typeof raw === "boolean") {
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
      if (!Number.isFinite(num)) {
        ctx.addIssue({
          code: "custom",
          message: `${fieldName} tidak valid`,
        });
        return z.NEVER;
      }

      if (allowZero ? num < 0 : num <= 0) {
        ctx.addIssue({
          code: "custom",
          message: allowZero
            ? `${fieldName} tidak boleh bernilai negatif`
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

      return num.toFixed(decimals);
    });
}

const uuidSchema = z.uuid("ID harus berupa UUID yang valid");

const listQuerySchema = z.object({
  search: z
    .string()
    .trim()
    .max(150, "Kata kunci pencarian maksimal 150 karakter")
    .optional(),
  aktif: z
    .enum(["true", "false"])
    .transform((val) => val === "true")
    .optional(),
  page: z.preprocess(
    (val) => (val === undefined || val === "" ? 1 : Number(val)),
    z.number().int().min(1, "Halaman minimal 1")
  ),
  limit: z.preprocess(
    (val) => (val === undefined || val === "" ? 20 : Number(val)),
    z.number().int().min(1).max(100, "Batas per halaman maksimal 100")
  ),
});

const createBodySchema = z.object({
  nama_bahan: z
    .string({ error: "Nama bahan wajib diisi" })
    .trim()
    .min(1, "Nama bahan wajib diisi")
    .max(150, "Nama bahan maksimal 150 karakter"),
  satuan_dasar: z
    .string({ error: "Satuan dasar wajib diisi" })
    .trim()
    .min(1, "Satuan dasar wajib diisi")
    .max(50, "Satuan dasar maksimal 50 karakter"),
  simbol_satuan_dasar: z
    .string()
    .trim()
    .min(1)
    .max(20, "Simbol satuan maksimal 20 karakter")
    .optional(),
  harga_referensi: z.preprocess(
    (val) => (val === undefined ? 0 : val),
    parseNumericField("harga_referensi", {
      allowZero: true,
      max: MAX_HARGA_REFERENSI,
      decimals: 4,
    })
  ),
  aktif: z.boolean().optional().default(true),
});

const updateBodySchema = z
  .object({
    nama_bahan: z
      .string()
      .trim()
      .min(1, "Nama bahan tidak boleh kosong")
      .max(150, "Nama bahan maksimal 150 karakter")
      .optional(),
    satuan_dasar: z
      .string()
      .trim()
      .min(1, "Satuan dasar tidak boleh kosong")
      .max(50, "Satuan dasar maksimal 50 karakter")
      .optional(),
    harga_referensi: parseNumericField("harga_referensi", {
      allowZero: true,
      max: MAX_HARGA_REFERENSI,
      decimals: 4,
    }).optional(),
    aktif: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Minimal satu field perubahan harus dikirimkan",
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

export function validateBahanBakuId(id) {
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) {
    throwValidationError("ID bahan baku tidak valid", parsed.error);
  }
  return parsed.data;
}

export function validateListBahanBakuQuery(query) {
  const parsed = listQuerySchema.safeParse(query ?? {});
  if (!parsed.success) {
    throwValidationError("Parameter pencarian bahan baku tidak valid", parsed.error);
  }
  return parsed.data;
}

export function validateCreateBahanBaku(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const error = new Error("Invalid request body");
    error.statusCode = 400;
    error.publicMessage = "Request body harus berupa objek JSON";
    throw error;
  }

  const parsed = createBodySchema.safeParse(body);
  if (!parsed.success) {
    throwValidationError("Input bahan baku tidak valid", parsed.error);
  }
  return parsed.data;
}

const createAliasBodySchema = z.object({
  nama_alias: z
    .string({ error: "nama_alias wajib diisi" })
    .trim()
    .min(1, "nama_alias tidak boleh kosong")
    .max(150, "nama_alias maksimal 150 karakter"),
});

export function normalizeAliasName(value) {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export function validateAliasId(id) {
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) {
    throwValidationError("ID alias bahan baku tidak valid", parsed.error);
  }
  return parsed.data;
}

export function validateCreateAliasBody(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const error = new Error("Invalid request body");
    error.statusCode = 400;
    error.publicMessage = "Request body harus berupa objek JSON";
    throw error;
  }

  const parsed = createAliasBodySchema.safeParse(body);
  if (!parsed.success) {
    throwValidationError("Input alias bahan baku tidak valid", parsed.error);
  }

  const normalized = normalizeAliasName(parsed.data.nama_alias);
  if (!normalized) {
    const error = new Error("Empty alias");
    error.statusCode = 400;
    error.publicMessage = "nama_alias tidak boleh kosong";
    throw error;
  }

  return {
    nama_alias: parsed.data.nama_alias.replace(/\s+/g, " ").trim(),
    nama_alias_normal: normalized,
  };
}

export function validateUpdateBahanBaku(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const error = new Error("Invalid request body");
    error.statusCode = 400;
    error.publicMessage = "Request body harus berupa objek JSON";
    throw error;
  }

  const parsed = updateBodySchema.safeParse(body);
  if (!parsed.success) {
    throwValidationError("Input perubahan bahan baku tidak valid", parsed.error);
  }
  return parsed.data;
}
