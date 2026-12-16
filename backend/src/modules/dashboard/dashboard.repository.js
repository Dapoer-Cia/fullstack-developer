import pool from "../../config/database.js";
import { KATEGORI_BIAYA_LABELS } from "../biaya-operasional/biayaOperasional.validation.js";
import {
  roundTo2,
  toIsoDateOnly,
  toIsoTimestamp,
} from "../laporan/utils/reportHelpers.js";

function buildDateFilter(columnName, tanggalDari, tanggalSampai, startParamIdx = 1) {
  const clauses = [];
  const values = [];

  if (tanggalDari) {
    values.push(tanggalDari);
    clauses.push(`${columnName} >= $${startParamIdx + values.length - 1}::date`);
  }

  if (tanggalSampai) {
    values.push(tanggalSampai);
    clauses.push(`${columnName} <= $${startParamIdx + values.length - 1}::date`);
  }

  return {
    whereSql: clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "",
    andSql: clauses.length > 0 ? `AND ${clauses.join(" AND ")}` : "",
    values,
  };
}

export async function queryDashboardSummary({ tanggal_dari, tanggal_sampai }) {
  const salesFilter = buildDateFilter(
    "tanggal_penjualan",
    tanggal_dari,
    tanggal_sampai
  );
  const purchaseFilter = buildDateFilter(
    "tanggal_pembelian",
    tanggal_dari,
    tanggal_sampai
  );
  const expenseFilter = buildDateFilter(
    "tanggal_biaya",
    tanggal_dari,
    tanggal_sampai
  );
  const prodFilter = buildDateFilter(
    "tanggal_produksi",
    tanggal_dari,
    tanggal_sampai
  );

  const [salesRes, purchaseRes, expenseRes, prodRes, stockRes] =
    await Promise.all([
      pool.query(
        `SELECT
           COUNT(*) FILTER (WHERE status = 'selesai')::int AS jumlah_aktif,
           COUNT(*) FILTER (WHERE status = 'menunggu_konfirmasi')::int AS jumlah_menunggu_konfirmasi,
           COUNT(*) FILTER (WHERE status = 'dibatalkan')::int AS jumlah_dibatalkan,
           COALESCE(SUM(jumlah_terjual) FILTER (WHERE status = 'selesai'), 0)::int AS total_pouch_terjual,
           COALESCE(SUM(total_penjualan) FILTER (WHERE status = 'selesai'), 0) AS total_penjualan,
           COALESCE(SUM(total_hpp_bahan) FILTER (WHERE status = 'selesai'), 0) AS total_hpp_bahan_terjual
         FROM catatan_penjualan
         ${salesFilter.whereSql};`,
        salesFilter.values
      ),
      pool.query(
        `SELECT
           COUNT(*) FILTER (WHERE status = 'terkonfirmasi')::int AS jumlah_terkonfirmasi,
           COUNT(*) FILTER (WHERE status = 'dibatalkan')::int AS jumlah_dibatalkan,
           COALESCE(SUM(total_pembelian) FILTER (WHERE status = 'terkonfirmasi'), 0) AS total_pembelian
         FROM pencatatan_pembelian
         ${purchaseFilter.whereSql};`,
        purchaseFilter.values
      ),
      pool.query(
        `SELECT
           COUNT(*) FILTER (WHERE status = 'aktif')::int AS jumlah_aktif,
           COUNT(*) FILTER (WHERE status = 'dibatalkan')::int AS jumlah_dibatalkan,
           COALESCE(SUM(jumlah_biaya) FILTER (WHERE status = 'aktif'), 0) AS total_biaya_operasional
         FROM biaya_operasional
         ${expenseFilter.whereSql};`,
        expenseFilter.values
      ),
      pool.query(
        `SELECT
           COUNT(*) FILTER (WHERE status = 'direncanakan')::int AS batch_direncanakan,
           COUNT(*) FILTER (WHERE status = 'berlangsung')::int AS batch_berlangsung,
           COUNT(*) FILTER (WHERE status = 'selesai')::int AS batch_selesai,
           COUNT(*) FILTER (WHERE status = 'dibatalkan')::int AS batch_dibatalkan,
           COALESCE(SUM(jumlah_produksi) FILTER (WHERE status = 'selesai'), 0)::int AS total_pouch_diproduksi
         FROM batch_produksi
         ${prodFilter.whereSql};`,
        prodFilter.values
      ),
      pool.query(
        `SELECT
           COALESCE(SUM(bp.jumlah_produksi - COALESCE(terjual.qty, 0)), 0)::int AS total_stok_produk_jadi
         FROM batch_produksi bp
         LEFT JOIN (
           SELECT batch_produksi_id, SUM(jumlah_terjual)::int AS qty
           FROM catatan_penjualan
           WHERE status = 'selesai'
           GROUP BY batch_produksi_id
         ) terjual ON terjual.batch_produksi_id = bp.id
         WHERE bp.status = 'selesai';`
      ),
    ]);

  const s = salesRes.rows[0];
  const p = purchaseRes.rows[0];
  const e = expenseRes.rows[0];
  const pr = prodRes.rows[0];
  const st = stockRes.rows[0];

  const totalPenjualan = roundTo2(s.total_penjualan);
  const totalPembelianBahanBaku = roundTo2(p.total_pembelian);
  const totalBiayaOperasional = roundTo2(e.total_biaya_operasional);
  const totalPengeluaran = roundTo2(
    totalPembelianBahanBaku + totalBiayaOperasional
  );
  const labaRugiOperasional = roundTo2(totalPenjualan - totalPengeluaran);

  const totalHppBahanTerjual = roundTo2(s.total_hpp_bahan_terjual);
  const labaKotorPenjualan = roundTo2(totalPenjualan - totalHppBahanTerjual);
  const estimasiLabaOperasionalHpp = roundTo2(
    labaKotorPenjualan - totalBiayaOperasional
  );

  let statusLabaRugi = "impas";
  if (labaRugiOperasional > 0) statusLabaRugi = "laba";
  else if (labaRugiOperasional < 0) statusLabaRugi = "rugi";

  const jumlahPenjualanDibatalkan = Number(s.jumlah_dibatalkan);
  const jumlahPembelianDibatalkan = Number(p.jumlah_dibatalkan);
  const jumlahBiayaDibatalkan = Number(e.jumlah_dibatalkan);

  return {
    keuangan: {
      total_penjualan: totalPenjualan,
      total_pembelian_bahan_baku: totalPembelianBahanBaku,
      total_biaya_operasional: totalBiayaOperasional,
      total_pengeluaran: totalPengeluaran,
      laba_rugi_operasional: labaRugiOperasional,
      status_laba_rugi: statusLabaRugi,
      analisis_berbasis_hpp: {
        total_hpp_bahan_terjual: totalHppBahanTerjual,
        laba_kotor_penjualan: labaKotorPenjualan,
        estimasi_laba_operasional_hpp: estimasiLabaOperasionalHpp,
      },
    },
    transaksi: {
      jumlah_transaksi_penjualan: Number(s.jumlah_aktif),
      jumlah_transaksi_penjualan_menunggu_konfirmasi: Number(
        s.jumlah_menunggu_konfirmasi
      ),
      jumlah_transaksi_penjualan_dibatalkan: jumlahPenjualanDibatalkan,
      total_pouch_terjual: Number(s.total_pouch_terjual),
      jumlah_pembelian_terkonfirmasi: Number(p.jumlah_terkonfirmasi),
      jumlah_pembelian_dibatalkan: jumlahPembelianDibatalkan,
      jumlah_biaya_operasional_aktif: Number(e.jumlah_aktif),
      jumlah_biaya_operasional_dibatalkan: jumlahBiayaDibatalkan,
      total_transaksi_dibatalkan:
        jumlahPenjualanDibatalkan +
        jumlahPembelianDibatalkan +
        jumlahBiayaDibatalkan,
    },
    produksi: {
      jumlah_batch_direncanakan: Number(pr.batch_direncanakan),
      jumlah_batch_berlangsung: Number(pr.batch_berlangsung),
      jumlah_batch_selesai: Number(pr.batch_selesai),
      jumlah_batch_dibatalkan: Number(pr.batch_dibatalkan),
      total_pouch_diproduksi: Number(pr.total_pouch_diproduksi),
      stok_produk_jadi_tersedia_saat_ini: Number(st.total_stok_produk_jadi),
    },
  };
}

export async function queryDashboardCharts({ tanggal_dari, tanggal_sampai }) {
  const salesFilter = buildDateFilter(
    "cp.tanggal_penjualan",
    tanggal_dari,
    tanggal_sampai
  );
  const purchaseFilter = buildDateFilter(
    "pp.tanggal_pembelian",
    tanggal_dari,
    tanggal_sampai
  );
  const expenseFilter = buildDateFilter(
    "bo.tanggal_biaya",
    tanggal_dari,
    tanggal_sampai
  );

  const [dailySalesRes, dailyPurchaseRes, dailyExpenseRes, productSalesRes, categoryExpenseRes] =
    await Promise.all([
      pool.query(
        `SELECT
           cp.tanggal_penjualan AS tanggal,
           COALESCE(SUM(cp.total_penjualan), 0) AS total_penjualan,
           COALESCE(SUM(cp.jumlah_terjual), 0)::int AS total_pouch
         FROM catatan_penjualan cp
         WHERE cp.status = 'selesai' ${salesFilter.andSql}
         GROUP BY cp.tanggal_penjualan
         ORDER BY cp.tanggal_penjualan ASC;`,
        salesFilter.values
      ),
      pool.query(
        `SELECT
           pp.tanggal_pembelian AS tanggal,
           COALESCE(SUM(pp.total_pembelian), 0) AS total_pembelian
         FROM pencatatan_pembelian pp
         WHERE pp.status = 'terkonfirmasi' ${purchaseFilter.andSql}
         GROUP BY pp.tanggal_pembelian
         ORDER BY pp.tanggal_pembelian ASC;`,
        purchaseFilter.values
      ),
      pool.query(
        `SELECT
           bo.tanggal_biaya AS tanggal,
           COALESCE(SUM(bo.jumlah_biaya), 0) AS total_biaya
         FROM biaya_operasional bo
         WHERE bo.status = 'aktif' ${expenseFilter.andSql}
         GROUP BY bo.tanggal_biaya
         ORDER BY bo.tanggal_biaya ASC;`,
        expenseFilter.values
      ),
      pool.query(
        `SELECT
           p.id AS produk_id,
           p.nama_produk,
           COALESCE(SUM(cp.jumlah_terjual), 0)::int AS total_pouch_terjual,
           COALESCE(SUM(cp.total_penjualan), 0) AS total_penjualan
         FROM catatan_penjualan cp
         JOIN produk p ON p.id = cp.produk_id
         WHERE cp.status = 'selesai' ${salesFilter.andSql}
         GROUP BY p.id, p.nama_produk
         ORDER BY total_penjualan DESC, p.nama_produk ASC;`,
        salesFilter.values
      ),
      pool.query(
        `SELECT
           bo.kategori,
           COUNT(*)::int AS jumlah_transaksi,
           COALESCE(SUM(bo.jumlah_biaya), 0) AS total_biaya
         FROM biaya_operasional bo
         WHERE bo.status = 'aktif' ${expenseFilter.andSql}
         GROUP BY bo.kategori
         ORDER BY total_biaya DESC, bo.kategori ASC;`,
        expenseFilter.values
      ),
    ]);

  const salesByDate = new Map();
  for (const r of dailySalesRes.rows) {
    salesByDate.set(toIsoDateOnly(r.tanggal), {
      penjualan: roundTo2(r.total_penjualan),
      pouch: Number(r.total_pouch),
    });
  }

  const purchaseByDate = new Map();
  for (const r of dailyPurchaseRes.rows) {
    purchaseByDate.set(toIsoDateOnly(r.tanggal), roundTo2(r.total_pembelian));
  }

  const expenseByDate = new Map();
  for (const r of dailyExpenseRes.rows) {
    expenseByDate.set(toIsoDateOnly(r.tanggal), roundTo2(r.total_biaya));
  }

  const salesLabels = [...salesByDate.keys()].sort();
  const expenditureDates = [
    ...new Set([...purchaseByDate.keys(), ...expenseByDate.keys()]),
  ].sort();
  const combinedDates = [
    ...new Set([...salesLabels, ...expenditureDates]),
  ].sort();

  const penjualanBerdasarkanTanggal = {
    labels: salesLabels,
    datasets: [
      {
        label: "Penjualan",
        data: salesLabels.map((d) => salesByDate.get(d)?.penjualan ?? 0),
      },
    ],
  };

  const pengeluaranBerdasarkanTanggal = {
    labels: expenditureDates,
    datasets: [
      {
        label: "Pengeluaran Total",
        data: expenditureDates.map((d) =>
          roundTo2((purchaseByDate.get(d) ?? 0) + (expenseByDate.get(d) ?? 0))
        ),
      },
      {
        label: "Pembelian Bahan Baku",
        data: expenditureDates.map((d) => purchaseByDate.get(d) ?? 0),
      },
      {
        label: "Biaya Operasional",
        data: expenditureDates.map((d) => expenseByDate.get(d) ?? 0),
      },
    ],
  };

  const perbandinganPenjualanDanPengeluaran = {
    labels: combinedDates,
    datasets: [
      {
        label: "Penjualan",
        data: combinedDates.map((d) => salesByDate.get(d)?.penjualan ?? 0),
      },
      {
        label: "Pengeluaran",
        data: combinedDates.map((d) =>
          roundTo2((purchaseByDate.get(d) ?? 0) + (expenseByDate.get(d) ?? 0))
        ),
      },
    ],
  };

  const productItems = productSalesRes.rows.map((r) => ({
    produk_id: r.produk_id,
    nama_produk: r.nama_produk,
    total_pouch_terjual: Number(r.total_pouch_terjual),
    total_penjualan: roundTo2(r.total_penjualan),
  }));

  const penjualanBerdasarkanProduk = {
    labels: productItems.map((i) => i.nama_produk),
    datasets: [
      {
        label: "Penjualan",
        data: productItems.map((i) => i.total_penjualan),
      },
      {
        label: "Jumlah Terjual (Pouch)",
        data: productItems.map((i) => i.total_pouch_terjual),
      },
    ],
    items: productItems,
  };

  const categoryItems = categoryExpenseRes.rows.map((r) => ({
    kategori: r.kategori,
    label_kategori: KATEGORI_BIAYA_LABELS[r.kategori] || r.kategori,
    jumlah_transaksi: Number(r.jumlah_transaksi),
    total_biaya: roundTo2(r.total_biaya),
  }));

  const biayaBerdasarkanKategori = {
    labels: categoryItems.map((i) => i.label_kategori),
    datasets: [
      {
        label: "Biaya Operasional",
        data: categoryItems.map((i) => i.total_biaya),
      },
    ],
    items: categoryItems,
  };

  return {
    penjualan_berdasarkan_tanggal: penjualanBerdasarkanTanggal,
    pengeluaran_berdasarkan_tanggal: pengeluaranBerdasarkanTanggal,
    perbandingan_penjualan_pengeluaran: perbandinganPenjualanDanPengeluaran,
    penjualan_berdasarkan_produk: penjualanBerdasarkanProduk,
    biaya_berdasarkan_kategori: biayaBerdasarkanKategori,
  };
}

export async function queryRecentTransactions({
  tanggal_dari,
  tanggal_sampai,
  limit,
}) {
  const values = [];
  let dateStartIdx = null;
  let dateEndIdx = null;

  if (tanggal_dari) {
    values.push(tanggal_dari);
    dateStartIdx = values.length;
  }
  if (tanggal_sampai) {
    values.push(tanggal_sampai);
    dateEndIdx = values.length;
  }
  values.push(limit);
  const limitIdx = values.length;

  const salesCond = [
    dateStartIdx ? `cp.tanggal_penjualan >= $${dateStartIdx}::date` : null,
    dateEndIdx ? `cp.tanggal_penjualan <= $${dateEndIdx}::date` : null,
  ]
    .filter(Boolean)
    .join(" AND ");

  const purchCond = [
    dateStartIdx ? `pp.tanggal_pembelian >= $${dateStartIdx}::date` : null,
    dateEndIdx ? `pp.tanggal_pembelian <= $${dateEndIdx}::date` : null,
  ]
    .filter(Boolean)
    .join(" AND ");

  const expCond = [
    dateStartIdx ? `bo.tanggal_biaya >= $${dateStartIdx}::date` : null,
    dateEndIdx ? `bo.tanggal_biaya <= $${dateEndIdx}::date` : null,
  ]
    .filter(Boolean)
    .join(" AND ");

  const result = await pool.query(
    `SELECT * FROM (
       SELECT
         cp.id,
         'penjualan'::text AS jenis_transaksi,
         'masuk'::text AS arah_kas,
         cp.tanggal_penjualan AS tanggal,
         (p.nama_produk || ' (' || cp.jumlah_terjual || ' ' || p.satuan_produk || ' - ' || cp.kanal_penjualan || ')') AS deskripsi,
         cp.total_penjualan AS nominal,
         cp.status,
         cp.dibuat_pada
       FROM catatan_penjualan cp
       JOIN produk p ON p.id = cp.produk_id
       ${salesCond ? `WHERE ${salesCond}` : ""}

       UNION ALL

       SELECT
         pp.id,
         'pembelian_bahan_baku'::text AS jenis_transaksi,
         'keluar'::text AS arah_kas,
         pp.tanggal_pembelian AS tanggal,
         ('Pembelian Bahan Baku' || COALESCE(' - ' || pp.nama_pemasok, '')) AS deskripsi,
         pp.total_pembelian AS nominal,
         pp.status,
         pp.dibuat_pada
       FROM pencatatan_pembelian pp
       ${purchCond ? `WHERE ${purchCond}` : ""}

       UNION ALL

       SELECT
         bo.id,
         'biaya_operasional'::text AS jenis_transaksi,
         'keluar'::text AS arah_kas,
         bo.tanggal_biaya AS tanggal,
         ('[' || bo.kategori || '] ' || bo.keterangan) AS deskripsi,
         bo.jumlah_biaya AS nominal,
         bo.status,
         bo.dibuat_pada
       FROM biaya_operasional bo
       ${expCond ? `WHERE ${expCond}` : ""}
     ) gabungan
     ORDER BY gabungan.dibuat_pada DESC, gabungan.id DESC
     LIMIT $${limitIdx};`,
    values
  );

  return result.rows.map((r) => ({
    id: r.id,
    jenis_transaksi: r.jenis_transaksi,
    arah_kas: r.arah_kas,
    tanggal: toIsoDateOnly(r.tanggal),
    deskripsi: r.deskripsi,
    nominal: roundTo2(r.nominal),
    status: r.status,
    dibuat_pada: toIsoTimestamp(r.dibuat_pada),
  }));
}
