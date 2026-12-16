import pool from "../../config/database.js";

function toIsoTimestamp(value) {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : value;
}

function toIsoDateOnly(value) {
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

function roundTo2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

const SORT_COLUMN_MAP = {
  tanggal_penjualan: "cp.tanggal_penjualan",
  total_penjualan: "cp.total_penjualan",
  jumlah_terjual: "cp.jumlah_terjual",
  dibuat_pada: "cp.dibuat_pada",
};

export function mapPenjualanRow(row) {
  if (!row) return null;

  const totalPenjualan = Number(row.total_penjualan);
  const totalHppBahan = Number(row.total_hpp_bahan ?? 0);

  return {
    id: row.id,
    grup_transaksi_id: row.grup_transaksi_id,
    kode_transaksi: row.kode_transaksi,
    produk_id: row.produk_id,
    nama_produk: row.nama_produk,
    satuan_produk: row.satuan_produk,
    batch_produksi_id: row.batch_produksi_id,
    kode_batch: row.kode_batch,
    tanggal_produksi: toIsoDateOnly(row.tanggal_produksi),
    pengguna_admin_id: row.pengguna_admin_id,
    dicatat_oleh: row.admin_nama ?? undefined,
    tanggal_penjualan: toIsoDateOnly(row.tanggal_penjualan),
    kanal_penjualan: row.kanal_penjualan,
    nama_pelanggan: row.nama_pelanggan ?? null,
    lokasi_pembeli: row.lokasi_pembeli ?? null,
    metode_pembayaran: row.metode_pembayaran ?? null,
    jumlah_terjual: Number(row.jumlah_terjual),
    harga_satuan: Number(row.harga_satuan),
    total_penjualan: totalPenjualan,
    hpp_per_unit: Number(row.hpp_per_unit ?? 0),
    total_hpp_bahan: totalHppBahan,
    estimasi_laba_kotor: roundTo2(totalPenjualan - totalHppBahan),
    status: row.status,
    catatan: row.catatan ?? null,
    dibatalkan_pada: toIsoTimestamp(row.dibatalkan_pada),
    alasan_pembatalan: row.alasan_pembatalan ?? null,
    dibuat_pada: toIsoTimestamp(row.dibuat_pada),
    diperbarui_pada: toIsoTimestamp(row.diperbarui_pada),
  };
}

export async function findAllPenjualan({
  tanggal_dari,
  tanggal_sampai,
  produk_id,
  batch_produksi_id,
  status,
  kanal_penjualan,
  search,
  sort_by = "tanggal_penjualan",
  sort_order = "desc",
  page,
  limit,
}) {
  const conditions = [];
  const values = [];

  if (tanggal_dari) {
    values.push(tanggal_dari);
    conditions.push(`cp.tanggal_penjualan >= $${values.length}::date`);
  }

  if (tanggal_sampai) {
    values.push(tanggal_sampai);
    conditions.push(`cp.tanggal_penjualan <= $${values.length}::date`);
  }

  if (produk_id) {
    values.push(produk_id);
    conditions.push(`cp.produk_id = $${values.length}`);
  }

  if (batch_produksi_id) {
    values.push(batch_produksi_id);
    conditions.push(`cp.batch_produksi_id = $${values.length}`);
  }

  if (status) {
    values.push(status);
    conditions.push(`cp.status = $${values.length}`);
  }

  if (kanal_penjualan) {
    values.push(kanal_penjualan);
    conditions.push(
      `LOWER(btrim(cp.kanal_penjualan)) = LOWER(btrim($${values.length}))`
    );
  }

  if (search) {
    values.push(`%${search}%`);
    const idx = values.length;
    conditions.push(
      `(cp.kode_transaksi ILIKE $${idx}
        OR p.nama_produk ILIKE $${idx}
        OR bp.kode_batch ILIKE $${idx}
        OR COALESCE(cp.nama_pelanggan, '') ILIKE $${idx}
        OR cp.kanal_penjualan ILIKE $${idx}
        OR COALESCE(cp.catatan, '') ILIKE $${idx})`
    );
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const summaryRes = await pool.query(
    `SELECT
       COUNT(*)::int AS total_items,
       COUNT(*) FILTER (WHERE cp.status = 'selesai')::int AS jumlah_aktif,
       COUNT(*) FILTER (WHERE cp.status = 'dibatalkan')::int AS jumlah_dibatalkan,
       COALESCE(SUM(cp.jumlah_terjual) FILTER (WHERE cp.status = 'selesai'), 0)::int AS total_pouch_aktif,
       COALESCE(SUM(cp.total_penjualan) FILTER (WHERE cp.status = 'selesai'), 0) AS total_nilai_aktif
     FROM catatan_penjualan cp
     JOIN produk p ON p.id = cp.produk_id
     LEFT JOIN batch_produksi bp ON bp.id = cp.batch_produksi_id
     ${whereClause};`,
    values
  );

  const summaryRow = summaryRes.rows[0];
  const totalItems = summaryRow?.total_items ?? 0;

  const sortCol = SORT_COLUMN_MAP[sort_by] || "cp.tanggal_penjualan";
  const sortDir = sort_order === "asc" ? "ASC" : "DESC";
  const offset = (page - 1) * limit;
  const listValues = [...values, limit, offset];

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
     LEFT JOIN batch_produksi bp ON bp.id = cp.batch_produksi_id
     JOIN pengguna_admin pa ON pa.id = cp.pengguna_admin_id
     ${whereClause}
     ORDER BY ${sortCol} ${sortDir}, cp.dibuat_pada ${sortDir}, cp.id DESC
     LIMIT $${listValues.length - 1} OFFSET $${listValues.length};`,
    listValues
  );

  return {
    items: dataRes.rows.map(mapPenjualanRow),
    totalItems,
    ringkasan: {
      jumlah_transaksi_aktif: summaryRow?.jumlah_aktif ?? 0,
      jumlah_transaksi_dibatalkan: summaryRow?.jumlah_dibatalkan ?? 0,
      total_pouch_terjual: summaryRow?.total_pouch_aktif ?? 0,
      total_penjualan_aktif: Number(summaryRow?.total_nilai_aktif ?? 0),
    },
  };
}

export async function findPenjualanById(
  id,
  { forUpdate = false } = {},
  db = pool
) {
  if (forUpdate) {
    const locked = await db.query(
      `SELECT id FROM catatan_penjualan WHERE id = $1 FOR UPDATE;`,
      [id]
    );
    if (locked.rowCount === 0) return null;
  }

  const result = await db.query(
    `SELECT
       cp.*,
       p.nama_produk,
       p.satuan_produk,
       bp.kode_batch,
       bp.tanggal_produksi,
       pa.nama AS admin_nama
     FROM catatan_penjualan cp
     JOIN produk p ON p.id = cp.produk_id
     LEFT JOIN batch_produksi bp ON bp.id = cp.batch_produksi_id
     JOIN pengguna_admin pa ON pa.id = cp.pengguna_admin_id
     WHERE cp.id = $1
     LIMIT 1;`,
    [id]
  );

  return mapPenjualanRow(result.rows[0]);
}

export async function findDefaultActiveProdukForPublicOrder(db = pool) {
  const result = await db.query(
    `SELECT id, nama_produk, satuan_produk
     FROM produk
     WHERE aktif IS TRUE
     ORDER BY (CASE WHEN LOWER(nama_produk) LIKE '%onde ketawa%' THEN 0 ELSE 1 END), dibuat_pada ASC
     LIMIT 1;`
  );
  return result.rows[0] || null;
}

export async function findActiveSingletonAdminId(db = pool) {
  const result = await db.query(
    `SELECT id FROM pengguna_admin WHERE aktif IS TRUE ORDER BY dibuat_pada ASC LIMIT 1;`
  );
  return result.rows[0]?.id || null;
}

export async function insertPublicOrderRow(
  {
    kode_transaksi,
    produk_id,
    pengguna_admin_id,
    nama_pembeli,
    lokasi_pembeli,
    jumlah_beli,
  },
  db
) {
  const result = await db.query(
    `INSERT INTO catatan_penjualan (
       kode_transaksi,
       produk_id,
       batch_produksi_id,
       pengguna_admin_id,
       tanggal_penjualan,
       kanal_penjualan,
       nama_pelanggan,
       lokasi_pembeli,
       jumlah_terjual,
       harga_satuan,
       total_penjualan,
       hpp_per_unit,
       total_hpp_bahan,
       status,
       catatan
     )
     VALUES (
       $1, $2, NULL, $3, CURRENT_DATE, 'public_web',
       $4, $5, $6, 0, 0, 0, 0, 'menunggu_konfirmasi', $7
     )
     RETURNING id, nama_pelanggan, lokasi_pembeli, jumlah_terjual;`,
    [
      kode_transaksi,
      produk_id,
      pengguna_admin_id,
      nama_pembeli,
      lokasi_pembeli,
      jumlah_beli,
      `Pesanan publik dari ${lokasi_pembeli}`,
    ]
  );

  return result.rows[0];
}

export async function findPenjualanByKodeTransaksi(
  kodeTransaksi,
  excludeId = null,
  db = pool
) {
  const values = [kodeTransaksi];
  let excludeClause = "";

  if (excludeId) {
    values.push(excludeId);
    excludeClause = `AND id <> $2`;
  }

  const result = await db.query(
    `SELECT id, kode_transaksi
     FROM catatan_penjualan
     WHERE LOWER(btrim(kode_transaksi)) = LOWER(btrim($1))
       ${excludeClause}
     LIMIT 1;`,
    values
  );

  return result.rows[0] || null;
}

export async function lockBatchesByIdsInOrder(batchIds, client) {
  const sortedIds = [...new Set(batchIds)].sort();
  if (sortedIds.length === 0) return [];

  const result = await client.query(
    `SELECT
       id,
       produk_id,
       kode_batch,
       tanggal_produksi,
       jumlah_produksi,
       status,
       snapshot_resep,
       diselesaikan_pada,
       dibuat_pada
     FROM batch_produksi
     WHERE id = ANY($1::uuid[])
     ORDER BY id ASC
     FOR UPDATE;`,
    [sortedIds]
  );

  return result.rows;
}

export async function findCompletedBatchIdsForProdukIds(produkIds, client) {
  const uniqueProdukIds = [...new Set(produkIds)];
  if (uniqueProdukIds.length === 0) return [];

  const result = await client.query(
    `SELECT id
     FROM batch_produksi
     WHERE produk_id = ANY($1::uuid[])
       AND status = 'selesai';`,
    [uniqueProdukIds]
  );

  return result.rows.map((r) => r.id);
}

export async function getActiveSoldQtyByBatchIds(
  batchIds,
  excludePenjualanId = null,
  db = pool
) {
  const uniqueBatchIds = [...new Set(batchIds)];
  const map = new Map();
  if (uniqueBatchIds.length === 0) return map;

  const values = [uniqueBatchIds];
  let excludeClause = "";
  if (excludePenjualanId) {
    values.push(excludePenjualanId);
    excludeClause = `AND id <> $2`;
  }

  const result = await db.query(
    `SELECT
       batch_produksi_id,
       COALESCE(SUM(jumlah_terjual), 0)::int AS terjual
     FROM catatan_penjualan
     WHERE batch_produksi_id = ANY($1::uuid[])
       AND status = 'selesai'
       ${excludeClause}
     GROUP BY batch_produksi_id;`,
    values
  );

  for (const row of result.rows) {
    map.set(row.batch_produksi_id, Number(row.terjual));
  }

  return map;
}

export async function findStokProdukJadiSummary(produkId = null, db = pool) {
  const values = [];
  let whereClause = "";
  if (produkId) {
    values.push(produkId);
    whereClause = `WHERE p.id = $1`;
  }

  const result = await db.query(
    `WITH batch_selesai AS (
       SELECT
         bp.id AS batch_id,
         bp.produk_id,
         bp.jumlah_produksi,
         COALESCE(SUM(cp.jumlah_terjual) FILTER (WHERE cp.status = 'selesai'), 0)::int AS jumlah_terjual
       FROM batch_produksi bp
       LEFT JOIN catatan_penjualan cp ON cp.batch_produksi_id = bp.id
       WHERE bp.status = 'selesai'
       GROUP BY bp.id
     )
     SELECT
       p.id AS produk_id,
       p.nama_produk,
       p.satuan_produk,
       p.aktif,
       COUNT(bs.batch_id)::int AS jumlah_batch_selesai,
       COUNT(bs.batch_id) FILTER (WHERE (bs.jumlah_produksi - bs.jumlah_terjual) > 0)::int AS jumlah_batch_tersedia,
       COALESCE(SUM(bs.jumlah_produksi), 0)::int AS total_diproduksi,
       COALESCE(SUM(bs.jumlah_terjual), 0)::int AS total_terjual,
       COALESCE(SUM(bs.jumlah_produksi - bs.jumlah_terjual), 0)::int AS stok_tersedia
     FROM produk p
     LEFT JOIN batch_selesai bs ON bs.produk_id = p.id
     ${whereClause}
     GROUP BY p.id
     ORDER BY p.nama_produk ASC;`,
    values
  );

  return result.rows.map((row) => ({
    produk_id: row.produk_id,
    nama_produk: row.nama_produk,
    satuan_produk: row.satuan_produk,
    aktif: row.aktif,
    jumlah_batch_selesai: Number(row.jumlah_batch_selesai),
    jumlah_batch_tersedia: Number(row.jumlah_batch_tersedia),
    total_diproduksi: Number(row.total_diproduksi),
    total_terjual: Number(row.total_terjual),
    stok_tersedia: Number(row.stok_tersedia),
  }));
}

export async function insertPenjualanRow(data, db) {
  const result = await db.query(
    `INSERT INTO catatan_penjualan (
       grup_transaksi_id,
       kode_transaksi,
       produk_id,
       batch_produksi_id,
       pengguna_admin_id,
       tanggal_penjualan,
       kanal_penjualan,
       nama_pelanggan,
       metode_pembayaran,
       jumlah_terjual,
       harga_satuan,
       total_penjualan,
       hpp_per_unit,
       total_hpp_bahan,
       status,
       catatan
     )
     VALUES (
       $1, $2, $3, $4, $5,
       COALESCE($6::date, CURRENT_DATE),
       $7, $8, $9,
       $10, $11::numeric, $12::numeric, $13::numeric, $14::numeric,
       'selesai', $15
     )
     RETURNING id;`,
    [
      data.grup_transaksi_id,
      data.kode_transaksi,
      data.produk_id,
      data.batch_produksi_id,
      data.pengguna_admin_id,
      data.tanggal_penjualan ?? null,
      data.kanal_penjualan,
      data.nama_pelanggan ?? null,
      data.metode_pembayaran ?? null,
      data.jumlah_terjual,
      Number(data.harga_satuan).toFixed(2),
      Number(data.total_penjualan).toFixed(2),
      Number(data.hpp_per_unit).toFixed(2),
      Number(data.total_hpp_bahan).toFixed(2),
      data.catatan ?? null,
    ]
  );

  return findPenjualanById(result.rows[0].id, {}, db);
}

export async function updatePenjualanRow(id, data, db) {
  await db.query(
    `UPDATE catatan_penjualan
     SET tanggal_penjualan = $2::date,
         kanal_penjualan = $3,
         nama_pelanggan = $4,
         metode_pembayaran = $5,
         jumlah_terjual = $6,
         harga_satuan = $7::numeric,
         total_penjualan = $8::numeric,
         total_hpp_bahan = $9::numeric,
         catatan = $10,
         diperbarui_pada = CURRENT_TIMESTAMP
     WHERE id = $1;`,
    [
      id,
      data.tanggal_penjualan,
      data.kanal_penjualan,
      data.nama_pelanggan,
      data.metode_pembayaran,
      data.jumlah_terjual,
      Number(data.harga_satuan).toFixed(2),
      Number(data.total_penjualan).toFixed(2),
      Number(data.total_hpp_bahan).toFixed(2),
      data.catatan,
    ]
  );

  return findPenjualanById(id, {}, db);
}

export async function cancelPenjualanRow(id, { alasan_pembatalan }, db) {
  await db.query(
    `UPDATE catatan_penjualan
     SET status = 'dibatalkan',
         dibatalkan_pada = CURRENT_TIMESTAMP,
         alasan_pembatalan = $2,
         diperbarui_pada = CURRENT_TIMESTAMP
     WHERE id = $1;`,
    [id, alasan_pembatalan ?? null]
  );

  return findPenjualanById(id, {}, db);
}

export async function completePendingPenjualanRow(id, data, db) {
  await db.query(
    `UPDATE catatan_penjualan
     SET batch_produksi_id = $2,
         harga_satuan = $3::numeric,
         total_penjualan = $4::numeric,
         hpp_per_unit = $5::numeric,
         total_hpp_bahan = $6::numeric,
         status = 'selesai',
         diperbarui_pada = CURRENT_TIMESTAMP
     WHERE id = $1
       AND status = 'menunggu_konfirmasi';`,
    [
      id,
      data.batch_produksi_id,
      Number(data.harga_satuan).toFixed(2),
      Number(data.total_penjualan).toFixed(2),
      Number(data.hpp_per_unit).toFixed(2),
      Number(data.total_hpp_bahan).toFixed(2),
    ]
  );

  return findPenjualanById(id, {}, db);
}
