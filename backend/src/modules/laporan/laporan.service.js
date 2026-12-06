import {
  queryLaporanBiayaOperasional,
  queryLaporanLabaRugi,
  queryLaporanPembelian,
  queryLaporanPengeluaran,
  queryLaporanPenjualan,
  queryLaporanProdukTerjual,
} from "./laporan.repository.js";
import {
  DEFINISI_METRIK_KEUANGAN,
  serializeRowsToCsv,
} from "./utils/reportHelpers.js";

function buildPagination(page, limit, totalItems) {
  return {
    page,
    limit,
    total_items: totalItems,
    total_pages: Math.max(1, Math.ceil(totalItems / limit)),
  };
}

function buildPeriodMeta(params) {
  return {
    tanggal_dari: params.tanggal_dari,
    tanggal_sampai: params.tanggal_sampai,
    mode_filter: params.mode_filter,
  };
}

export async function generateLaporanPenjualan(params) {
  const isExport = params.format === "csv";
  const result = await queryLaporanPenjualan({ ...params, isExport });

  if (isExport) {
    const csv = serializeRowsToCsv(
      [
        { key: "kode_transaksi", header: "Kode Transaksi" },
        { key: "tanggal_penjualan", header: "Tanggal Penjualan" },
        { key: "nama_produk", header: "Nama Produk" },
        { key: "kode_batch", header: "Kode Batch" },
        { key: "kanal_penjualan", header: "Kanal Penjualan" },
        { key: "nama_pelanggan", header: "Pelanggan" },
        { key: "jumlah_terjual", header: "Jumlah Terjual" },
        { key: "harga_satuan", header: "Harga Satuan (Rp)" },
        { key: "total_penjualan", header: "Total Penjualan (Rp)" },
        { key: "total_hpp_bahan", header: "HPP Bahan Baku (Rp)" },
        { key: "estimasi_laba_kotor", header: "Estimasi Laba Kotor (Rp)" },
        { key: "status", header: "Status" },
      ],
      result.items
    );
    return { isCsv: true, filename: "laporan-penjualan.csv", csv };
  }

  return {
    isCsv: false,
    data: {
      periode: buildPeriodMeta(params),
      ringkasan: result.ringkasan,
      items: result.items,
      pagination: buildPagination(params.page, params.limit, result.totalItems),
    },
  };
}

export async function generateLaporanPembelian(params) {
  const isExport = params.format === "csv";
  const result = await queryLaporanPembelian({ ...params, isExport });

  if (isExport) {
    const csv = serializeRowsToCsv(
      [
        { key: "id", header: "ID Pembelian" },
        { key: "tanggal_pembelian", header: "Tanggal Pembelian" },
        { key: "nama_pemasok", header: "Pemasok" },
        { key: "metode_input", header: "Metode Input" },
        { key: "metode_pembayaran", header: "Metode Pembayaran" },
        { key: "jumlah_item", header: "Jumlah Item" },
        { key: "total_pembelian", header: "Total Pembelian (Rp)" },
        { key: "status", header: "Status" },
        { key: "dicatat_oleh", header: "Dicatat Oleh" },
      ],
      result.items
    );
    return { isCsv: true, filename: "laporan-pembelian-bahan-baku.csv", csv };
  }

  return {
    isCsv: false,
    data: {
      periode: buildPeriodMeta(params),
      ringkasan: result.ringkasan,
      items: result.items,
      pagination: buildPagination(params.page, params.limit, result.totalItems),
    },
  };
}

export async function generateLaporanBiayaOperasional(params) {
  const isExport = params.format === "csv";
  const result = await queryLaporanBiayaOperasional({ ...params, isExport });

  if (isExport) {
    const csv = serializeRowsToCsv(
      [
        { key: "id", header: "ID Biaya" },
        { key: "tanggal_biaya", header: "Tanggal Biaya" },
        { key: "kategori", header: "Kode Kategori" },
        { key: "label_kategori", header: "Kategori" },
        { key: "keterangan", header: "Deskripsi" },
        { key: "jumlah_biaya", header: "Nominal Biaya (Rp)" },
        { key: "metode_pembayaran", header: "Metode Pembayaran" },
        { key: "kode_batch", header: "Kode Batch Terkait" },
        { key: "status", header: "Status" },
        { key: "dicatat_oleh", header: "Dicatat Oleh" },
      ],
      result.items
    );
    return { isCsv: true, filename: "laporan-biaya-operasional.csv", csv };
  }

  return {
    isCsv: false,
    data: {
      periode: buildPeriodMeta(params),
      ringkasan: result.ringkasan,
      items: result.items,
      pagination: buildPagination(params.page, params.limit, result.totalItems),
    },
  };
}

export async function generateLaporanPengeluaran(params) {
  const isExport = params.format === "csv";
  const result = await queryLaporanPengeluaran({ ...params, isExport });

  if (isExport) {
    const csv = serializeRowsToCsv(
      [
        { key: "id", header: "ID Transaksi" },
        { key: "tanggal", header: "Tanggal" },
        { key: "jenis_pengeluaran", header: "Jenis Pengeluaran" },
        { key: "label_kategori", header: "Kategori" },
        { key: "keterangan", header: "Deskripsi" },
        { key: "nominal", header: "Nominal (Rp)" },
        { key: "metode_pembayaran", header: "Metode Pembayaran" },
        { key: "dicatat_oleh", header: "Dicatat Oleh" },
      ],
      result.items
    );
    return { isCsv: true, filename: "laporan-pengeluaran.csv", csv };
  }

  return {
    isCsv: false,
    data: {
      periode: buildPeriodMeta(params),
      ringkasan: result.ringkasan,
      items: result.items,
      pagination: buildPagination(params.page, params.limit, result.totalItems),
    },
  };
}

export async function generateLaporanLabaRugi(params) {
  const isExport = params.format === "csv";
  const result = await queryLaporanLabaRugi({ ...params, isExport });

  if (isExport) {
    const csv = serializeRowsToCsv(
      [
        { key: "tanggal", header: "Tanggal" },
        { key: "total_penjualan", header: "Penjualan Aktif (Rp)" },
        {
          key: "total_pembelian_bahan_baku",
          header: "Pembelian Bahan Baku (Rp)",
        },
        { key: "total_biaya_operasional", header: "Biaya Operasional (Rp)" },
        { key: "total_pengeluaran", header: "Total Pengeluaran (Rp)" },
        {
          key: "laba_rugi_operasional_harian",
          header: "Laba/Rugi Operasional Harian (Rp)",
        },
      ],
      result.items
    );
    return { isCsv: true, filename: "laporan-laba-rugi.csv", csv };
  }

  return {
    isCsv: false,
    data: {
      periode: buildPeriodMeta(params),
      ringkasan: result.ringkasan,
      items: result.items,
      pagination: buildPagination(params.page, params.limit, result.totalItems),
      definisi_metrik: DEFINISI_METRIK_KEUANGAN,
    },
  };
}

export async function generateLaporanProdukTerjual(params) {
  const isExport = params.format === "csv";
  const result = await queryLaporanProdukTerjual({ ...params, isExport });

  if (isExport) {
    const csv = serializeRowsToCsv(
      [
        { key: "nama_produk", header: "Nama Produk" },
        { key: "satuan_produk", header: "Satuan" },
        { key: "jumlah_transaksi", header: "Jumlah Transaksi" },
        { key: "total_pouch_terjual", header: "Total Terjual" },
        { key: "rata_rata_harga_satuan", header: "Rata-rata Harga Satuan (Rp)" },
        { key: "total_penjualan", header: "Total Penjualan (Rp)" },
        { key: "total_hpp_bahan", header: "Total HPP Bahan (Rp)" },
        { key: "estimasi_laba_kotor", header: "Estimasi Laba Kotor (Rp)" },
        { key: "kontribusi_penjualan_persen", header: "Kontribusi (%)" },
      ],
      result.items
    );
    return { isCsv: true, filename: "laporan-produk-terjual.csv", csv };
  }

  return {
    isCsv: false,
    data: {
      periode: buildPeriodMeta(params),
      ringkasan: result.ringkasan,
      items: result.items,
      pagination: buildPagination(params.page, params.limit, result.totalItems),
    },
  };
}
