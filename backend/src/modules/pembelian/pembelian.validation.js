import { z } from "zod";

const MAX_MONETARY = 9999999999999.99;
const MAX_QUANTITY = 9999999999.9999;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function createDecimalSchema(fieldName, { allowZero, max }) {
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

    return num;
  });
}

const dateStringSchema = z
  .string()
  .trim()
  .regex(ISO_DATE_REGEX, "Format tanggal harus YYYY-MM-DD")
  .refine((val) => !Number.isNaN(Date.parse(`${val}T00:00:00Z`)), {
    message: "Tanggal tidak valid",
  });

const draftItemInputSchema = z
  .object({
    item_id: z.uuid().optional(),
    bahan_baku_id: z.uuid("bahan_baku_id harus berupa UUID").nullable().optional(),
    nama_bahan: z
      .string()
      .trim()
      .min(1, "nama_bahan tidak boleh kosong")
      .max(200, "nama_bahan maksimal 200 karakter")
      .optional(),
    jumlah: createDecimalSchema("jumlah", {
      allowZero: false,
      max: MAX_QUANTITY,
    }),
    satuan_id: z.uuid("satuan_id harus berupa UUID").nullable().optional(),
    satuan: z
      .string()
      .trim()
      .min(1, "satuan tidak boleh kosong")
      .max(50, "satuan maksimal 50 karakter")
      .optional(),
    harga_satuan: createDecimalSchema("harga_satuan", {
      allowZero: true,
      max: MAX_MONETARY,
    }),
    isi_per_kemasan: createDecimalSchema("isi_per_kemasan", {
      allowZero: false,
      max: MAX_QUANTITY,
    }).optional(),
    satuan_isi: z.string().trim().min(1).max(50).optional(),
  })
  .refine((item) => Boolean(item.bahan_baku_id || item.nama_bahan), {
    message: "Setiap item wajib memiliki nama_bahan atau bahan_baku_id",
    path: ["nama_bahan"],
  })
  .refine((item) => Boolean(item.satuan_id || item.satuan), {
    message: "Setiap item wajib memiliki satuan atau satuan_id",
    path: ["satuan"],
  });

const createDraftBodySchema = z.object({
  sumber_input: z.enum(["web", "telegram"]).optional(),
  metode_input: z.enum(["teks", "suara", "manual"]).optional().default("teks"),
  input_asli: z
    .string({ error: "input_asli wajib diisi" })
    .trim()
    .min(1, "input_asli tidak boleh kosong")
    .max(5000, "input_asli maksimal 5000 karakter"),
  transkrip: z.string().trim().max(5000).nullable().optional(),
  referensi_audio: z.string().trim().max(1000).nullable().optional(),
  tanggal_pembelian: dateStringSchema.optional(),
  nama_pemasok: z.string().trim().max(150).nullable().optional(),
  metode_pembayaran: z.string().trim().max(50).nullable().optional(),
  catatan: z.string().trim().max(2000).nullable().optional(),
  telegram_user_id: z
    .union([z.string(), z.number()])
    .transform((val, ctx) => {
      const str = typeof val === "number" ? String(val) : val.trim();
      if (!str || str.length > 64) {
        ctx.addIssue({
          code: "custom",
          message: "telegram_user_id harus berupa string 1-64 karakter",
        });
        return z.NEVER;
      }
      return str;
    })
    .nullable()
    .optional(),
  items: z
    .array(draftItemInputSchema)
    .min(1, "Daftar items minimal terdiri dari 1 item")
    .max(100, "Daftar items maksimal 100 item")
    .optional(),
});

const updateDraftBodySchema = z
  .object({
    tanggal_pembelian: dateStringSchema.optional(),
    nama_pemasok: z.string().trim().max(150).nullable().optional(),
    metode_pembayaran: z.string().trim().max(50).nullable().optional(),
    catatan: z.string().trim().max(2000).nullable().optional(),
    items: z
      .array(draftItemInputSchema)
      .min(1, "Draft pembelian minimal harus memiliki 1 item")
      .max(100, "Draft pembelian maksimal 100 item")
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Minimal satu perubahan pada draft harus dikirimkan",
  });

const listPurchaseQuerySchema = z.object({
  tanggal_dari: dateStringSchema.optional(),
  tanggal_sampai: dateStringSchema.optional(),
  status: z
    .enum(["menunggu_tinjauan", "terkonfirmasi", "dibatalkan"])
    .optional(),
  search: z.string().trim().max(150).optional(),
  page: z.preprocess(
    (val) => (val === undefined || val === "" ? 1 : Number(val)),
    z.number().int().min(1)
  ),
  limit: z.preprocess(
    (val) => (val === undefined || val === "" ? 20 : Number(val)),
    z.number().int().min(1).max(100)
  ),
});

const uuidParamSchema = z.uuid("ID harus berupa UUID yang valid");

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

export function validateUuidParam(id, label = "ID") {
  const parsed = uuidParamSchema.safeParse(id);
  if (!parsed.success) {
    throwValidationError(`${label} tidak valid`, parsed.error);
  }
  return parsed.data;
}

export function validateCreateDraftBody(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const error = new Error("Invalid request body");
    error.statusCode = 400;
    error.publicMessage = "Request body harus berupa objek JSON";
    throw error;
  }

  const parsed = createDraftBodySchema.safeParse(body);
  if (!parsed.success) {
    throwValidationError("Input pembuatan draft pembelian tidak valid", parsed.error);
  }
  return parsed.data;
}

export function validateUpdateDraftBody(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const error = new Error("Invalid request body");
    error.statusCode = 400;
    error.publicMessage = "Request body harus berupa objek JSON";
    throw error;
  }

  const parsed = updateDraftBodySchema.safeParse(body);
  if (!parsed.success) {
    throwValidationError("Input perubahan draft pembelian tidak valid", parsed.error);
  }
  return parsed.data;
}

const idempotencyKeySchema = z
  .string()
  .trim()
  .min(1, "Idempotency-Key tidak boleh kosong")
  .max(128, "Idempotency-Key maksimal 128 karakter");

const resolveItemBodySchema = z.discriminatedUnion("action", [
  z.object({
    item_id: z.uuid("item_id wajib berupa UUID yang valid"),
    action: z.literal("create_master"),
    nama_bahan: z.string().trim().min(1).max(150),
    satuan_dasar: z.string().trim().min(1).max(50),
    simbol_satuan_dasar: z.string().trim().min(1).max(20).optional(),
    harga_referensi: createDecimalSchema("harga_referensi", {
      allowZero: true,
      max: MAX_MONETARY,
    }).optional(),
    satuan_input: z.string().trim().min(1).max(50).optional(),
    simbol_satuan_input: z.string().trim().min(1).max(20).optional(),
    faktor_konversi: createDecimalSchema("faktor_konversi", {
      allowZero: false,
      max: MAX_QUANTITY,
    }).optional(),
    save_as_alias: z.boolean().optional().default(false),
  }),
  z.object({
    item_id: z.uuid("item_id wajib berupa UUID yang valid"),
    action: z.literal("link_master"),
    bahan_baku_id: z.uuid("bahan_baku_id wajib berupa UUID yang valid"),
    satuan_id: z.uuid("satuan_id harus berupa UUID yang valid").optional(),
    satuan: z.string().trim().min(1).max(50).optional(),
    save_as_alias: z.boolean().optional().default(false),
  }),
  z.object({
    item_id: z.uuid("item_id wajib berupa UUID yang valid"),
    action: z.literal("register_unit"),
    bahan_baku_id: z.uuid("bahan_baku_id wajib berupa UUID yang valid"),
    nama_satuan: z.string().trim().min(1).max(50),
    simbol: z.string().trim().min(1).max(20),
    faktor_konversi: createDecimalSchema("faktor_konversi", {
      allowZero: false,
      max: MAX_QUANTITY,
    }),
    konversi_tervalidasi: z.boolean().optional().default(true),
  }),
]);

export function validateIdempotencyKeyHeader(rawHeader) {
  if (rawHeader === undefined || rawHeader === null || rawHeader === "") {
    return null;
  }
  const parsed = idempotencyKeySchema.safeParse(String(rawHeader));
  if (!parsed.success) {
    throwValidationError("Header Idempotency-Key tidak valid", parsed.error);
  }
  return parsed.data;
}

export function validateResolveItemBody(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const error = new Error("Invalid request body");
    error.statusCode = 400;
    error.publicMessage = "Request body harus berupa objek JSON";
    throw error;
  }

  const parsed = resolveItemBodySchema.safeParse(body);
  if (!parsed.success) {
    throwValidationError(
      "Input penyelesaian item draft pembelian tidak valid",
      parsed.error
    );
  }
  return parsed.data;
}

export function validateListPurchasesQuery(query) {
  const parsed = listPurchaseQuerySchema.safeParse(query ?? {});
  if (!parsed.success) {
    throwValidationError("Parameter filter pembelian tidak valid", parsed.error);
  }
  return parsed.data;
}

const listDraftsQuerySchema = z.object({
  status: z
    .enum(["draft", "confirmed", "cancelled", "expired", "all"])
    .optional()
    .default("draft"),
  sumber_input: z.enum(["web", "telegram"]).optional(),
  page: z.preprocess(
    (val) => (val === undefined || val === "" ? 1 : Number(val)),
    z.number().int().min(1)
  ),
  limit: z.preprocess(
    (val) => (val === undefined || val === "" ? 20 : Number(val)),
    z.number().int().min(1).max(100)
  ),
});

export function validateListDraftsQuery(query) {
  const parsed = listDraftsQuerySchema.safeParse(query ?? {});
  if (!parsed.success) {
    throwValidationError(
      "Parameter filter draft pembelian tidak valid",
      parsed.error
    );
  }
  return parsed.data;
}
