import { z } from "zod";

const uuidSchema = z.uuid("ID harus berupa UUID yang valid");

const listEstimasiQuerySchema = z.object({
  status: z.enum(["draft", "selesai", "digunakan", "dibatalkan"]).optional(),
  produk_id: z.uuid("produk_id harus berupa UUID yang valid").optional(),
  resep_id: z.uuid("resep_id harus berupa UUID yang valid").optional(),
  page: z.preprocess(
    (val) => (val === undefined || val === "" ? 1 : Number(val)),
    z.number().int().min(1)
  ),
  limit: z.preprocess(
    (val) => (val === undefined || val === "" ? 20 : Number(val)),
    z.number().int().min(1).max(100)
  ),
});

const createEstimasiBodySchema = z.object({
  produk_id: z.uuid({ error: "produk_id wajib berupa UUID yang valid" }),
  resep_id: z.uuid("resep_id harus berupa UUID yang valid").optional(),
  jumlah_target_pouch: z
    .number({ error: "jumlah_target_pouch wajib berupa bilangan bulat positif" })
    .int("jumlah_target_pouch harus berupa bilangan bulat")
    .min(1, "jumlah_target_pouch harus lebih besar dari 0")
    .max(10000000, "jumlah_target_pouch melebihi batas maksimum"),
  status: z.enum(["draft", "selesai"]).optional().default("draft"),
  catatan: z.string().trim().max(2000).nullable().optional(),
});

const updateEstimasiBodySchema = z
  .object({
    produk_id: z.uuid("produk_id harus berupa UUID yang valid").optional(),
    resep_id: z.uuid("resep_id harus berupa UUID yang valid").optional(),
    jumlah_target_pouch: z
      .number({ error: "jumlah_target_pouch harus berupa bilangan bulat positif" })
      .int("jumlah_target_pouch harus berupa bilangan bulat")
      .min(1, "jumlah_target_pouch harus lebih besar dari 0")
      .max(10000000, "jumlah_target_pouch melebihi batas maksimum")
      .optional(),
    status: z.enum(["draft", "selesai"]).optional(),
    catatan: z.string().trim().max(2000).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Minimal satu field perubahan estimasi harus dikirimkan",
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

export function validateEstimasiUuid(id, label = "ID estimasi produksi") {
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) {
    throwValidationError(`${label} tidak valid`, parsed.error);
  }
  return parsed.data;
}

export function validateListEstimasiQuery(query) {
  const parsed = listEstimasiQuerySchema.safeParse(query ?? {});
  if (!parsed.success) {
    throwValidationError("Parameter filter estimasi produksi tidak valid", parsed.error);
  }
  return parsed.data;
}

export function validateCreateEstimasiBody(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const error = new Error("Invalid request body");
    error.statusCode = 400;
    error.publicMessage = "Request body harus berupa objek JSON";
    throw error;
  }

  const parsed = createEstimasiBodySchema.safeParse(body);
  if (!parsed.success) {
    throwValidationError("Input estimasi produksi tidak valid", parsed.error);
  }
  return parsed.data;
}

export function validateUpdateEstimasiBody(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const error = new Error("Invalid request body");
    error.statusCode = 400;
    error.publicMessage = "Request body harus berupa objek JSON";
    throw error;
  }

  const parsed = updateEstimasiBodySchema.safeParse(body);
  if (!parsed.success) {
    throwValidationError("Input perubahan estimasi produksi tidak valid", parsed.error);
  }
  return parsed.data;
}
