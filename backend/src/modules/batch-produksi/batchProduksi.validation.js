import { z } from "zod";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const uuidSchema = z.uuid("ID harus berupa UUID yang valid");

const dateStringSchema = z
  .string()
  .trim()
  .regex(ISO_DATE_REGEX, "Format tanggal harus YYYY-MM-DD")
  .refine((val) => !Number.isNaN(Date.parse(`${val}T00:00:00Z`)), {
    message: "Tanggal tidak valid",
  });

const listBatchQuerySchema = z.object({
  status: z
    .enum(["direncanakan", "berlangsung", "selesai", "dibatalkan"])
    .optional(),
  produk_id: z.uuid("produk_id harus berupa UUID yang valid").optional(),
  resep_id: z.uuid("resep_id harus berupa UUID yang valid").optional(),
  estimasi_id: z.uuid("estimasi_id harus berupa UUID yang valid").optional(),
  tanggal_dari: dateStringSchema.optional(),
  tanggal_sampai: dateStringSchema.optional(),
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

const createBatchBodySchema = z
  .object({
    estimasi_id: z.uuid("estimasi_id harus berupa UUID yang valid").optional(),
    produk_id: z.uuid("produk_id harus berupa UUID yang valid").optional(),
    resep_id: z.uuid("resep_id harus berupa UUID yang valid").optional(),
    kode_batch: z
      .string()
      .trim()
      .min(1, "kode_batch tidak boleh kosong")
      .max(60, "kode_batch maksimal 60 karakter")
      .optional(),
    tanggal_produksi: dateStringSchema.optional(),
    jumlah_produksi: z
      .number({ error: "jumlah_produksi harus berupa bilangan bulat" })
      .int("jumlah_produksi harus berupa bilangan bulat")
      .min(0, "jumlah_produksi tidak boleh negatif")
      .max(10000000, "jumlah_produksi melebihi batas maksimum")
      .optional(),
    catatan: z.string().trim().max(2000).nullable().optional(),
  })
  .refine(
    (data) => data.estimasi_id !== undefined || data.produk_id !== undefined,
    {
      message: "produk_id atau estimasi_id wajib disertakan untuk membuat batch produksi",
    }
  );

const updateBatchBodySchema = z
  .object({
    kode_batch: z
      .string()
      .trim()
      .min(1, "kode_batch tidak boleh kosong")
      .max(60, "kode_batch maksimal 60 karakter")
      .optional(),
    resep_id: z.uuid("resep_id harus berupa UUID yang valid").optional(),
    tanggal_produksi: dateStringSchema.optional(),
    jumlah_produksi: z
      .number({ error: "jumlah_produksi harus berupa bilangan bulat" })
      .int("jumlah_produksi harus berupa bilangan bulat")
      .min(0, "jumlah_produksi tidak boleh negatif")
      .max(10000000, "jumlah_produksi melebihi batas maksimum")
      .optional(),
    catatan: z.string().trim().max(2000).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Minimal satu field perubahan batch produksi harus dikirimkan",
  });

const completeBatchBodySchema = z.object({
  jumlah_produksi: z
    .number({ error: "jumlah_produksi harus berupa bilangan bulat positif" })
    .int("jumlah_produksi harus berupa bilangan bulat")
    .min(1, "jumlah_produksi pada batch selesai harus lebih besar dari 0")
    .max(10000000, "jumlah_produksi melebihi batas maksimum")
    .optional(),
  catatan: z.string().trim().max(2000).nullable().optional(),
});

const cancelBatchBodySchema = z.object({
  catatan: z.string().trim().max(2000).nullable().optional(),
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

export function validateBatchUuid(id, label = "ID batch produksi") {
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) {
    throwValidationError(`${label} tidak valid`, parsed.error);
  }
  return parsed.data;
}

export function validateListBatchQuery(query) {
  const parsed = listBatchQuerySchema.safeParse(query ?? {});
  if (!parsed.success) {
    throwValidationError("Parameter filter batch produksi tidak valid", parsed.error);
  }
  return parsed.data;
}

export function validateCreateBatchBody(body) {
  const rawBody = assertPlainObjectBody(body);

  if (rawBody.status !== undefined) {
    const error = new Error("Status batch tidak boleh diatur langsung saat pembuatan");
    error.statusCode = 400;
    error.publicMessage =
      "Batch baru selalu dibuat dengan status 'direncanakan'; gunakan endpoint transisi untuk mengubah status";
    throw error;
  }

  const parsed = createBatchBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    throwValidationError("Input pembuatan batch produksi tidak valid", parsed.error);
  }
  return parsed.data;
}

export function validateUpdateBatchBody(body) {
  const rawBody = assertPlainObjectBody(body);

  if (rawBody.status !== undefined) {
    const error = new Error("Direct status update is not allowed");
    error.statusCode = 400;
    error.publicMessage =
      "Perubahan status batch hanya dapat dilakukan melalui endpoint /start, /complete, atau /cancel";
    throw error;
  }

  const parsed = updateBatchBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    throwValidationError("Input perubahan batch produksi tidak valid", parsed.error);
  }
  return parsed.data;
}

export function validateCompleteBatchBody(body) {
  const rawBody = assertPlainObjectBody(body, { allowUndefined: true });
  const parsed = completeBatchBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    throwValidationError("Input penyelesaian batch produksi tidak valid", parsed.error);
  }
  return parsed.data;
}

export function validateCancelBatchBody(body) {
  const rawBody = assertPlainObjectBody(body, { allowUndefined: true });
  const parsed = cancelBatchBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    throwValidationError("Input pembatalan batch produksi tidak valid", parsed.error);
  }
  return parsed.data;
}
