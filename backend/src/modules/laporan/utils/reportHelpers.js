import { z } from "zod";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const YEAR_MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

export const validDateSchema = z
  .string()
  .trim()
  .regex(ISO_DATE_REGEX, "Format tanggal harus YYYY-MM-DD")
  .refine(
    (val) => {
      const [y, m, d] = val.split("-").map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d));
      return (
        dt.getUTCFullYear() === y &&
        dt.getUTCMonth() === m - 1 &&
        dt.getUTCDate() === d
      );
    },
    { message: "Tanggal kalender tidak valid" }
  );

export function resolvePeriodRange({
  tanggal_dari,
  tanggal_sampai,
  bulan,
  tahun,
}) {
  if ((bulan !== undefined || tahun !== undefined) && (tanggal_dari || tanggal_sampai)) {
    const err = new Error("Conflicting period filters");
    err.statusCode = 400;
    err.publicMessage =
      "Gunakan salah satu filter periode: rentang tanggal (tanggal_dari/tanggal_sampai) atau filter bulanan (bulan/tahun)";
    throw err;
  }

  if (bulan !== undefined || tahun !== undefined) {
    let targetYear;
    let targetMonth;

    if (typeof bulan === "string" && YEAR_MONTH_REGEX.test(bulan.trim())) {
      const [yStr, mStr] = bulan.trim().split("-");
      targetYear = Number(yStr);
      targetMonth = Number(mStr);
      if (tahun !== undefined && Number(tahun) !== targetYear) {
        const err = new Error("Mismatched year and month");
        err.statusCode = 400;
        err.publicMessage =
          "Parameter tahun tidak sesuai dengan tahun pada parameter bulan (YYYY-MM)";
        throw err;
      }
    } else if (bulan !== undefined) {
      const mNum = Number(bulan);
      if (!Number.isInteger(mNum) || mNum < 1 || mNum > 12) {
        const err = new Error("Invalid month parameter");
        err.statusCode = 400;
        err.publicMessage =
          "Parameter bulan harus berupa YYYY-MM (contoh: 2026-12) atau angka bulan 1-12";
        throw err;
      }
      targetMonth = mNum;
      targetYear =
        tahun !== undefined ? Number(tahun) : new Date().getFullYear();
    } else {
      // Only tahun provided -> full calendar year
      const yNum = Number(tahun);
      if (!Number.isInteger(yNum) || yNum < 2000 || yNum > 2100) {
        const err = new Error("Invalid year parameter");
        err.statusCode = 400;
        err.publicMessage = "Parameter tahun harus berupa angka antara 2000 dan 2100";
        throw err;
      }
      return {
        tanggal_dari: `${yNum}-01-01`,
        tanggal_sampai: `${yNum}-12-31`,
        mode_filter: "tahunan",
      };
    }

    if (!Number.isInteger(targetYear) || targetYear < 2000 || targetYear > 2100) {
      const err = new Error("Invalid year parameter");
      err.statusCode = 400;
      err.publicMessage = "Parameter tahun harus berupa angka antara 2000 dan 2100";
      throw err;
    }

    const lastDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
    const mm = String(targetMonth).padStart(2, "0");
    const dd = String(lastDay).padStart(2, "0");

    return {
      tanggal_dari: `${targetYear}-${mm}-01`,
      tanggal_sampai: `${targetYear}-${mm}-${dd}`,
      mode_filter: "bulanan",
    };
  }

  if (tanggal_dari && tanggal_sampai && tanggal_dari > tanggal_sampai) {
    const err = new Error("Invalid date range");
    err.statusCode = 400;
    err.publicMessage = "tanggal_sampai harus sama dengan atau setelah tanggal_dari";
    err.details = [
      {
        field: "tanggal_sampai",
        message: "tanggal_sampai harus sama dengan atau setelah tanggal_dari",
      },
    ];
    throw err;
  }

  return {
    tanggal_dari: tanggal_dari ?? null,
    tanggal_sampai: tanggal_sampai ?? null,
    mode_filter:
      tanggal_dari || tanggal_sampai ? "rentang_tanggal" : "semua_waktu",
  };
}

export function roundTo2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export function toIsoDateOnly(value) {
  if (!value) return null;
  if (typeof value === "string") return value.slice(0, 10);
  if (value instanceof Date) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, "0");
    const d = String(value.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  return String(value);
}

export function toIsoTimestamp(value) {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : value;
}

function escapeCsvCell(value) {
  if (value === null || value === undefined) return "";
  const str = String(value);
  // Prevent CSV formula injection in spreadsheet apps while preserving negative numbers
  const safeStr =
    /^[=+\-@]/.test(str) && !/^-\d+(\.\d+)?$/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safeStr)) {
    return `"${safeStr.replace(/"/g, '""')}"`;
  }
  return safeStr;
}

export function serializeRowsToCsv(columns, rows) {
  const headerLine = columns.map((col) => escapeCsvCell(col.header)).join(",");
  const dataLines = rows.map((row) =>
    columns.map((col) => escapeCsvCell(row[col.key])).join(",")
  );
  // Prepend UTF-8 BOM so Microsoft Excel on Windows opens UTF-8 CSV cleanly
  return `\uFEFF${[headerLine, ...dataLines].join("\r\n")}\r\n`;
}

export const DEFINISI_METRIK_KEUANGAN = {
  total_penjualan:
    "Akumulasi total_penjualan dari tabel catatan_penjualan yang berstatus 'selesai' (transaksi dibatalkan dikecualikan).",
  total_pembelian_bahan_baku:
    "Akumulasi total_pembelian dari tabel pencatatan_pembelian yang berstatus 'terkonfirmasi' (draft dan pembelian dibatalkan dikecualikan).",
  total_biaya_operasional:
    "Akumulasi jumlah_biaya dari tabel biaya_operasional yang berstatus 'aktif' (terpisah penuh dari pembelian bahan baku sehingga bebas double counting).",
  total_pengeluaran:
    "Penjumlahan arus kas keluar operasional = total_pembelian_bahan_baku + total_biaya_operasional.",
  laba_rugi_operasional:
    "Selisih arus kas operasional = total_penjualan - total_pengeluaran. Bukan merupakan laba bersih akuntansi (net income) karena belum memperhitungkan pajak, penyusutan aset tetap, dan penyesuaian nilai persediaan akhir.",
  analisis_berbasis_hpp:
    "Metrik pelengkap berbasis HPP bahan baku aktual dari batch produksi yang terjual (laba_kotor_penjualan = total_penjualan - total_hpp_bahan_terjual; estimasi_laba_operasional_hpp = laba_kotor_penjualan - total_biaya_operasional).",
};
