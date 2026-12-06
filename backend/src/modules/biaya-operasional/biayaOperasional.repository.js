import pool from "../../config/database.js";
import { KATEGORI_BIAYA_LABELS } from "./biayaOperasional.validation.js";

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

const SORT_COLUMN_MAP = {
  tanggal_biaya: "bo.tanggal_biaya",
  jumlah_biaya: "bo.jumlah_biaya",
  kategori: "bo.kategori",
  dibuat_pada: "bo.dibuat_pada",
};

export function mapBiayaRow(row) {
  if (!row) return null;

  return {
    id: row.id,
    pengguna_admin_id: row.pengguna_admin_id,
    dicatat_oleh: row.admin_nama ?? undefined,
    batch_produksi_id: row.batch_produksi_id ?? null,
    kode_batch: row.kode_batch ?? null,
    tanggal_biaya: toIsoDateOnly(row.tanggal_biaya),
    kategori: row.kategori,
    label_kategori: KATEGORI_BIAYA_LABELS[row.kategori] || row.kategori,
    keterangan: row.keterangan,
    deskripsi: row.keterangan,
    jumlah_biaya: Number(row.jumlah_biaya),
    metode_pembayaran: row.metode_pembayaran ?? null,
    catatan: row.catatan ?? null,
    status: row.status,
    dibatalkan_pada: toIsoTimestamp(row.dibatalkan_pada),
    alasan_pembatalan: row.alasan_pembatalan ?? null,
    dibuat_pada: toIsoTimestamp(row.dibuat_pada),
    diperbarui_pada: toIsoTimestamp(row.diperbarui_pada),
  };
}

export async function findAllBiayaOperasional({
  kategori,
  status,
  batch_produksi_id,
  tanggal_dari,
  tanggal_sampai,
  search,
  sort_by = "tanggal_biaya",
  sort_order = "desc",
  page,
  limit,
}) {
  const conditions = [];
  const values = [];

  if (kategori) {
    values.push(kategori);
    conditions.push(`bo.kategori = $${values.length}`);
  }

  if (status) {
    values.push(status);
    conditions.push(`bo.status = $${values.length}`);
  }

  if (batch_produksi_id) {
    values.push(batch_produksi_id);
    conditions.push(`bo.batch_produksi_id = $${values.length}`);
  }

  if (tanggal_dari) {
    values.push(tanggal_dari);
    conditions.push(`bo.tanggal_biaya >= $${values.length}::date`);
  }

  if (tanggal_sampai) {
    values.push(tanggal_sampai);
    conditions.push(`bo.tanggal_biaya <= $${values.length}::date`);
  }

  if (search) {
    values.push(`%${search}%`);
    const idx = values.length;
    conditions.push(
      `(bo.keterangan ILIKE $${idx}
        OR COALESCE(bo.catatan, '') ILIKE $${idx}
        OR bo.kategori ILIKE $${idx})`
    );
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const summaryRes = await pool.query(
    `SELECT
       COUNT(*)::int AS total_items,
       COUNT(*) FILTER (WHERE bo.status = 'aktif')::int AS jumlah_aktif,
       COUNT(*) FILTER (WHERE bo.status = 'dibatalkan')::int AS jumlah_dibatalkan,
       COALESCE(SUM(bo.jumlah_biaya) FILTER (WHERE bo.status = 'aktif'), 0) AS total_biaya_aktif
     FROM biaya_operasional bo
     ${whereClause};`,
    values
  );

  const summaryRow = summaryRes.rows[0];
  const totalItems = summaryRow?.total_items ?? 0;

  const sortCol = SORT_COLUMN_MAP[sort_by] || "bo.tanggal_biaya";
  const sortDir = sort_order === "asc" ? "ASC" : "DESC";
  const offset = (page - 1) * limit;
  const listValues = [...values, limit, offset];

  const dataRes = await pool.query(
    `SELECT
       bo.*,
       pa.nama AS admin_nama,
       bp.kode_batch
     FROM biaya_operasional bo
     JOIN pengguna_admin pa ON pa.id = bo.pengguna_admin_id
     LEFT JOIN batch_produksi bp ON bp.id = bo.batch_produksi_id
     ${whereClause}
     ORDER BY ${sortCol} ${sortDir}, bo.dibuat_pada ${sortDir}, bo.id DESC
     LIMIT $${listValues.length - 1} OFFSET $${listValues.length};`,
    listValues
  );

  return {
    items: dataRes.rows.map(mapBiayaRow),
    totalItems,
    ringkasan: {
      jumlah_transaksi_aktif: summaryRow?.jumlah_aktif ?? 0,
      jumlah_transaksi_dibatalkan: summaryRow?.jumlah_dibatalkan ?? 0,
      total_biaya_aktif: Number(summaryRow?.total_biaya_aktif ?? 0),
    },
  };
}

export async function findBiayaById(
  id,
  { forUpdate = false } = {},
  db = pool
) {
  if (forUpdate) {
    const locked = await db.query(
      `SELECT id FROM biaya_operasional WHERE id = $1 FOR UPDATE;`,
      [id]
    );
    if (locked.rowCount === 0) return null;
  }

  const result = await db.query(
    `SELECT
       bo.*,
       pa.nama AS admin_nama,
       bp.kode_batch
     FROM biaya_operasional bo
     JOIN pengguna_admin pa ON pa.id = bo.pengguna_admin_id
     LEFT JOIN batch_produksi bp ON bp.id = bo.batch_produksi_id
     WHERE bo.id = $1
     LIMIT 1;`,
    [id]
  );

  return mapBiayaRow(result.rows[0]);
}

export async function findBatchBasicById(batchId, db = pool) {
  const result = await db.query(
    `SELECT id, kode_batch, status FROM batch_produksi WHERE id = $1 LIMIT 1;`,
    [batchId]
  );
  return result.rows[0] || null;
}

export async function insertBiayaRow(data, db = pool) {
  const result = await db.query(
    `INSERT INTO biaya_operasional (
       pengguna_admin_id,
       batch_produksi_id,
       tanggal_biaya,
       kategori,
       keterangan,
       jumlah_biaya,
       metode_pembayaran,
       catatan,
       status
     )
     VALUES (
       $1, $2,
       COALESCE($3::date, CURRENT_DATE),
       $4, $5, $6::numeric, $7, $8, 'aktif'
     )
     RETURNING id;`,
    [
      data.pengguna_admin_id,
      data.batch_produksi_id ?? null,
      data.tanggal_biaya ?? null,
      data.kategori,
      data.keterangan,
      Number(data.jumlah_biaya).toFixed(2),
      data.metode_pembayaran ?? null,
      data.catatan ?? null,
    ]
  );

  return findBiayaById(result.rows[0].id, {}, db);
}

export async function updateBiayaRow(id, data, db = pool) {
  await db.query(
    `UPDATE biaya_operasional
     SET batch_produksi_id = $2,
         tanggal_biaya = $3::date,
         kategori = $4,
         keterangan = $5,
         jumlah_biaya = $6::numeric,
         metode_pembayaran = $7,
         catatan = $8,
         diperbarui_pada = CURRENT_TIMESTAMP
     WHERE id = $1;`,
    [
      id,
      data.batch_produksi_id,
      data.tanggal_biaya,
      data.kategori,
      data.keterangan,
      Number(data.jumlah_biaya).toFixed(2),
      data.metode_pembayaran,
      data.catatan,
    ]
  );

  return findBiayaById(id, {}, db);
}

export async function cancelBiayaRow(id, { alasan_pembatalan }, db = pool) {
  await db.query(
    `UPDATE biaya_operasional
     SET status = 'dibatalkan',
         dibatalkan_pada = CURRENT_TIMESTAMP,
         alasan_pembatalan = $2,
         diperbarui_pada = CURRENT_TIMESTAMP
     WHERE id = $1;`,
    [id, alasan_pembatalan ?? null]
  );

  return findBiayaById(id, {}, db);
}
