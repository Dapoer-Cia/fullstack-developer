import pool from "../../config/database.js";

function toIsoTimestamp(value) {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : value;
}

export function mapEstimasiRow(row) {
  if (!row) return null;

  return {
    id: row.id,
    pengguna_admin_id: row.pengguna_admin_id,
    dibuat_oleh: row.pembuat_nama ?? undefined,
    produk_id: row.produk_id ?? row.hasil_prediksi?.produk?.id ?? null,
    nama_produk:
      row.nama_produk ?? row.hasil_prediksi?.produk?.nama_produk ?? null,
    resep_id: row.resep_id ?? row.hasil_prediksi?.resep?.id ?? null,
    versi_resep: row.versi_resep ?? row.hasil_prediksi?.resep?.versi ?? null,
    jumlah_target_pouch: row.jumlah_target_pouch,
    model: row.model,
    versi_model: row.versi_model,
    status: row.status,
    catatan: row.catatan ?? null,
    hasil_prediksi: row.hasil_prediksi,
    dibuat_pada: toIsoTimestamp(row.dibuat_pada),
    diperbarui_pada: toIsoTimestamp(row.diperbarui_pada),
  };
}

export async function findAllEstimasi({
  status,
  produk_id,
  resep_id,
  page,
  limit,
}) {
  const conditions = [];
  const values = [];

  if (status) {
    values.push(status);
    conditions.push(`ep.status = $${values.length}`);
  }

  if (produk_id) {
    values.push(produk_id);
    conditions.push(`ep.produk_id = $${values.length}`);
  }

  if (resep_id) {
    values.push(resep_id);
    conditions.push(`ep.resep_id = $${values.length}`);
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const countResult = await pool.query(
    `SELECT COUNT(*)::int AS total FROM estimasi_produksi ep ${whereClause};`,
    values
  );
  const totalItems = countResult.rows[0]?.total ?? 0;

  const offset = (page - 1) * limit;
  const listValues = [...values, limit, offset];

  const dataResult = await pool.query(
    `SELECT
       ep.*,
       p.nama_produk,
       r.versi AS versi_resep,
       pa.nama AS pembuat_nama
     FROM estimasi_produksi ep
     LEFT JOIN produk p ON p.id = ep.produk_id
     LEFT JOIN resep r ON r.id = ep.resep_id
     JOIN pengguna_admin pa ON pa.id = ep.pengguna_admin_id
     ${whereClause}
     ORDER BY ep.dibuat_pada DESC, ep.id DESC
     LIMIT $${listValues.length - 1} OFFSET $${listValues.length};`,
    listValues
  );

  return {
    items: dataResult.rows.map(mapEstimasiRow),
    totalItems,
  };
}

export async function findEstimasiById(
  id,
  { forUpdate = false } = {},
  db = pool
) {
  if (forUpdate) {
    const locked = await db.query(
      `SELECT * FROM estimasi_produksi WHERE id = $1 FOR UPDATE;`,
      [id]
    );
    if (locked.rowCount === 0) return null;
  }

  const result = await db.query(
    `SELECT
       ep.*,
       p.nama_produk,
       r.versi AS versi_resep,
       pa.nama AS pembuat_nama
     FROM estimasi_produksi ep
     LEFT JOIN produk p ON p.id = ep.produk_id
     LEFT JOIN resep r ON r.id = ep.resep_id
     JOIN pengguna_admin pa ON pa.id = ep.pengguna_admin_id
     WHERE ep.id = $1
     LIMIT 1;`,
    [id]
  );

  return mapEstimasiRow(result.rows[0]);
}

export async function findLatestActiveResepForProduk(produkId, db = pool) {
  const result = await db.query(
    `SELECT id
     FROM resep
     WHERE produk_id = $1 AND aktif IS TRUE
     ORDER BY versi DESC
     LIMIT 1;`,
    [produkId]
  );
  return result.rows[0]?.id || null;
}

export async function insertEstimasiRow(data, db = pool) {
  const result = await db.query(
    `INSERT INTO estimasi_produksi (
       pengguna_admin_id,
       produk_id,
       resep_id,
       jumlah_target_pouch,
       model,
       versi_model,
       status,
       catatan,
       hasil_prediksi
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
     RETURNING id;`,
    [
      data.pengguna_admin_id,
      data.produk_id,
      data.resep_id,
      data.jumlah_target_pouch,
      data.model,
      data.versi_model,
      data.status,
      data.catatan ?? null,
      JSON.stringify(data.hasil_prediksi),
    ]
  );

  return findEstimasiById(result.rows[0].id, {}, db);
}

export async function updateEstimasiRow(id, data, db = pool) {
  await db.query(
    `UPDATE estimasi_produksi
     SET produk_id = $2,
         resep_id = $3,
         jumlah_target_pouch = $4,
         status = $5,
         catatan = $6,
         hasil_prediksi = $7::jsonb,
         diperbarui_pada = CURRENT_TIMESTAMP
     WHERE id = $1;`,
    [
      id,
      data.produk_id,
      data.resep_id,
      data.jumlah_target_pouch,
      data.status,
      data.catatan,
      JSON.stringify(data.hasil_prediksi),
    ]
  );

  return findEstimasiById(id, {}, db);
}

export async function updateEstimasiStatusRow(id, status, db = pool) {
  await db.query(
    `UPDATE estimasi_produksi
     SET status = $2,
         diperbarui_pada = CURRENT_TIMESTAMP
     WHERE id = $1;`,
    [id, status]
  );

  return findEstimasiById(id, {}, db);
}
