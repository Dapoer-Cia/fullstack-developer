import { z } from "zod";

const MAX_HASIL_PRODUKSI = 9999999999.99;
const MAX_JUMLAH_KOMPOSISI = 9999999999.9999;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function createPositiveNumericSchema(fieldName, { max, decimals }) {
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
    if (!Number.isFinite(num) || num <= 0) {
      ctx.addIssue({
        code: "custom",
        message: `${fieldName} harus lebih besar dari 0`,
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

const dateStringSchema = z
  .string()
  .trim()
  .regex(ISO_DATE_REGEX, "Format tanggal harus YYYY-MM-DD")
  .refine((val) => !Number.isNaN(Date.parse(`${val}T00:00:00Z`)), {
    message: "Tanggal tidak valid",
  });

const komposisiItemInputSchema = z.object({
  bahan_baku_id: z.uuid({
    error: "bahan_baku_id wajib berupa UUID yang valid",
  }),
  satuan_id: z.uuid("satuan_id harus berupa UUID yang valid").optional(),
  satuan: z
    .string()
    .trim()
    .min(1, "satuan tidak boleh kosong")
    .max(50, "satuan maksimal 50 karakter")
    .optional(),
  jumlah: createPositiveNumericSchema("jumlah", {
    max: MAX_JUMLAH_KOMPOSISI,
    decimals: 4,
  }),
});

const listResepQuerySchema = z.object({
  produk_id: z.uuid("produk_id harus berupa UUID yang valid").optional(),
  aktif: z
    .enum(["true", "false"])
    .transform((val) => val === "true")
    .optional(),
  search: z
    .string()
    .trim()
    .max(150, "Kata kunci pencarian maksimal 150 karakter")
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

const createResepBodySchema = z.object({
  produk_id: z.uuid({ error: "produk_id wajib berupa UUID yang valid" }),
  versi: z.preprocess(
    (val) => (val === undefined ? 1 : val),
    z
      .number({ error: "versi harus berupa bilangan bulat positif" })
      .int("versi harus berupa bilangan bulat")
      .min(1, "versi minimal 1")
  ),
  hasil_produksi: createPositiveNumericSchema("hasil_produksi", {
    max: MAX_HASIL_PRODUKSI,
    decimals: 2,
  }),
  berlaku_mulai: dateStringSchema.optional(),
  catatan: z
    .string()
    .trim()
    .max(5000, "catatan maksimal 5000 karakter")
    .nullable()
    .optional(),
  aktif: z.boolean().optional().default(true),
  komposisi: z
    .array(komposisiItemInputSchema)
    .max(100, "Komposisi maksimal 100 bahan baku")
    .optional(),
});

const updateResepBodySchema = z
  .object({
    produk_id: z.uuid("produk_id harus berupa UUID yang valid").optional(),
    versi: z
      .number({ error: "versi harus berupa bilangan bulat positif" })
      .int("versi harus berupa bilangan bulat")
      .min(1, "versi minimal 1")
      .optional(),
    hasil_produksi: createPositiveNumericSchema("hasil_produksi", {
      max: MAX_HASIL_PRODUKSI,
      decimals: 2,
    }).optional(),
    berlaku_mulai: dateStringSchema.optional(),
    catatan: z
      .string()
      .trim()
      .max(5000, "catatan maksimal 5000 karakter")
      .nullable()
      .optional(),
    aktif: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Minimal satu field perubahan resep harus dikirimkan",
  });

const addKomposisiBodySchema = z.union([
  komposisiItemInputSchema,
  z.object({
    items: z
      .array(komposisiItemInputSchema)
      .min(1, "Minimal 1 bahan baku harus dikirimkan")
      .max(100, "Maksimal 100 bahan baku dalam satu operasi"),
  }),
]);

const replaceKomposisiBodySchema = z.object({
  items: z
    .array(komposisiItemInputSchema)
    .min(1, "Komposisi resep minimal terdiri dari 1 bahan baku")
    .max(100, "Maksimal 100 bahan baku dalam satu resep"),
});

const updateKomposisiDetailBodySchema = z
  .object({
    bahan_baku_id: z
      .uuid("bahan_baku_id harus berupa UUID yang valid")
      .optional(),
    satuan_id: z.uuid("satuan_id harus berupa UUID yang valid").optional(),
    satuan: z
      .string()
      .trim()
      .min(1, "satuan tidak boleh kosong")
      .max(50, "satuan maksimal 50 karakter")
      .optional(),
    jumlah: createPositiveNumericSchema("jumlah", {
      max: MAX_JUMLAH_KOMPOSISI,
      decimals: 4,
    }).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Minimal satu field perubahan komposisi harus dikirimkan",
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

function ensureJsonObject(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const error = new Error("Invalid request body");
    error.statusCode = 400;
    error.publicMessage = "Request body harus berupa objek JSON";
    throw error;
  }
}

export function validateUuid(id, label = "ID") {
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) {
    throwValidationError(`${label} tidak valid`, parsed.error);
  }
  return parsed.data;
}

export function validateListResepQuery(query) {
  const parsed = listResepQuerySchema.safeParse(query ?? {});
  if (!parsed.success) {
    throwValidationError("Parameter pencarian resep tidak valid", parsed.error);
  }
  return parsed.data;
}

export function validateCreateResep(body) {
  ensureJsonObject(body);
  const parsed = createResepBodySchema.safeParse(body);
  if (!parsed.success) {
    throwValidationError("Input pembuatan resep tidak valid", parsed.error);
  }
  return parsed.data;
}

export function validateUpdateResep(body) {
  ensureJsonObject(body);
  const parsed = updateResepBodySchema.safeParse(body);
  if (!parsed.success) {
    throwValidationError("Input perubahan resep tidak valid", parsed.error);
  }
  return parsed.data;
}

export function validateAddKomposisi(body) {
  ensureJsonObject(body);
  const parsed = addKomposisiBodySchema.safeParse(body);
  if (!parsed.success) {
    throwValidationError("Input komposisi resep tidak valid", parsed.error);
  }
  return "items" in parsed.data ? parsed.data.items : [parsed.data];
}

export function validateReplaceKomposisi(body) {
  ensureJsonObject(body);
  const parsed = replaceKomposisiBodySchema.safeParse(body);
  if (!parsed.success) {
    throwValidationError("Input penggantian komposisi resep tidak valid", parsed.error);
  }
  return parsed.data.items;
}

export function validateUpdateKomposisiDetail(body) {
  ensureJsonObject(body);
  const parsed = updateKomposisiDetailBodySchema.safeParse(body);
  if (!parsed.success) {
    throwValidationError("Input perubahan detail komposisi tidak valid", parsed.error);
  }
  return parsed.data;
}
