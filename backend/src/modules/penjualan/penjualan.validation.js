import { z } from "zod";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MAX_UNIT_PRICE = 999999999999.99;
const uuidSchema = z.uuid("ID harus berupa UUID yang valid");

export const METODE_PEMBAYARAN_PENJUALAN = [
  "tunai",
  "transfer",
  "qris",
  "cod",
  "lainnya",
];

const dateStringSchema = z
  .string()
  .trim()
  .regex(ISO_DATE_REGEX, "Format tanggal harus YYYY-MM-DD")
  .refine((val) => !Number.isNaN(Date.parse(`${val}T00:00:00Z`)), {
    message: "Tanggal tidak valid",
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
        message: `${fieldName} wajib berupa angka positif yang valid`,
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

    if (num > MAX_UNIT_PRICE) {
      ctx.addIssue({
        code: "custom",
        message: `${fieldName} melebihi batas maksimum`,
      });
      return z.NEVER;
    }

    return Math.round((num + Number.EPSILON) * 100) / 100;
  });
}

const listPenjualanQuerySchema = z
  .object({
    tanggal_dari: dateStringSchema.optional(),
    tanggal_sampai: dateStringSchema.optional(),
    produk_id: z.uuid("produk_id harus berupa UUID yang valid").optional(),
    batch_produksi_id: z
      .uuid("batch_produksi_id harus berupa UUID yang valid")
      .optional(),
    status: z.enum(["menunggu_konfirmasi", "selesai", "dibatalkan"]).optional(),
    kanal_penjualan: z.string().trim().max(100).optional(),
    search: z.string().trim().max(150).optional(),
    sort_by: z
      .enum([
        "tanggal_penjualan",
        "total_penjualan",
        "jumlah_terjual",
        "dibuat_pada",
      ])
      .optional()
      .default("tanggal_penjualan"),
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

const saleItemSchema = z
  .object({
    produk_id: z.uuid("produk_id harus berupa UUID yang valid").optional(),
    batch_produksi_id: z
      .uuid("batch_produksi_id harus berupa UUID yang valid")
      .optional(),
    jumlah_terjual: z
      .number({ error: "jumlah_terjual wajib berupa bilangan bulat positif" })
      .int("jumlah_terjual harus berupa bilangan bulat")
      .min(1, "jumlah_terjual harus lebih besar dari 0")
      .max(10000000, "jumlah_terjual melebihi batas maksimum"),
    harga_satuan: createPositiveCurrencySchema("harga_satuan"),
    catatan: z.string().trim().max(2000).nullable().optional(),
  })
  .refine(
    (item) =>
      item.produk_id !== undefined || item.batch_produksi_id !== undefined,
    {
      path: ["produk_id"],
      message: "produk_id atau batch_produksi_id wajib disertakan",
    }
  );

const createSingleSaleSchema = z
  .object({
    produk_id: z.uuid("produk_id harus berupa UUID yang valid").optional(),
    batch_produksi_id: z
      .uuid("batch_produksi_id harus berupa UUID yang valid")
      .optional(),
    tanggal_penjualan: dateStringSchema.optional(),
    kanal_penjualan: z
      .string({ error: "kanal_penjualan wajib diisi" })
      .trim()
      .min(1, "kanal_penjualan tidak boleh kosong")
      .max(100, "kanal_penjualan maksimal 100 karakter"),
    jumlah_terjual: z
      .number({ error: "jumlah_terjual wajib berupa bilangan bulat positif" })
      .int("jumlah_terjual harus berupa bilangan bulat")
      .min(1, "jumlah_terjual harus lebih besar dari 0")
      .max(10000000, "jumlah_terjual melebihi batas maksimum"),
    harga_satuan: createPositiveCurrencySchema("harga_satuan"),
    nama_pelanggan: z.string().trim().max(150).nullable().optional(),
    metode_pembayaran: z.enum(METODE_PEMBAYARAN_PENJUALAN).nullable().optional(),
    kode_transaksi: z
      .string()
      .trim()
      .min(1, "kode_transaksi tidak boleh kosong")
      .max(60, "kode_transaksi maksimal 60 karakter")
      .optional(),
    catatan: z.string().trim().max(2000).nullable().optional(),
  })
  .refine(
    (data) =>
      data.produk_id !== undefined || data.batch_produksi_id !== undefined,
    {
      path: ["produk_id"],
      message: "produk_id atau batch_produksi_id wajib disertakan",
    }
  );

const createMultiItemSaleSchema = z.object({
  tanggal_penjualan: dateStringSchema.optional(),
  kanal_penjualan: z
    .string({ error: "kanal_penjualan wajib diisi" })
    .trim()
    .min(1, "kanal_penjualan tidak boleh kosong")
    .max(100, "kanal_penjualan maksimal 100 karakter"),
  nama_pelanggan: z.string().trim().max(150).nullable().optional(),
  metode_pembayaran: z.enum(METODE_PEMBAYARAN_PENJUALAN).nullable().optional(),
  kode_transaksi: z
    .string()
    .trim()
    .min(1, "kode_transaksi tidak boleh kosong")
    .max(60, "kode_transaksi maksimal 60 karakter")
    .optional(),
  catatan: z.string().trim().max(2000).nullable().optional(),
  items: z
    .array(saleItemSchema, { error: "items harus berupa array item penjualan" })
    .min(1, "Minimal 1 item penjualan harus disertakan")
    .max(50, "Maksimal 50 item penjualan dalam satu transaksi"),
});

const updatePenjualanBodySchema = z
  .object({
    tanggal_penjualan: dateStringSchema.optional(),
    kanal_penjualan: z
      .string()
      .trim()
      .min(1, "kanal_penjualan tidak boleh kosong")
      .max(100, "kanal_penjualan maksimal 100 karakter")
      .optional(),
    jumlah_terjual: z
      .number({ error: "jumlah_terjual harus berupa bilangan bulat positif" })
      .int("jumlah_terjual harus berupa bilangan bulat")
      .min(1, "jumlah_terjual harus lebih besar dari 0")
      .max(10000000, "jumlah_terjual melebihi batas maksimum")
      .optional(),
    harga_satuan: createPositiveCurrencySchema("harga_satuan").optional(),
    nama_pelanggan: z.string().trim().max(150).nullable().optional(),
    metode_pembayaran: z.enum(METODE_PEMBAYARAN_PENJUALAN).nullable().optional(),
    catatan: z.string().trim().max(2000).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Minimal satu field perubahan penjualan harus dikirimkan",
  });

const cancelPenjualanBodySchema = z.object({
  alasan_pembatalan: z.string().trim().max(1000).nullable().optional(),
});

const stokProdukQuerySchema = z.object({
  produk_id: z.uuid("produk_id harus berupa UUID yang valid").optional(),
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

const publicOrderBodySchema = z.object({
  nama_pembeli: z
    .string({ error: "nama_pembeli wajib diisi" })
    .trim()
    .min(1, "nama_pembeli tidak boleh kosong")
    .max(150, "nama_pembeli maksimal 150 karakter"),
  lokasi_pembeli: z
    .string({ error: "lokasi_pembeli wajib diisi" })
    .trim()
    .min(1, "lokasi_pembeli tidak boleh kosong")
    .max(200, "lokasi_pembeli maksimal 200 karakter"),
  jumlah_beli: z
    .number({ error: "jumlah_beli wajib berupa angka bulat positif" })
    .int("jumlah_beli harus berupa bilangan bulat")
    .min(1, "jumlah_beli harus lebih besar dari 0")
    .max(10000000, "jumlah_beli melebihi batas maksimum"),
});

export function validateCreatePublicOrderBody(body) {
  const rawBody = assertPlainObjectBody(body);
  const parsed = publicOrderBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    throwValidationError("Input pesanan publik tidak valid", parsed.error);
  }
  return parsed.data;
}

export function validatePenjualanUuid(id, label = "ID transaksi penjualan") {
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) {
    throwValidationError(`${label} tidak valid`, parsed.error);
  }
  return parsed.data;
}

export function validateListPenjualanQuery(query) {
  const parsed = listPenjualanQuerySchema.safeParse(query ?? {});
  if (!parsed.success) {
    throwValidationError(
      "Parameter filter transaksi penjualan tidak valid",
      parsed.error
    );
  }
  return parsed.data;
}

export function validateStokProdukQuery(query) {
  const parsed = stokProdukQuerySchema.safeParse(query ?? {});
  if (!parsed.success) {
    throwValidationError("Parameter stok produk tidak valid", parsed.error);
  }
  return parsed.data;
}

export function validateCreatePenjualanBody(body) {
  const rawBody = assertPlainObjectBody(body);

  if (rawBody.status !== undefined) {
    const error = new Error("Direct status assignment is not allowed");
    error.statusCode = 400;
    error.publicMessage =
      "Status transaksi penjualan ditetapkan otomatis oleh sistem";
    throw error;
  }

  if (rawBody.items !== undefined) {
    const parsed = createMultiItemSaleSchema.safeParse(rawBody);
    if (!parsed.success) {
      throwValidationError("Input transaksi penjualan tidak valid", parsed.error);
    }

    return {
      isMultiItem: true,
      tanggal_penjualan: parsed.data.tanggal_penjualan,
      kanal_penjualan: parsed.data.kanal_penjualan,
      nama_pelanggan: parsed.data.nama_pelanggan ?? null,
      metode_pembayaran: parsed.data.metode_pembayaran ?? null,
      kode_transaksi: parsed.data.kode_transaksi,
      catatan: parsed.data.catatan ?? null,
      items: parsed.data.items,
    };
  }

  const parsed = createSingleSaleSchema.safeParse(rawBody);
  if (!parsed.success) {
    throwValidationError("Input transaksi penjualan tidak valid", parsed.error);
  }

  return {
    isMultiItem: false,
    tanggal_penjualan: parsed.data.tanggal_penjualan,
    kanal_penjualan: parsed.data.kanal_penjualan,
    nama_pelanggan: parsed.data.nama_pelanggan ?? null,
    metode_pembayaran: parsed.data.metode_pembayaran ?? null,
    kode_transaksi: parsed.data.kode_transaksi,
    catatan: parsed.data.catatan ?? null,
    items: [
      {
        produk_id: parsed.data.produk_id,
        batch_produksi_id: parsed.data.batch_produksi_id,
        jumlah_terjual: parsed.data.jumlah_terjual,
        harga_satuan: parsed.data.harga_satuan,
        catatan: parsed.data.catatan ?? null,
      },
    ],
  };
}

export function validateUpdatePenjualanBody(body) {
  const rawBody = assertPlainObjectBody(body);

  if (rawBody.status !== undefined) {
    const error = new Error("Direct status update is not allowed");
    error.statusCode = 400;
    error.publicMessage =
      "Pembatalan transaksi penjualan hanya dapat dilakukan melalui endpoint /cancel";
    throw error;
  }

  const parsed = updatePenjualanBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    throwValidationError(
      "Input perubahan transaksi penjualan tidak valid",
      parsed.error
    );
  }
  return parsed.data;
}

export function validateCancelPenjualanBody(body) {
  const rawBody = assertPlainObjectBody(body, { allowUndefined: true });
  const parsed = cancelPenjualanBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    throwValidationError(
      "Input pembatalan transaksi penjualan tidak valid",
      parsed.error
    );
  }
  return parsed.data;
}

const updatePenjualanStatusBodySchema = z.object({
  status: z.enum(["selesai"], {
    error: "status hanya dapat diubah menjadi selesai",
  }),
  batch_produksi_id: z
    .uuid("batch_produksi_id harus berupa UUID yang valid")
    .nullable()
    .optional(),
  harga_satuan: createPositiveCurrencySchema("harga_satuan"),
});

export function validateUpdatePenjualanStatusBody(body) {
  const rawBody = assertPlainObjectBody(body);
  const parsed = updatePenjualanStatusBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    throwValidationError(
      "Input perubahan status pesanan tidak valid",
      parsed.error
    );
  }
  return parsed.data;
}
