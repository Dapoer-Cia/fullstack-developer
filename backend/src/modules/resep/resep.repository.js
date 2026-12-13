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

function roundTo(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round((Number(value) + Number.EPSILON) * factor) / factor;
}

export function mapKomposisiRow(row) {
  if (!row) return null;

  const jumlah = Number(row.jumlah);
  const faktorKonversi = Number(row.faktor_konversi);
  const konversiTervalidasi =
    row.konversi_tervalidasi !== undefined
      ? Boolean(row.konversi_tervalidasi)
      : true;
  const jumlahDasar = konversiTervalidasi
    ? roundTo(jumlah * faktorKonversi, 4)
    : null;
  const hargaReferensi = Number(row.harga_referensi);
  const estimasiBiayaReferensi =
    konversiTervalidasi && hargaReferensi > 0
      ? roundTo(jumlahDasar * hargaReferensi, 2)
      : null;

  return {
    id: row.id,
    resep_id: row.resep_id,
    bahan_baku_id: row.bahan_baku_id,
    nama_bahan: row.nama_bahan,
    bahan_aktif: row.bahan_aktif,
    satuan_dasar: row.satuan_dasar,
    harga_referensi: hargaReferensi,
    satuan_id: row.satuan_id,
    nama_satuan: row.nama_satuan,
    simbol_satuan: row.simbol_satuan,
    faktor_konversi: faktorKonversi,
    konversi_tervalidasi: konversiTervalidasi,
    jumlah,
    jumlah_dasar: jumlahDasar,
    estimasi_biaya_referensi: estimasiBiayaReferensi,
    dibuat_pada: toIsoTimestamp(row.dibuat_pada),
    diperbarui_pada: toIsoTimestamp(row.diperbarui_pada),
  };
}

export function mapResepSummaryRow(row) {
  if (!row) return null;

  return {
    id: row.id,
    produk_id: row.produk_id,
    nama_produk: row.nama_produk,
    satuan_produk: row.satuan_produk,
    produk_aktif: row.produk_aktif,
    pengguna_admin_id: row.pengguna_admin_id,
    dibuat_oleh: row.pembuat_nama,
    versi: row.versi,
    hasil_produksi: Number(row.hasil_produksi),
    berlaku_mulai: toIsoDateOnly(row.berlaku_mulai),
    catatan: row.catatan,
    aktif: row.aktif,
    jumlah_komposisi:
      row.jumlah_komposisi !== undefined ? Number(row.jumlah_komposisi) : undefined,
    digunakan_pada_produksi:
      row.digunakan_pada_produksi !== undefined
        ? Boolean(row.digunakan_pada_produksi)
        : undefined,
    dibuat_pada: toIsoTimestamp(row.dibuat_pada),
    diperbarui_pada: toIsoTimestamp(row.diperbarui_pada),
  };
}

export async function findAllResep({ produk_id, aktif, search, page, limit }) {
  const conditions = [];
  const values = [];

  if (produk_id) {
    values.push(produk_id);
    conditions.push(`r.produk_id = $${values.length}`);
  }

  if (typeof aktif === "boolean") {
    values.push(aktif);
    conditions.push(`r.aktif = $${values.length}`);
  }

  if (search) {
    values.push(`%${search}%`);
    const idx = values.length;
    conditions.push(
      `(p.nama_produk ILIKE $${idx} OR COALESCE(r.catatan, '') ILIKE $${idx})`
    );
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const countRes = await pool.query(
    `SELECT COUNT(*)::int AS total
     FROM resep r
     JOIN produk p ON p.id = r.produk_id
     ${whereClause};`,
    values
  );
  const totalItems = countRes.rows[0]?.total ?? 0;

  const offset = (page - 1) * limit;
  const listValues = [...values, limit, offset];

  const dataRes = await pool.query(
    `SELECT
       r.*,
       p.nama_produk,
       p.satuan_produk,
       p.aktif AS produk_aktif,
       pa.nama AS pembuat_nama,
       (SELECT COUNT(*)::int FROM detail_resep dr WHERE dr.resep_id = r.id) AS jumlah_komposisi,
       EXISTS(SELECT 1 FROM batch_produksi bp WHERE bp.resep_id = r.id) AS digunakan_pada_produksi
     FROM resep r
     JOIN produk p ON p.id = r.produk_id
     JOIN pengguna_admin pa ON pa.id = r.pengguna_admin_id
     ${whereClause}
     ORDER BY p.nama_produk ASC, r.versi DESC
     LIMIT $${listValues.length - 1} OFFSET $${listValues.length};`,
    listValues
  );

  return {
    items: dataRes.rows.map(mapResepSummaryRow),
    totalItems,
  };
}

export async function findKomposisiByResepId(resepId, db = pool) {
  const result = await db.query(
    `SELECT
       dr.id,
       dr.resep_id,
       dr.bahan_baku_id,
       bb.nama_bahan,
       bb.aktif AS bahan_aktif,
       bb.satuan_dasar,
       bb.harga_referensi,
       dr.satuan_id,
       sb.nama_satuan,
       sb.simbol AS simbol_satuan,
       sb.faktor_konversi,
       sb.konversi_tervalidasi,
       dr.jumlah,
       dr.dibuat_pada,
       dr.diperbarui_pada
     FROM detail_resep dr
     JOIN bahan_baku bb ON bb.id = dr.bahan_baku_id
     JOIN satuan_bahan sb ON sb.id = dr.satuan_id
     WHERE dr.resep_id = $1
     ORDER BY bb.nama_bahan ASC;`,
    [resepId]
  );

  return result.rows.map(mapKomposisiRow);
}

export async function findResepById(id, db = pool) {
  const result = await db.query(
    `SELECT
       r.*,
       p.nama_produk,
       p.satuan_produk,
       p.aktif AS produk_aktif,
       pa.nama AS pembuat_nama,
       EXISTS(SELECT 1 FROM batch_produksi bp WHERE bp.resep_id = r.id) AS digunakan_pada_produksi
     FROM resep r
     JOIN produk p ON p.id = r.produk_id
     JOIN pengguna_admin pa ON pa.id = r.pengguna_admin_id
     WHERE r.id = $1
     LIMIT 1;`,
    [id]
  );

  if (result.rowCount === 0) return null;

  const resep = mapResepSummaryRow(result.rows[0]);
  const komposisi = await findKomposisiByResepId(id, db);
  resep.komposisi = komposisi;
  resep.jumlah_komposisi = komposisi.length;
  resep.total_estimasi_biaya_referensi = roundTo(
    komposisi.reduce((sum, item) => sum + item.estimasi_biaya_referensi, 0),
    2
  );

  return resep;
}

export async function findProdukBasicById(produkId, db = pool) {
  const result = await db.query(
    "SELECT id, nama_produk, satuan_produk, aktif FROM produk WHERE id = $1 LIMIT 1;",
    [produkId]
  );
  return result.rows[0] || null;
}

export async function findDuplicateResepVersi(
  produkId,
  versi,
  excludeResepId = null,
  db = pool
) {
  const values = [produkId, versi];
  let excludeClause = "";

  if (excludeResepId) {
    values.push(excludeResepId);
    excludeClause = `AND id <> $3`;
  }

  const result = await db.query(
    `SELECT id, versi
     FROM resep
     WHERE produk_id = $1
       AND versi = $2
       ${excludeClause}
     LIMIT 1;`,
    values
  );

  return result.rows[0] || null;
}

export async function isResepUsedInBatchProduksi(resepId, db = pool) {
  const result = await db.query(
    "SELECT EXISTS(SELECT 1 FROM batch_produksi WHERE resep_id = $1) AS used;",
    [resepId]
  );
  return Boolean(result.rows[0]?.used);
}

export async function findBahanBakuBasicById(bahanBakuId, db = pool) {
  const result = await db.query(
    "SELECT id, nama_bahan, satuan_dasar, harga_referensi, aktif FROM bahan_baku WHERE id = $1 LIMIT 1;",
    [bahanBakuId]
  );
  return result.rows[0] || null;
}

export async function findSatuanBasicById(satuanId, db = pool) {
  const result = await db.query(
    "SELECT id, bahan_baku_id, nama_satuan, simbol, faktor_konversi, adalah_default FROM satuan_bahan WHERE id = $1 LIMIT 1;",
    [satuanId]
  );
  return result.rows[0] || null;
}

export async function findSatuanByBahanAndName(
  bahanBakuId,
  satuanText,
  db = pool
) {
  const result = await db.query(
    `SELECT id, bahan_baku_id, nama_satuan, simbol, faktor_konversi, adalah_default
     FROM satuan_bahan
     WHERE bahan_baku_id = $1
       AND (
         LOWER(btrim(nama_satuan)) = LOWER(btrim($2))
         OR LOWER(btrim(simbol)) = LOWER(btrim($2))
       )
     ORDER BY adalah_default DESC
     LIMIT 1;`,
    [bahanBakuId, satuanText]
  );
  return result.rows[0] || null;
}

export async function findDefaultSatuanForBahan(
  bahanBakuId,
  satuanDasar,
  db = pool
) {
  const result = await db.query(
    `SELECT id, bahan_baku_id, nama_satuan, simbol, faktor_konversi, adalah_default
     FROM satuan_bahan
     WHERE bahan_baku_id = $1
       AND (
         adalah_default IS TRUE
         OR LOWER(btrim(nama_satuan)) = LOWER(btrim($2))
       )
     ORDER BY adalah_default DESC, faktor_konversi ASC
     LIMIT 1;`,
    [bahanBakuId, satuanDasar]
  );
  return result.rows[0] || null;
}

export async function insertResepRow(data, db) {
  const result = await db.query(
    `INSERT INTO resep (
       produk_id,
       pengguna_admin_id,
       versi,
       hasil_produksi,
       berlaku_mulai,
       catatan,
       aktif
     )
     VALUES (
       $1, $2, $3, $4::numeric,
       COALESCE($5::date, CURRENT_DATE),
       $6, $7
     )
     RETURNING id;`,
    [
      data.produk_id,
      data.pengguna_admin_id,
      data.versi,
      data.hasil_produksi,
      data.berlaku_mulai ?? null,
      data.catatan ?? null,
      data.aktif,
    ]
  );

  return result.rows[0].id;
}

export async function updateResepRow(id, fields, db = pool) {
  const updates = [];
  const values = [];

  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    values.push(value);
    if (key === "hasil_produksi") {
      updates.push(`${key} = $${values.length}::numeric`);
    } else if (key === "berlaku_mulai") {
      updates.push(`${key} = $${values.length}::date`);
    } else {
      updates.push(`${key} = $${values.length}`);
    }
  }

  updates.push("diperbarui_pada = CURRENT_TIMESTAMP");
  values.push(id);

  await db.query(
    `UPDATE resep
     SET ${updates.join(", ")}
     WHERE id = $${values.length};`,
    values
  );

  return findResepById(id, db);
}

export async function hardDeleteResepWithKomposisi(resepId) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM detail_resep WHERE resep_id = $1;", [
      resepId,
    ]);
    await client.query("DELETE FROM resep WHERE id = $1;", [resepId]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function findKomposisiDetailById(resepId, detailId, db = pool) {
  const result = await db.query(
    `SELECT
       dr.id,
       dr.resep_id,
       dr.bahan_baku_id,
       bb.nama_bahan,
       bb.aktif AS bahan_aktif,
       bb.satuan_dasar,
       bb.harga_referensi,
       dr.satuan_id,
       sb.nama_satuan,
       sb.simbol AS simbol_satuan,
       sb.faktor_konversi,
       sb.konversi_tervalidasi,
       dr.jumlah,
       dr.dibuat_pada,
       dr.diperbarui_pada
     FROM detail_resep dr
     JOIN bahan_baku bb ON bb.id = dr.bahan_baku_id
     JOIN satuan_bahan sb ON sb.id = dr.satuan_id
     WHERE dr.id = $1 AND dr.resep_id = $2
     LIMIT 1;`,
    [detailId, resepId]
  );

  return mapKomposisiRow(result.rows[0]);
}

export async function findDuplicateBahanInResep(
  resepId,
  bahanBakuId,
  excludeDetailId = null,
  db = pool
) {
  const values = [resepId, bahanBakuId];
  let excludeClause = "";

  if (excludeDetailId) {
    values.push(excludeDetailId);
    excludeClause = `AND id <> $3`;
  }

  const result = await db.query(
    `SELECT id
     FROM detail_resep
     WHERE resep_id = $1
       AND bahan_baku_id = $2
       ${excludeClause}
     LIMIT 1;`,
    values
  );

  return result.rows[0] || null;
}

export async function insertDetailResepRow(
  { resep_id, bahan_baku_id, satuan_id, jumlah },
  db
) {
  const result = await db.query(
    `INSERT INTO detail_resep (resep_id, bahan_baku_id, satuan_id, jumlah)
     VALUES ($1, $2, $3, $4::numeric)
     RETURNING id;`,
    [resep_id, bahan_baku_id, satuan_id, jumlah]
  );

  return findKomposisiDetailById(resep_id, result.rows[0].id, db);
}

export async function updateDetailResepRow(
  resepId,
  detailId,
  { bahan_baku_id, satuan_id, jumlah },
  db
) {
  await db.query(
    `UPDATE detail_resep
     SET bahan_baku_id = $1,
         satuan_id = $2,
         jumlah = $3::numeric,
         diperbarui_pada = CURRENT_TIMESTAMP
     WHERE id = $4 AND resep_id = $5;`,
    [bahan_baku_id, satuan_id, jumlah, detailId, resepId]
  );

  return findKomposisiDetailById(resepId, detailId, db);
}

export async function deleteDetailResepRow(resepId, detailId, db = pool) {
  await db.query(
    "DELETE FROM detail_resep WHERE id = $1 AND resep_id = $2;",
    [detailId, resepId]
  );
}

export async function clearAllDetailResep(resepId, db) {
  await db.query("DELETE FROM detail_resep WHERE resep_id = $1;", [resepId]);
}
