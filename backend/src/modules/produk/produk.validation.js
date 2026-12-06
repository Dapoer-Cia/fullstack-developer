import { z } from "zod";

const uuidSchema = z.uuid("ID harus berupa UUID yang valid");

const listProdukQuerySchema = z.object({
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

const createProdukBodySchema = z.object({
  nama_produk: z
    .string({ error: "nama_produk wajib diisi" })
    .trim()
    .min(1, "nama_produk wajib diisi")
    .max(150, "nama_produk maksimal 150 karakter"),
  deskripsi: z
    .string()
    .trim()
    .max(5000, "deskripsi maksimal 5000 karakter")
    .nullable()
    .optional(),
  satuan_produk: z.preprocess(
    (val) => (val === undefined || val === "" ? "pouch" : val),
    z
      .string()
      .trim()
      .min(1, "satuan_produk tidak boleh kosong")
      .max(30, "satuan_produk maksimal 30 karakter")
  ),
  aktif: z.boolean().optional().default(true),
});

const updateProdukBodySchema = z
  .object({
    nama_produk: z
      .string()
      .trim()
      .min(1, "nama_produk tidak boleh kosong")
      .max(150, "nama_produk maksimal 150 karakter")
      .optional(),
    deskripsi: z
      .string()
      .trim()
      .max(5000, "deskripsi maksimal 5000 karakter")
      .nullable()
      .optional(),
    satuan_produk: z
      .string()
      .trim()
      .min(1, "satuan_produk tidak boleh kosong")
      .max(30, "satuan_produk maksimal 30 karakter")
      .optional(),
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

export function validateProdukId(id) {
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) {
    throwValidationError("ID produk tidak valid", parsed.error);
  }
  return parsed.data;
}

export function validateListProdukQuery(query) {
  const parsed = listProdukQuerySchema.safeParse(query ?? {});
  if (!parsed.success) {
    throwValidationError("Parameter pencarian produk tidak valid", parsed.error);
  }
  return parsed.data;
}

export function validateCreateProduk(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const error = new Error("Invalid request body");
    error.statusCode = 400;
    error.publicMessage = "Request body harus berupa objek JSON";
    throw error;
  }

  const parsed = createProdukBodySchema.safeParse(body);
  if (!parsed.success) {
    throwValidationError("Input produk tidak valid", parsed.error);
  }
  return parsed.data;
}

export function validateUpdateProduk(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const error = new Error("Invalid request body");
    error.statusCode = 400;
    error.publicMessage = "Request body harus berupa objek JSON";
    throw error;
  }

  const parsed = updateProdukBodySchema.safeParse(body);
  if (!parsed.success) {
    throwValidationError("Input perubahan produk tidak valid", parsed.error);
  }
  return parsed.data;
}
