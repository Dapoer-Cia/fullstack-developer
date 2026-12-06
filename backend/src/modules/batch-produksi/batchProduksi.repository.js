import pool from "../../config/database.js";
import { mapMovementRow } from "../persediaan/persediaan.repository.js";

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

export function mapBatchRow(row) {
  if (!row) return null;

  return {
    id: row.id,
    kode_batch: row.kode_batch,
    produk_id: row.produk_id,
    nama_produk: row.nama_produk,
    satuan_produk: row.satuan_produk,
    resep_id: row.resep_id,
    versi_resep: row.versi_resep,
    hasil_produksi_resep:
      row.hasil_produksi_resep !== undefined && row.hasil_produksi_resep !== null
        ? Number(row.hasil_produksi_resep)
        : null,
    estimasi_id: row.estimasi_id ?? null,
    jumlah_target_estimasi:
      row.jumlah_target_estimasi !== undefined && row.jumlah_target_estimasi !== null
        ? Number(row.jumlah_target_estimasi)
        : null,
    status_estimasi: row.status_estimasi ?? null,
    pengguna_admin_id: row.pengguna_admin_id,
    dibuat_oleh: row.pembuat_nama ?? undefined,
    tanggal_produksi: toIsoDateOnly(row.tanggal_produksi),
    jumlah_produksi: Number(row.jumlah_produksi),
    jumlah_terjual:
      row.jumlah_terjual !== undefined ? Number(row.jumlah_terjual) : undefined,
    sisa_stok_pouch:
      row.jumlah_terjual !== undefined
        ? row.status === "selesai"
          ? Math.max(0, Number(row.jumlah_produksi) - Number(row.jumlah_terjual))
          : 0
        : undefined,
    status: row.status,
    catatan: row.catatan ?? null,
    snapshot_resep: row.snapshot_resep ?? null,
    dimulai_pada: toIsoTimestamp(row.dimulai_pada),
    diselesaikan_pada: toIsoTimestamp(row.diselesaikan_pada),
    dibatalkan_pada: toIsoTimestamp(row.dibatalkan_pada),
    dibuat_pada: toIsoTimestamp(row.dibuat_pada),
    diperbarui_pada: toIsoTimestamp(row.diperbarui_pada),
  };
}

export async function findAllBatchProduksi({
  status,
  produk_id,
  resep_id,
  estimasi_id,
  tanggal_dari,
  tanggal_sampai,
  search,
  page,
  limit,
}) {
  const conditions = [];
  const values = [];

  if (status) {
    values.push(status);
    conditions.push(`bp.status = $${values.length}`);
  }

  if (produk_id) {
    values.push(produk_id);
    conditions.push(`bp.produk_id = $${values.length}`);
  }

  if (resep_id) {
    values.push(resep_id);
    conditions.push(`bp.resep_id = $${values.length}`);
  }

  if (estimasi_id) {
    values.push(estimasi_id);
    conditions.push(`bp.estimasi_id = $${values.length}`);
  }

  if (tanggal_dari) {
    values.push(tanggal_dari);
    conditions.push(`bp.tanggal_produksi >= $${values.length}::date`);
  }

  if (tanggal_sampai) {
    values.push(tanggal_sampai);
    conditions.push(`bp.tanggal_produksi <= $${values.length}::date`);
  }

  if (search) {
    values.push(`%${search}%`);
    const idx = values.length;
    conditions.push(
      `(bp.kode_batch ILIKE $${idx} OR p.nama_produk ILIKE $${idx} OR COALESCE(bp.catatan, '') ILIKE $${idx})`
    );
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const countResult = await pool.query(
    `SELECT COUNT(*)::int AS total
     FROM batch_produksi bp
     JOIN produk p ON p.id = bp.produk_id
     ${whereClause};`,
    values
  );
  const totalItems = countResult.rows[0]?.total ?? 0;

  const offset = (page - 1) * limit;
  const listValues = [...values, limit, offset];

  const dataResult = await pool.query(
    `SELECT
       bp.*,
       p.nama_produk,
       p.satuan_produk,
       r.versi AS versi_resep,
       r.hasil_produksi AS hasil_produksi_resep,
       ep.jumlah_target_pouch AS jumlah_target_estimasi,
       ep.status AS status_estimasi,
       pa.nama AS pembuat_nama,
       COALESCE((
         SELECT SUM(cp.jumlah_terjual)::int
         FROM catatan_penjualan cp
         WHERE cp.batch_produksi_id = bp.id AND cp.status = 'selesai'
       ), 0) AS jumlah_terjual
     FROM batch_produksi bp
     JOIN produk p ON p.id = bp.produk_id
     JOIN resep r ON r.id = bp.resep_id
     LEFT JOIN estimasi_produksi ep ON ep.id = bp.estimasi_id
     JOIN pengguna_admin pa ON pa.id = bp.pengguna_admin_id
     ${whereClause}
     ORDER BY bp.tanggal_produksi DESC, bp.dibuat_pada DESC, bp.id DESC
     LIMIT $${listValues.length - 1} OFFSET $${listValues.length};`,
    listValues
  );

  return {
    items: dataResult.rows.map(mapBatchRow),
    totalItems,
  };
}

export async function findBatchById(
  id,
  { forUpdate = false, includeMutasi = true } = {},
  db = pool
) {
  if (forUpdate) {
    const locked = await db.query(
      `SELECT id FROM batch_produksi WHERE id = $1 FOR UPDATE;`,
      [id]
    );
    if (locked.rowCount === 0) return null;
  }

  const result = await db.query(
    `SELECT
       bp.*,
       p.nama_produk,
       p.satuan_produk,
       r.versi AS versi_resep,
       r.hasil_produksi AS hasil_produksi_resep,
       ep.jumlah_target_pouch AS jumlah_target_estimasi,
       ep.status AS status_estimasi,
       pa.nama AS pembuat_nama,
       COALESCE((
         SELECT SUM(cp.jumlah_terjual)::int
         FROM catatan_penjualan cp
         WHERE cp.batch_produksi_id = bp.id AND cp.status = 'selesai'
       ), 0) AS jumlah_terjual
     FROM batch_produksi bp
     JOIN produk p ON p.id = bp.produk_id
     JOIN resep r ON r.id = bp.resep_id
     LEFT JOIN estimasi_produksi ep ON ep.id = bp.estimasi_id
     JOIN pengguna_admin pa ON pa.id = bp.pengguna_admin_id
     WHERE bp.id = $1
     LIMIT 1;`,
    [id]
  );

  if (result.rowCount === 0) return null;

  const batch = mapBatchRow(result.rows[0]);

  if (includeMutasi) {
    const mutasiResult = await db.query(
      `SELECT
         mp.*,
         bb.nama_bahan,
         bb.satuan_dasar,
         bp.kode_batch,
         bp.tanggal_produksi
       FROM mutasi_persediaan mp
       JOIN bahan_baku bb ON bb.id = mp.bahan_baku_id
       JOIN batch_produksi bp ON bp.id = mp.batch_produksi_id
       WHERE mp.batch_produksi_id = $1
       ORDER BY bb.nama_bahan ASC, mp.waktu_mutasi ASC;`,
      [id]
    );
    batch.mutasi_bahan = mutasiResult.rows.map(mapMovementRow);
  }

  return batch;
}

export async function findBatchByKodeBatch(
  kodeBatch,
  excludeId = null,
  db = pool
) {
  const values = [kodeBatch];
  let excludeClause = "";

  if (excludeId) {
    values.push(excludeId);
    excludeClause = `AND id <> $2`;
  }

  const result = await db.query(
    `SELECT id, kode_batch
     FROM batch_produksi
     WHERE LOWER(btrim(kode_batch)) = LOWER(btrim($1))
       ${excludeClause}
     LIMIT 1;`,
    values
  );

  return result.rows[0] || null;
}

export async function findActiveBatchByEstimasiId(
  estimasiId,
  excludeBatchId = null,
  db = pool
) {
  const values = [estimasiId];
  let excludeClause = "";

  if (excludeBatchId) {
    values.push(excludeBatchId);
    excludeClause = `AND id <> $2`;
  }

  const result = await db.query(
    `SELECT id, kode_batch, status
     FROM batch_produksi
     WHERE estimasi_id = $1
       AND status <> 'dibatalkan'
       ${excludeClause}
     LIMIT 1;`,
    values
  );

  return result.rows[0] || null;
}

export async function insertBatchRow(data, db) {
  const result = await db.query(
    `INSERT INTO batch_produksi (
       produk_id,
       resep_id,
       estimasi_id,
       pengguna_admin_id,
       kode_batch,
       tanggal_produksi,
       jumlah_produksi,
       status,
       catatan
     )
     VALUES (
       $1, $2, $3, $4, $5,
       COALESCE($6::date, CURRENT_DATE),
       $7, 'direncanakan', $8
     )
     RETURNING id;`,
    [
      data.produk_id,
      data.resep_id,
      data.estimasi_id ?? null,
      data.pengguna_admin_id,
      data.kode_batch,
      data.tanggal_produksi ?? null,
      data.jumlah_produksi,
      data.catatan ?? null,
    ]
  );

  return findBatchById(result.rows[0].id, { includeMutasi: true }, db);
}

export async function updateBatchFieldsRow(id, fields, db) {
  const updates = [];
  const values = [];

  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    values.push(value);
    if (key === "tanggal_produksi") {
      updates.push(`${key} = $${values.length}::date`);
    } else {
      updates.push(`${key} = $${values.length}`);
    }
  }

  updates.push("diperbarui_pada = CURRENT_TIMESTAMP");
  values.push(id);

  await db.query(
    `UPDATE batch_produksi
     SET ${updates.join(", ")}
     WHERE id = $${values.length};`,
    values
  );

  return findBatchById(id, { includeMutasi: true }, db);
}

export async function markBatchStartedRow(id, db) {
  await db.query(
    `UPDATE batch_produksi
     SET status = 'berlangsung',
         dimulai_pada = CURRENT_TIMESTAMP,
         diperbarui_pada = CURRENT_TIMESTAMP
     WHERE id = $1;`,
    [id]
  );

  return findBatchById(id, { includeMutasi: true }, db);
}

export async function markBatchCompletedRow(
  id,
  { jumlah_produksi, catatan, snapshot_resep },
  db
) {
  await db.query(
    `UPDATE batch_produksi
     SET status = 'selesai',
         jumlah_produksi = $2,
         catatan = $3,
         snapshot_resep = $4::jsonb,
         diselesaikan_pada = CURRENT_TIMESTAMP,
         diperbarui_pada = CURRENT_TIMESTAMP
     WHERE id = $1;`,
    [id, jumlah_produksi, catatan ?? null, JSON.stringify(snapshot_resep)]
  );

  return findBatchById(id, { includeMutasi: true }, db);
}

export async function markBatchCancelledRow(id, { catatan }, db) {
  await db.query(
    `UPDATE batch_produksi
     SET status = 'dibatalkan',
         catatan = $2,
         dibatalkan_pada = CURRENT_TIMESTAMP,
         diperbarui_pada = CURRENT_TIMESTAMP
     WHERE id = $1;`,
    [id, catatan ?? null]
  );

  return findBatchById(id, { includeMutasi: true }, db);
}
