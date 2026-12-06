import { z } from "zod";
import { KATEGORI_BIAYA_OPERASIONAL } from "../biaya-operasional/biayaOperasional.validation.js";
import {
  resolvePeriodRange,
  validDateSchema,
} from "./utils/reportHelpers.js";

const baseReportQuerySchema = z.object({
  tanggal_dari: validDateSchema.optional(),
  tanggal_sampai: validDateSchema.optional(),
  bulan: z.string().trim().min(1).max(7).optional(),
  tahun: z
    .string()
    .trim()
    .regex(/^\d{4}$/, "tahun harus berupa 4 digit angka")
    .optional(),
  page: z.preprocess(
    (val) => (val === undefined || val === "" ? 1 : Number(val)),
    z.number().int().min(1)
  ),
  limit: z.preprocess(
    (val) => (val === undefined || val === "" ? 20 : Number(val)),
    z.number().int().min(1).max(200)
  ),
  format: z.enum(["json", "csv"]).optional().default("json"),
});

const penjualanReportSchema = baseReportQuerySchema.extend({
  produk_id: z.uuid("produk_id harus berupa UUID yang valid").optional(),
  kanal_penjualan: z.string().trim().max(100).optional(),
  status: z.enum(["selesai", "dibatalkan", "semua"]).optional().default("selesai"),
});

const pembelianReportSchema = baseReportQuerySchema.extend({
  bahan_baku_id: z.uuid("bahan_baku_id harus berupa UUID yang valid").optional(),
  nama_pemasok: z.string().trim().max(150).optional(),
  status: z
    .enum(["terkonfirmasi", "dibatalkan", "semua"])
    .optional()
    .default("terkonfirmasi"),
});

const biayaReportSchema = baseReportQuerySchema.extend({
  kategori: z.enum(KATEGORI_BIAYA_OPERASIONAL).optional(),
  status: z.enum(["aktif", "dibatalkan", "semua"]).optional().default("aktif"),
});

const pengeluaranReportSchema = baseReportQuerySchema.extend({
  jenis_pengeluaran: z
    .enum(["pembelian_bahan_baku", "biaya_operasional"])
    .optional(),
  kategori: z.enum(KATEGORI_BIAYA_OPERASIONAL).optional(),
});

const labaRugiReportSchema = baseReportQuerySchema;

const produkTerjualReportSchema = baseReportQuerySchema.extend({
  produk_id: z.uuid("produk_id harus berupa UUID yang valid").optional(),
  kanal_penjualan: z.string().trim().max(100).optional(),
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

function parseWithPeriod(schema, query, label) {
  const parsed = schema.safeParse(query ?? {});
  if (!parsed.success) {
    throwValidationError(`Parameter ${label} tidak valid`, parsed.error);
  }
  const period = resolvePeriodRange(parsed.data);
  return {
    ...parsed.data,
    ...period,
  };
}

export function validateLaporanPenjualanQuery(query) {
  return parseWithPeriod(penjualanReportSchema, query, "laporan penjualan");
}

export function validateLaporanPembelianQuery(query) {
  return parseWithPeriod(pembelianReportSchema, query, "laporan pembelian");
}

export function validateLaporanBiayaQuery(query) {
  return parseWithPeriod(
    biayaReportSchema,
    query,
    "laporan biaya operasional"
  );
}

export function validateLaporanPengeluaranQuery(query) {
  return parseWithPeriod(
    pengeluaranReportSchema,
    query,
    "laporan pengeluaran"
  );
}

export function validateLaporanLabaRugiQuery(query) {
  return parseWithPeriod(labaRugiReportSchema, query, "laporan laba/rugi");
}

export function validateLaporanProdukTerjualQuery(query) {
  return parseWithPeriod(
    produkTerjualReportSchema,
    query,
    "laporan produk terjual"
  );
}
