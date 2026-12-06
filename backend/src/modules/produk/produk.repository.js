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

export function mapProdukRow(row) {
  if (!row) return null;

  const mapped = {
    id: row.id,
    nama_produk: row.nama_produk,
    deskripsi: row.deskripsi,
    satuan_produk: row.satuan_produk,
    aktif: row.aktif,
    dibuat_pada: toIsoTimestamp(row.dibuat_pada),
    diperbarui_pada: toIsoTimestamp(row.diperbarui_pada),
  };

  if (row.jumlah_resep !== undefined) {
    mapped.jumlah_resep = Number(row.jumlah_resep);
  }

  return mapped;
}

export async function findAllProduk({ search, aktif, page, limit }) {
  const conditions = [];
  const values = [];

  if (search) {
    values.push(`%${search}%`);
    const idx = values.length;
    conditions.push(
      `(p.nama_produk ILIKE $${idx} OR COALESCE(p.deskripsi, '') ILIKE $${idx})`
    );
  }

  if (typeof aktif === "boolean") {
    values.push(aktif);
    conditions.push(`p.aktif = $${values.length}`);
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const countResult = await pool.query(
    `SELECT COUNT(*)::int AS total FROM produk p ${whereClause};`,
    values
  );
  const totalItems = countResult.rows[0]?.total ?? 0;

  const offset = (page - 1) * limit;
  const listValues = [...values, limit, offset];

  const dataResult = await pool.query(
    `SELECT
       p.*,
       (SELECT COUNT(*)::int FROM resep r WHERE r.produk_id = p.id) AS jumlah_resep
     FROM produk p
     ${whereClause}
     ORDER BY p.nama_produk ASC
     LIMIT $${listValues.length - 1} OFFSET $${listValues.length};`,
    listValues
  );

  return {
    items: dataResult.rows.map(mapProdukRow),
    totalItems,
  };
}

export async function findProdukById(id, db = pool) {
  const result = await db.query(
    `SELECT
       p.*,
       (SELECT COUNT(*)::int FROM resep r WHERE r.produk_id = p.id) AS jumlah_resep
     FROM produk p
     WHERE p.id = $1
     LIMIT 1;`,
    [id]
  );

  if (result.rowCount === 0) return null;

  const resepRes = await db.query(
    `SELECT id, versi, hasil_produksi, berlaku_mulai, aktif, dibuat_pada, diperbarui_pada
     FROM resep
     WHERE produk_id = $1
     ORDER BY versi DESC;`,
    [id]
  );

  const produk = mapProdukRow(result.rows[0]);
  produk.resep = resepRes.rows.map((r) => ({
    id: r.id,
    versi: r.versi,
    hasil_produksi: Number(r.hasil_produksi),
    berlaku_mulai: toIsoDateOnly(r.berlaku_mulai),
    aktif: r.aktif,
    dibuat_pada: toIsoTimestamp(r.dibuat_pada),
    diperbarui_pada: toIsoTimestamp(r.diperbarui_pada),
  }));

  return produk;
}

export async function findProdukByNormalizedName(
  namaProduk,
  excludeId = null,
  db = pool
) {
  const values = [namaProduk];
  let excludeClause = "";

  if (excludeId) {
    values.push(excludeId);
    excludeClause = `AND id <> $2`;
  }

  const result = await db.query(
    `SELECT id, nama_produk
     FROM produk
     WHERE LOWER(btrim(nama_produk)) = LOWER(btrim($1))
       ${excludeClause}
     LIMIT 1;`,
    values
  );

  return result.rows[0] || null;
}

export async function insertProduk({
  nama_produk,
  deskripsi,
  satuan_produk,
  aktif,
}) {
  const result = await pool.query(
    `INSERT INTO produk (nama_produk, deskripsi, satuan_produk, aktif)
     VALUES ($1, $2, $3, $4)
     RETURNING id;`,
    [nama_produk, deskripsi ?? null, satuan_produk, aktif]
  );

  return findProdukById(result.rows[0].id);
}

export async function updateProdukById(id, fields) {
  const updates = [];
  const values = [];

  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    values.push(value);
    updates.push(`${key} = $${values.length}`);
  }

  updates.push("diperbarui_pada = CURRENT_TIMESTAMP");
  values.push(id);

  await pool.query(
    `UPDATE produk
     SET ${updates.join(", ")}
     WHERE id = $${values.length};`,
    values
  );

  return findProdukById(id);
}

export async function checkProdukUsage(id, db = pool) {
  const result = await db.query(
    `SELECT
       EXISTS(SELECT 1 FROM resep WHERE produk_id = $1) AS used_in_resep,
       EXISTS(SELECT 1 FROM batch_produksi WHERE produk_id = $1) AS used_in_produksi,
       EXISTS(SELECT 1 FROM catatan_penjualan WHERE produk_id = $1) AS used_in_penjualan;`,
    [id]
  );

  const row = result.rows[0];
  return Boolean(
    row.used_in_resep || row.used_in_produksi || row.used_in_penjualan
  );
}

export async function hardDeleteProduk(id) {
  await pool.query("DELETE FROM produk WHERE id = $1;", [id]);
}
