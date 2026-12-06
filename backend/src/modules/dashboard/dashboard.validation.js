import { z } from "zod";
import {
  resolvePeriodRange,
  validDateSchema,
} from "../laporan/utils/reportHelpers.js";

const periodQuerySchema = z.object({
  tanggal_dari: validDateSchema.optional(),
  tanggal_sampai: validDateSchema.optional(),
  bulan: z.string().trim().min(1).max(7).optional(),
  tahun: z
    .string()
    .trim()
    .regex(/^\d{4}$/, "tahun harus berupa 4 digit angka")
    .optional(),
});

const recentTransactionsQuerySchema = periodQuerySchema.extend({
  limit: z.preprocess(
    (val) => (val === undefined || val === "" ? 10 : Number(val)),
    z.number().int().min(1).max(50)
  ),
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

export function validateDashboardPeriodQuery(query) {
  const parsed = periodQuerySchema.safeParse(query ?? {});
  if (!parsed.success) {
    throwValidationError("Parameter filter dashboard tidak valid", parsed.error);
  }
  return resolvePeriodRange(parsed.data);
}

export function validateRecentTransactionsQuery(query) {
  const parsed = recentTransactionsQuerySchema.safeParse(query ?? {});
  if (!parsed.success) {
    throwValidationError(
      "Parameter transaksi terbaru dashboard tidak valid",
      parsed.error
    );
  }
  const period = resolvePeriodRange(parsed.data);
  return {
    ...period,
    limit: parsed.data.limit,
  };
}
