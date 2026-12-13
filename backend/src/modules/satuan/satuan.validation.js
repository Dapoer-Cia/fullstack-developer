import { z } from "zod";

const MAX_FAKTOR_KONVERSI = 999999999999.999999;

const positiveConversionSchema = z
  .union([z.number(), z.string()])
  .transform((raw, ctx) => {
    if (
      raw === "" ||
      raw === null ||
      raw === undefined ||
      typeof raw === "boolean"
    ) {
      ctx.addIssue({
        code: "custom",
        message: "faktor_konversi wajib berupa angka positif",
      });
      return z.NEVER;
    }

    const str = typeof raw === "string" ? raw.trim() : String(raw);
    if (!/^-?\d+(\.\d+)?$/.test(str)) {
      ctx.addIssue({
        code: "custom",
        message: "faktor_konversi harus berupa angka desimal yang valid",
      });
      return z.NEVER;
    }

    const num = Number(str);
    if (!Number.isFinite(num) || num <= 0) {
      ctx.addIssue({
        code: "custom",
        message: "faktor_konversi harus lebih besar dari 0",
      });
      return z.NEVER;
    }

    if (num > MAX_FAKTOR_KONVERSI) {
      ctx.addIssue({
        code: "custom",
        message: "faktor_konversi melebihi batas maksimum",
      });
      return z.NEVER;
    }

    return num.toFixed(6);
  });

const uuidSchema = z.uuid("ID harus berupa UUID yang valid");

const listQuerySchema = z.object({
  bahan_baku_id: z.uuid("bahan_baku_id harus berupa UUID yang valid").optional(),
  search: z
    .string()
    .trim()
    .max(100, "Kata kunci pencarian maksimal 100 karakter")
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
  bahan_baku_id: z.uuid({ error: "bahan_baku_id wajib berupa UUID yang valid" }),
  nama_satuan: z
    .string({ error: "nama_satuan wajib diisi" })
    .trim()
    .min(1, "nama_satuan wajib diisi")
    .max(50, "nama_satuan maksimal 50 karakter"),
  simbol: z
    .string({ error: "simbol wajib diisi" })
    .trim()
    .min(1, "simbol wajib diisi")
    .max(20, "simbol maksimal 20 karakter"),
  faktor_konversi: positiveConversionSchema,
  adalah_default: z.boolean().optional().default(false),
  konversi_tervalidasi: z.boolean().optional(),
});

const updateBodySchema = z
  .object({
    nama_satuan: z
      .string()
      .trim()
      .min(1, "nama_satuan tidak boleh kosong")
      .max(50, "nama_satuan maksimal 50 karakter")
      .optional(),
    simbol: z
      .string()
      .trim()
      .min(1, "simbol tidak boleh kosong")
      .max(20, "simbol maksimal 20 karakter")
      .optional(),
    faktor_konversi: positiveConversionSchema.optional(),
    adalah_default: z.boolean().optional(),
    konversi_tervalidasi: z.boolean().optional(),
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

export function validateSatuanId(id) {
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) {
    throwValidationError("ID satuan tidak valid", parsed.error);
  }
  return parsed.data;
}

export function validateListSatuanQuery(query) {
  const parsed = listQuerySchema.safeParse(query ?? {});
  if (!parsed.success) {
    throwValidationError("Parameter pencarian satuan tidak valid", parsed.error);
  }
  return parsed.data;
}

export function validateCreateSatuan(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const error = new Error("Invalid request body");
    error.statusCode = 400;
    error.publicMessage = "Request body harus berupa objek JSON";
    throw error;
  }

  const parsed = createBodySchema.safeParse(body);
  if (!parsed.success) {
    throwValidationError("Input satuan tidak valid", parsed.error);
  }
  return parsed.data;
}

export function validateUpdateSatuan(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const error = new Error("Invalid request body");
    error.statusCode = 400;
    error.publicMessage = "Request body harus berupa objek JSON";
    throw error;
  }

  const parsed = updateBodySchema.safeParse(body);
  if (!parsed.success) {
    throwValidationError("Input perubahan satuan tidak valid", parsed.error);
  }
  return parsed.data;
}
