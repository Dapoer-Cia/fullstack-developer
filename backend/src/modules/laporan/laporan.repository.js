import pool from "../../config/database.js";
import { KATEGORI_BIAYA_LABELS } from "../biaya-operasional/biayaOperasional.validation.js";
import { mapBiayaRow } from "../biaya-operasional/biayaOperasional.repository.js";
import { mapPenjualanRow } from "../penjualan/penjualan.repository.js";
import {
  roundTo2,
  toIsoDateOnly,
  toIsoTimestamp,
} from "./utils/reportHelpers.js";

const CSV_EXPORT_MAX_ROWS = 10000;

export async function queryLaporanPenjualan({
  tanggal_dari,
  tanggal_sampai,
  produk_id,
  kanal_penjualan,
  status,
  page,
  limit,
  isExport = false,
}) {
  const baseConds = [];
  const baseValues = [];

  if (tanggal_dari) {
    baseValues.push(tanggal_dari);
    baseConds.push(`cp.tanggal_penjualan >= $${baseValues.length}::date`);
  }
  if (tanggal_sampai) {
    baseValues.push(tanggal_sampai);
    baseConds.push(`cp.tanggal_penjualan <= $${baseValues.length}::date`);
  }
  if (produk_id) {
    baseValues.push(produk_id);
    baseConds.push(`cp.produk_id = $${baseValues.length}`);
  }
  if (kanal_penjualan) {
    baseValues.push(kanal_penjualan);
    baseConds.push(
      `LOWER(btrim(cp.kanal_penjualan)) = LOWER(btrim($${baseValues.length}))`
    );
  }

  const baseWhere =
    baseConds.length > 0 ? `WHERE ${baseConds.join(" AND ")}` : "";

  const listConds = [...baseConds];
  const listValues = [...baseValues];
  if (status && status !== "semua") {
    listValues.push(status);
    listConds.push(`cp.status = $${listValues.length}`);
  }
  const listWhere =
    listConds.length > 0 ? `WHERE ${listConds.join(" AND ")}` : "";

  const [summaryRes, countRes] = await Promise.all([
    pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE cp.status = 'selesai')::int AS jumlah_transaksi_aktif,
         COUNT(*) FILTER (WHERE cp.status = 'dibatalkan')::int AS jumlah_transaksi_dibatalkan,
         COALESCE(SUM(cp.jumlah_terjual) FILTER (WHERE cp.status = 'selesai'), 0)::int AS total_pouch_terjual,
         COALESCE(SUM(cp.total_penjualan) FILTER (WHERE cp.status = 'selesai'), 0) AS total_penjualan_aktif,
         COALESCE(SUM(cp.total_penjualan) FILTER (WHERE cp.status = 'dibatalkan'), 0) AS nilai_penjualan_dibatalkan,
         COALESCE(SUM(cp.total_hpp_bahan) FILTER (WHERE cp.status = 'selesai'), 0) AS total_hpp_bahan_terjual
       FROM catatan_penjualan cp
       ${baseWhere};`,
      baseValues
    ),
    pool.query(
      `SELECT COUNT(*)::int AS total FROM catatan_penjualan cp ${listWhere};`,
      listValues
    ),
  ]);

  const effectiveLimit = isExport ? CSV_EXPORT_MAX_ROWS : limit;
  const effectiveOffset = isExport ? 0 : (page - 1) * limit;

  const dataRes = await pool.query(
    `SELECT
       cp.*,
       p.nama_produk,
       p.satuan_produk,
       bp.kode_batch,
       bp.tanggal_produksi,
       pa.nama AS admin_nama
     FROM catatan_penjualan cp
     JOIN produk p ON p.id = cp.produk_id
     JOIN batch_produksi bp ON bp.id = cp.batch_produksi_id
     JOIN pengguna_admin pa ON pa.id = cp.pengguna_admin_id
     ${listWhere}
     ORDER BY cp.tanggal_penjualan DESC, cp.dibuat_pada DESC, cp.id DESC
     LIMIT $${listValues.length + 1} OFFSET $${listValues.length + 2};`,
    [...listValues, effectiveLimit, effectiveOffset]
  );

  const s = summaryRes.rows[0];
  const totalPenjualanAktif = roundTo2(s.total_penjualan_aktif);
  const totalHppBahan = roundTo2(s.total_hpp_bahan_terjual);
  const jumlahAktif = Number(s.jumlah_transaksi_aktif);

  return {
    ringkasan: {
      jumlah_transaksi_aktif: jumlahAktif,
      jumlah_transaksi_dibatalkan: Number(s.jumlah_transaksi_dibatalkan),
      total_pouch_terjual: Number(s.total_pouch_terjual),
      total_penjualan: totalPenjualanAktif,
      rata_rata_nilai_transaksi:
        jumlahAktif > 0 ? roundTo2(totalPenjualanAktif / jumlahAktif) : 0,
      nilai_penjualan_dibatalkan: roundTo2(s.nilai_penjualan_dibatalkan),
      total_hpp_bahan_terjual: totalHppBahan,
      estimasi_laba_kotor: roundTo2(totalPenjualanAktif - totalHppBahan),
    },
    items: dataRes.rows.map(mapPenjualanRow),
    totalItems: countRes.rows[0]?.total ?? 0,
  };
}

export async function queryLaporanPembelian({
  tanggal_dari,
  tanggal_sampai,
  bahan_baku_id,
  nama_pemasok,
  status,
  page,
  limit,
  isExport = false,
}) {
  const baseConds = [];
  const baseValues = [];

  if (tanggal_dari) {
    baseValues.push(tanggal_dari);
    baseConds.push(`pp.tanggal_pembelian >= $${baseValues.length}::date`);
  }
  if (tanggal_sampai) {
    baseValues.push(tanggal_sampai);
    baseConds.push(`pp.tanggal_pembelian <= $${baseValues.length}::date`);
  }
  if (nama_pemasok) {
    baseValues.push(`%${nama_pemasok}%`);
    baseConds.push(`COALESCE(pp.nama_pemasok, '') ILIKE $${baseValues.length}`);
  }
  if (bahan_baku_id) {
    baseValues.push(bahan_baku_id);
    baseConds.push(
      `EXISTS (SELECT 1 FROM detail_pembelian dp WHERE dp.pembelian_id = pp.id AND dp.bahan_baku_id = $${baseValues.length})`
    );
  }

  const baseWhere =
    baseConds.length > 0 ? `WHERE ${baseConds.join(" AND ")}` : "";

  const listConds = [...baseConds];
  const listValues = [...baseValues];
  if (status && status !== "semua") {
    listValues.push(status);
    listConds.push(`pp.status = $${listValues.length}`);
  }
  const listWhere =
    listConds.length > 0 ? `WHERE ${listConds.join(" AND ")}` : "";

  const [summaryRes, countRes] = await Promise.all([
    pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE pp.status = 'terkonfirmasi')::int AS jumlah_terkonfirmasi,
         COUNT(*) FILTER (WHERE pp.status = 'dibatalkan')::int AS jumlah_dibatalkan,
         COALESCE(SUM(pp.total_pembelian) FILTER (WHERE pp.status = 'terkonfirmasi'), 0) AS total_pembelian_bahan_baku
       FROM pencatatan_pembelian pp
       ${baseWhere};`,
      baseValues
    ),
    pool.query(
      `SELECT COUNT(*)::int AS total FROM pencatatan_pembelian pp ${listWhere};`,
      listValues
    ),
  ]);

  const effectiveLimit = isExport ? CSV_EXPORT_MAX_ROWS : limit;
  const effectiveOffset = isExport ? 0 : (page - 1) * limit;

  const dataRes = await pool.query(
    `SELECT
       pp.id,
       pp.tanggal_pembelian,
       pp.metode_input,
       pp.nama_pemasok,
       pp.metode_pembayaran,
       pp.status,
       pp.total_pembelian,
       pp.catatan,
       pp.dikonfirmasi_pada,
       pp.dibuat_pada,
       pa.nama AS admin_nama,
       (SELECT COUNT(*)::int FROM detail_pembelian dp WHERE dp.pembelian_id = pp.id) AS jumlah_item
     FROM pencatatan_pembelian pp
     JOIN pengguna_admin pa ON pa.id = pp.pengguna_admin_id
     ${listWhere}
     ORDER BY pp.tanggal_pembelian DESC, pp.dibuat_pada DESC, pp.id DESC
     LIMIT $${listValues.length + 1} OFFSET $${listValues.length + 2};`,
    [...listValues, effectiveLimit, effectiveOffset]
  );

  const s = summaryRes.rows[0];
  return {
    ringkasan: {
      jumlah_pembelian_terkonfirmasi: Number(s.jumlah_terkonfirmasi),
      jumlah_pembelian_dibatalkan: Number(s.jumlah_dibatalkan),
      total_pembelian_bahan_baku: roundTo2(s.total_pembelian_bahan_baku),
    },
    items: dataRes.rows.map((r) => ({
      id: r.id,
      tanggal_pembelian: toIsoDateOnly(r.tanggal_pembelian),
      metode_input: r.metode_input,
      nama_pemasok: r.nama_pemasok ?? null,
      metode_pembayaran: r.metode_pembayaran ?? null,
      jumlah_item: Number(r.jumlah_item),
      total_pembelian: roundTo2(r.total_pembelian),
      status: r.status,
      catatan: r.catatan ?? null,
      dicatat_oleh: r.admin_nama,
      dikonfirmasi_pada: toIsoTimestamp(r.dikonfirmasi_pada),
      dibuat_pada: toIsoTimestamp(r.dibuat_pada),
    })),
    totalItems: countRes.rows[0]?.total ?? 0,
  };
}

export async function queryLaporanBiayaOperasional({
  tanggal_dari,
  tanggal_sampai,
  kategori,
  status,
  page,
  limit,
  isExport = false,
}) {
  const baseConds = [];
  const baseValues = [];

  if (tanggal_dari) {
    baseValues.push(tanggal_dari);
    baseConds.push(`bo.tanggal_biaya >= $${baseValues.length}::date`);
  }
  if (tanggal_sampai) {
    baseValues.push(tanggal_sampai);
    baseConds.push(`bo.tanggal_biaya <= $${baseValues.length}::date`);
  }
  if (kategori) {
    baseValues.push(kategori);
    baseConds.push(`bo.kategori = $${baseValues.length}`);
  }

  const baseWhere =
    baseConds.length > 0 ? `WHERE ${baseConds.join(" AND ")}` : "";

  const listConds = [...baseConds];
  const listValues = [...baseValues];
  if (status && status !== "semua") {
    listValues.push(status);
    listConds.push(`bo.status = $${listValues.length}`);
  }
  const listWhere =
    listConds.length > 0 ? `WHERE ${listConds.join(" AND ")}` : "";

  const catConds = [...baseConds, `bo.status = 'aktif'`];
  const catWhere = `WHERE ${catConds.join(" AND ")}`;

  const [summaryRes, catRes, countRes] = await Promise.all([
    pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE bo.status = 'aktif')::int AS jumlah_aktif,
         COUNT(*) FILTER (WHERE bo.status = 'dibatalkan')::int AS jumlah_dibatalkan,
         COALESCE(SUM(bo.jumlah_biaya) FILTER (WHERE bo.status = 'aktif'), 0) AS total_biaya_operasional,
         COALESCE(SUM(bo.jumlah_biaya) FILTER (WHERE bo.status = 'dibatalkan'), 0) AS nilai_biaya_dibatalkan
       FROM biaya_operasional bo
       ${baseWhere};`,
      baseValues
    ),
    pool.query(
      `SELECT
         bo.kategori,
         COUNT(*)::int AS jumlah_transaksi,
         COALESCE(SUM(bo.jumlah_biaya), 0) AS total_biaya
       FROM biaya_operasional bo
       ${catWhere}
       GROUP BY bo.kategori
       ORDER BY total_biaya DESC, bo.kategori ASC;`,
      baseValues
    ),
    pool.query(
      `SELECT COUNT(*)::int AS total FROM biaya_operasional bo ${listWhere};`,
      listValues
    ),
  ]);

  const effectiveLimit = isExport ? CSV_EXPORT_MAX_ROWS : limit;
  const effectiveOffset = isExport ? 0 : (page - 1) * limit;

  const dataRes = await pool.query(
    `SELECT
       bo.*,
       pa.nama AS admin_nama,
       bp.kode_batch
     FROM biaya_operasional bo
     JOIN pengguna_admin pa ON pa.id = bo.pengguna_admin_id
     LEFT JOIN batch_produksi bp ON bp.id = bo.batch_produksi_id
     ${listWhere}
     ORDER BY bo.tanggal_biaya DESC, bo.dibuat_pada DESC, bo.id DESC
     LIMIT $${listValues.length + 1} OFFSET $${listValues.length + 2};`,
    [...listValues, effectiveLimit, effectiveOffset]
  );

  const s = summaryRes.rows[0];
  return {
    ringkasan: {
      jumlah_transaksi_aktif: Number(s.jumlah_aktif),
      jumlah_transaksi_dibatalkan: Number(s.jumlah_dibatalkan),
      total_biaya_operasional: roundTo2(s.total_biaya_operasional),
      nilai_biaya_dibatalkan: roundTo2(s.nilai_biaya_dibatalkan),
      per_kategori: catRes.rows.map((r) => ({
        kategori: r.kategori,
        label_kategori: KATEGORI_BIAYA_LABELS[r.kategori] || r.kategori,
        jumlah_transaksi: Number(r.jumlah_transaksi),
        total_biaya: roundTo2(r.total_biaya),
      })),
    },
    items: dataRes.rows.map(mapBiayaRow),
    totalItems: countRes.rows[0]?.total ?? 0,
  };
}

export async function queryLaporanPengeluaran({
  tanggal_dari,
  tanggal_sampai,
  jenis_pengeluaran,
  kategori,
  page,
  limit,
  isExport = false,
}) {
  const values = [];
  let dariIdx = null;
  let sampaiIdx = null;
  let katIdx = null;
  let jenisIdx = null;

  if (tanggal_dari) {
    values.push(tanggal_dari);
    dariIdx = values.length;
  }
  if (tanggal_sampai) {
    values.push(tanggal_sampai);
    sampaiIdx = values.length;
  }
  if (kategori) {
    values.push(kategori);
    katIdx = values.length;
  }
  if (jenis_pengeluaran) {
    values.push(jenis_pengeluaran);
    jenisIdx = values.length;
  }

  const purchConds = [`pp.status = 'terkonfirmasi'`];
  if (dariIdx) purchConds.push(`pp.tanggal_pembelian >= $${dariIdx}::date`);
  if (sampaiIdx) purchConds.push(`pp.tanggal_pembelian <= $${sampaiIdx}::date`);
  // If filtering specifically by an operational expense category, exclude raw material purchases unless jenis_pengeluaran isn't constrained
  if (katIdx) purchConds.push(`FALSE`);

  const expConds = [`bo.status = 'aktif'`];
  if (dariIdx) expConds.push(`bo.tanggal_biaya >= $${dariIdx}::date`);
  if (sampaiIdx) expConds.push(`bo.tanggal_biaya <= $${sampaiIdx}::date`);
  if (katIdx) expConds.push(`bo.kategori = $${katIdx}`);

  const unionCte = `
    WITH pengeluaran_gabungan AS (
      SELECT
        pp.id,
        'pembelian_bahan_baku'::text AS jenis_pengeluaran,
        'bahan_baku'::text AS kategori,
        pp.tanggal_pembelian AS tanggal,
        ('Pembelian Bahan Baku' || COALESCE(' (' || pp.nama_pemasok || ')', '')) AS keterangan,
        pp.total_pembelian AS nominal,
        pp.metode_pembayaran,
        pa.nama AS dicatat_oleh,
        pp.dibuat_pada
      FROM pencatatan_pembelian pp
      JOIN pengguna_admin pa ON pa.id = pp.pengguna_admin_id
      WHERE ${purchConds.join(" AND ")}

      UNION ALL

      SELECT
        bo.id,
        'biaya_operasional'::text AS jenis_pengeluaran,
        bo.kategori,
        bo.tanggal_biaya AS tanggal,
        bo.keterangan,
        bo.jumlah_biaya AS nominal,
        bo.metode_pembayaran,
        pa.nama AS dicatat_oleh,
        bo.dibuat_pada
      FROM biaya_operasional bo
      JOIN pengguna_admin pa ON pa.id = bo.pengguna_admin_id
      WHERE ${expConds.join(" AND ")}
    )
  `;

  const outerWhere = jenisIdx
    ? `WHERE pg.jenis_pengeluaran = $${jenisIdx}`
    : "";

  const summaryRes = await pool.query(
    `${unionCte}
     SELECT
       COUNT(*)::int AS total_items,
       COUNT(*) FILTER (WHERE pg.jenis_pengeluaran = 'pembelian_bahan_baku')::int AS jumlah_pembelian,
       COUNT(*) FILTER (WHERE pg.jenis_pengeluaran = 'biaya_operasional')::int AS jumlah_biaya_operasional,
       COALESCE(SUM(pg.nominal) FILTER (WHERE pg.jenis_pengeluaran = 'pembelian_bahan_baku'), 0) AS total_pembelian_bahan_baku,
       COALESCE(SUM(pg.nominal) FILTER (WHERE pg.jenis_pengeluaran = 'biaya_operasional'), 0) AS total_biaya_operasional,
       COALESCE(SUM(pg.nominal), 0) AS total_pengeluaran
     FROM pengeluaran_gabungan pg
     ${outerWhere};`,
    values
  );

  const effectiveLimit = isExport ? CSV_EXPORT_MAX_ROWS : limit;
  const effectiveOffset = isExport ? 0 : (page - 1) * limit;

  const dataRes = await pool.query(
    `${unionCte}
     SELECT pg.*
     FROM pengeluaran_gabungan pg
     ${outerWhere}
     ORDER BY pg.tanggal DESC, pg.dibuat_pada DESC, pg.id DESC
     LIMIT $${values.length + 1} OFFSET $${values.length + 2};`,
    [...values, effectiveLimit, effectiveOffset]
  );

  const s = summaryRes.rows[0];
  const totalPembelian = roundTo2(s.total_pembelian_bahan_baku);
  const totalBiaya = roundTo2(s.total_biaya_operasional);
  const totalPengeluaran = roundTo2(s.total_pengeluaran);

  return {
    ringkasan: {
      jumlah_transaksi_pembelian: Number(s.jumlah_pembelian),
      jumlah_transaksi_biaya_operasional: Number(s.jumlah_biaya_operasional),
      total_pembelian_bahan_baku: totalPembelian,
      total_biaya_operasional: totalBiaya,
      total_pengeluaran: totalPengeluaran,
      proporsi_pembelian_persen:
        totalPengeluaran > 0
          ? roundTo2((totalPembelian / totalPengeluaran) * 100)
          : 0,
      proporsi_biaya_operasional_persen:
        totalPengeluaran > 0
          ? roundTo2((totalBiaya / totalPengeluaran) * 100)
          : 0,
    },
    items: dataRes.rows.map((r) => ({
      id: r.id,
      jenis_pengeluaran: r.jenis_pengeluaran,
      kategori: r.kategori,
      label_kategori:
        r.kategori === "bahan_baku"
          ? "Pembelian Bahan Baku"
          : KATEGORI_BIAYA_LABELS[r.kategori] || r.kategori,
      tanggal: toIsoDateOnly(r.tanggal),
      keterangan: r.keterangan,
      nominal: roundTo2(r.nominal),
      metode_pembayaran: r.metode_pembayaran ?? null,
      dicatat_oleh: r.dicatat_oleh,
      dibuat_pada: toIsoTimestamp(r.dibuat_pada),
    })),
    totalItems: Number(s.total_items),
  };
}

export async function queryLaporanLabaRugi({
  tanggal_dari,
  tanggal_sampai,
  page,
  limit,
  isExport = false,
}) {
  const values = [];
  let dariIdx = null;
  let sampaiIdx = null;

  if (tanggal_dari) {
    values.push(tanggal_dari);
    dariIdx = values.length;
  }
  if (tanggal_sampai) {
    values.push(tanggal_sampai);
    sampaiIdx = values.length;
  }

  const salesConds = [`cp.status = 'selesai'`];
  const purchConds = [`pp.status = 'terkonfirmasi'`];
  const expConds = [`bo.status = 'aktif'`];

  if (dariIdx) {
    salesConds.push(`cp.tanggal_penjualan >= $${dariIdx}::date`);
    purchConds.push(`pp.tanggal_pembelian >= $${dariIdx}::date`);
    expConds.push(`bo.tanggal_biaya >= $${dariIdx}::date`);
  }
  if (sampaiIdx) {
    salesConds.push(`cp.tanggal_penjualan <= $${sampaiIdx}::date`);
    purchConds.push(`pp.tanggal_pembelian <= $${sampaiIdx}::date`);
    expConds.push(`bo.tanggal_biaya <= $${sampaiIdx}::date`);
  }

  const dailyCte = `
    WITH rekap_harian AS (
      SELECT
        tanggal,
        COALESCE(SUM(penjualan), 0) AS total_penjualan,
        COALESCE(SUM(hpp_bahan), 0) AS total_hpp_bahan_terjual,
        COALESCE(SUM(pembelian), 0) AS total_pembelian_bahan_baku,
        COALESCE(SUM(biaya_op), 0) AS total_biaya_operasional
      FROM (
        SELECT
          cp.tanggal_penjualan AS tanggal,
          cp.total_penjualan AS penjualan,
          cp.total_hpp_bahan AS hpp_bahan,
          0::numeric AS pembelian,
          0::numeric AS biaya_op
        FROM catatan_penjualan cp
        WHERE ${salesConds.join(" AND ")}

        UNION ALL

        SELECT
          pp.tanggal_pembelian AS tanggal,
          0::numeric AS penjualan,
          0::numeric AS hpp_bahan,
          pp.total_pembelian AS pembelian,
          0::numeric AS biaya_op
        FROM pencatatan_pembelian pp
        WHERE ${purchConds.join(" AND ")}

        UNION ALL

        SELECT
          bo.tanggal_biaya AS tanggal,
          0::numeric AS penjualan,
          0::numeric AS hpp_bahan,
          0::numeric AS pembelian,
          bo.jumlah_biaya AS biaya_op
        FROM biaya_operasional bo
        WHERE ${expConds.join(" AND ")}
      ) arus
      GROUP BY tanggal
    )
  `;

  const effectiveLimit = isExport ? CSV_EXPORT_MAX_ROWS : limit;
  const effectiveOffset = isExport ? 0 : (page - 1) * limit;

  const [totalsRes, catRes, dailyRes] = await Promise.all([
    pool.query(
      `${dailyCte}
       SELECT
         COUNT(*)::int AS total_hari_aktif,
         COALESCE(SUM(total_penjualan), 0) AS total_penjualan,
         COALESCE(SUM(total_hpp_bahan_terjual), 0) AS total_hpp_bahan_terjual,
         COALESCE(SUM(total_pembelian_bahan_baku), 0) AS total_pembelian_bahan_baku,
         COALESCE(SUM(total_biaya_operasional), 0) AS total_biaya_operasional
       FROM rekap_harian;`,
      values
    ),
    pool.query(
      `SELECT
         bo.kategori,
         COUNT(*)::int AS jumlah_transaksi,
         COALESCE(SUM(bo.jumlah_biaya), 0) AS total_biaya
       FROM biaya_operasional bo
       WHERE ${expConds.join(" AND ")}
       GROUP BY bo.kategori
       ORDER BY total_biaya DESC, bo.kategori ASC;`,
      values
    ),
    pool.query(
      `${dailyCte}
       SELECT *
       FROM rekap_harian
       ORDER BY tanggal DESC
       LIMIT $${values.length + 1} OFFSET $${values.length + 2};`,
      [...values, effectiveLimit, effectiveOffset]
    ),
  ]);

  const t = totalsRes.rows[0];
  const totalPenjualan = roundTo2(t.total_penjualan);
  const totalPembelian = roundTo2(t.total_pembelian_bahan_baku);
  const totalBiayaOperasional = roundTo2(t.total_biaya_operasional);
  const totalPengeluaran = roundTo2(totalPembelian + totalBiayaOperasional);
  const labaRugiOperasional = roundTo2(totalPenjualan - totalPengeluaran);

  const totalHppBahanTerjual = roundTo2(t.total_hpp_bahan_terjual);
  const labaKotorPenjualan = roundTo2(totalPenjualan - totalHppBahanTerjual);
  const estimasiLabaOperasionalHpp = roundTo2(
    labaKotorPenjualan - totalBiayaOperasional
  );

  let statusLabaRugi = "impas";
  if (labaRugiOperasional > 0) statusLabaRugi = "laba";
  else if (labaRugiOperasional < 0) statusLabaRugi = "rugi";

  const items = dailyRes.rows.map((r) => {
    const penj = roundTo2(r.total_penjualan);
    const pemb = roundTo2(r.total_pembelian_bahan_baku);
    const biaya = roundTo2(r.total_biaya_operasional);
    const peng = roundTo2(pemb + biaya);
    return {
      tanggal: toIsoDateOnly(r.tanggal),
      total_penjualan: penj,
      total_pembelian_bahan_baku: pemb,
      total_biaya_operasional: biaya,
      total_pengeluaran: peng,
      laba_rugi_operasional_harian: roundTo2(penj - peng),
    };
  });

  return {
    ringkasan: {
      total_penjualan: totalPenjualan,
      total_pembelian_bahan_baku: totalPembelian,
      total_biaya_operasional: totalBiayaOperasional,
      total_pengeluaran: totalPengeluaran,
      laba_rugi_operasional: labaRugiOperasional,
      margin_operasional_kas_persen:
        totalPenjualan > 0
          ? roundTo2((labaRugiOperasional / totalPenjualan) * 100)
          : 0,
      status_laba_rugi: statusLabaRugi,
      analisis_berbasis_hpp: {
        total_hpp_bahan_terjual: totalHppBahanTerjual,
        laba_kotor_penjualan: labaKotorPenjualan,
        margin_kotor_persen:
          totalPenjualan > 0
            ? roundTo2((labaKotorPenjualan / totalPenjualan) * 100)
            : 0,
        estimasi_laba_operasional_hpp: estimasiLabaOperasionalHpp,
      },
      rincian_biaya_operasional_per_kategori: catRes.rows.map((c) => ({
        kategori: c.kategori,
        label_kategori: KATEGORI_BIAYA_LABELS[c.kategori] || c.kategori,
        jumlah_transaksi: Number(c.jumlah_transaksi),
        total_biaya: roundTo2(c.total_biaya),
      })),
    },
    items,
    totalItems: Number(t.total_hari_aktif),
  };
}

export async function queryLaporanProdukTerjual({
  tanggal_dari,
  tanggal_sampai,
  produk_id,
  kanal_penjualan,
  page,
  limit,
  isExport = false,
}) {
  const conds = [`cp.status = 'selesai'`];
  const values = [];

  if (tanggal_dari) {
    values.push(tanggal_dari);
    conds.push(`cp.tanggal_penjualan >= $${values.length}::date`);
  }
  if (tanggal_sampai) {
    values.push(tanggal_sampai);
    conds.push(`cp.tanggal_penjualan <= $${values.length}::date`);
  }
  if (produk_id) {
    values.push(produk_id);
    conds.push(`cp.produk_id = $${values.length}`);
  }
  if (kanal_penjualan) {
    values.push(kanal_penjualan);
    conds.push(
      `LOWER(btrim(cp.kanal_penjualan)) = LOWER(btrim($${values.length}))`
    );
  }

  const whereClause = `WHERE ${conds.join(" AND ")}`;

  const summaryRes = await pool.query(
    `SELECT
       COUNT(DISTINCT cp.produk_id)::int AS total_produk_terjual,
       COUNT(*)::int AS total_transaksi,
       COALESCE(SUM(cp.jumlah_terjual), 0)::int AS total_pouch_terjual,
       COALESCE(SUM(cp.total_penjualan), 0) AS total_penjualan,
       COALESCE(SUM(cp.total_hpp_bahan), 0) AS total_hpp_bahan
     FROM catatan_penjualan cp
     ${whereClause};`,
    values
  );

  const effectiveLimit = isExport ? CSV_EXPORT_MAX_ROWS : limit;
  const effectiveOffset = isExport ? 0 : (page - 1) * limit;

  const dataRes = await pool.query(
    `SELECT
       p.id AS produk_id,
       p.nama_produk,
       p.satuan_produk,
       COUNT(cp.id)::int AS jumlah_transaksi,
       COALESCE(SUM(cp.jumlah_terjual), 0)::int AS total_pouch_terjual,
       COALESCE(AVG(cp.harga_satuan), 0) AS rata_rata_harga_satuan,
       COALESCE(SUM(cp.total_penjualan), 0) AS total_penjualan,
       COALESCE(SUM(cp.total_hpp_bahan), 0) AS total_hpp_bahan
     FROM catatan_penjualan cp
     JOIN produk p ON p.id = cp.produk_id
     ${whereClause}
     GROUP BY p.id, p.nama_produk, p.satuan_produk
     ORDER BY total_penjualan DESC, total_pouch_terjual DESC, p.nama_produk ASC
     LIMIT $${values.length + 1} OFFSET $${values.length + 2};`,
    [...values, effectiveLimit, effectiveOffset]
  );

  const s = summaryRes.rows[0];
  const grandRevenue = roundTo2(s.total_penjualan);
  const grandHpp = roundTo2(s.total_hpp_bahan);

  const items = dataRes.rows.map((r) => {
    const rev = roundTo2(r.total_penjualan);
    const hpp = roundTo2(r.total_hpp_bahan);
    return {
      produk_id: r.produk_id,
      nama_produk: r.nama_produk,
      satuan_produk: r.satuan_produk,
      jumlah_transaksi: Number(r.jumlah_transaksi),
      total_pouch_terjual: Number(r.total_pouch_terjual),
      rata_rata_harga_satuan: roundTo2(r.rata_rata_harga_satuan),
      total_penjualan: rev,
      total_hpp_bahan: hpp,
      estimasi_laba_kotor: roundTo2(rev - hpp),
      kontribusi_penjualan_persen:
        grandRevenue > 0 ? roundTo2((rev / grandRevenue) * 100) : 0,
    };
  });

  return {
    ringkasan: {
      total_jenis_produk_terjual: Number(s.total_produk_terjual),
      total_transaksi: Number(s.total_transaksi),
      total_pouch_terjual: Number(s.total_pouch_terjual),
      total_penjualan: grandRevenue,
      total_hpp_bahan: grandHpp,
      estimasi_laba_kotor: roundTo2(grandRevenue - grandHpp),
    },
    items,
    totalItems: Number(s.total_produk_terjual),
  };
}
