import pool from "../../config/database.js";

function mapBahanBakuRow(row) {
  if (!row) return null;

  return {
    id: row.id,
    nama_bahan: row.nama_bahan,
    satuan_dasar: row.satuan_dasar,
    harga_referensi: Number(row.harga_referensi),
    aktif: row.aktif,
    stok_tersedia:
      row.stok_tersedia !== undefined ? Number(row.stok_tersedia) : undefined,
    dibuat_pada:
      row.dibuat_pada instanceof Date
        ? row.dibuat_pada.toISOString()
        : row.dibuat_pada,
    diperbarui_pada:
      row.diperbarui_pada instanceof Date
        ? row.diperbarui_pada.toISOString()
        : row.diperbarui_pada,
  };
}

const STOCK_LEDGER_EXPR = `
  COALESCE((
    SELECT SUM(
      CASE
        WHEN mp.jenis_mutasi IN ('masuk_pembelian', 'penyesuaian_masuk') THEN mp.jumlah
        WHEN mp.jenis_mutasi IN ('keluar_produksi', 'penyesuaian_keluar', 'rusak_kadaluarsa') THEN -mp.jumlah
        ELSE 0
      END
    )
    FROM mutasi_persediaan mp
    WHERE mp.bahan_baku_id = bb.id
  ), 0)
`;

export async function findAllBahanBaku({ search, aktif, page, limit }) {
  const conditions = [];
  const values = [];

  if (search) {
    values.push(`%${search}%`);
    conditions.push(`bb.nama_bahan ILIKE $${values.length}`);
  }

  if (typeof aktif === "boolean") {
    values.push(aktif);
    conditions.push(`bb.aktif = $${values.length}`);
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const countResult = await pool.query(
    `SELECT COUNT(*)::int AS total FROM bahan_baku bb ${whereClause};`,
    values
  );
  const totalItems = countResult.rows[0]?.total ?? 0;

  const offset = (page - 1) * limit;
  const listValues = [...values, limit, offset];

  const dataResult = await pool.query(
    `SELECT
       bb.id,
       bb.nama_bahan,
       bb.satuan_dasar,
       bb.harga_referensi,
       bb.aktif,
       ${STOCK_LEDGER_EXPR} AS stok_tersedia,
       bb.dibuat_pada,
       bb.diperbarui_pada
     FROM bahan_baku bb
     ${whereClause}
     ORDER BY bb.nama_bahan ASC
     LIMIT $${listValues.length - 1} OFFSET $${listValues.length};`,
    listValues
  );

  return {
    items: dataResult.rows.map(mapBahanBakuRow),
    totalItems,
  };
}

export async function findBahanBakuById(id, db = pool) {
  const result = await db.query(
    `SELECT
       bb.id,
       bb.nama_bahan,
       bb.satuan_dasar,
       bb.harga_referensi,
       bb.aktif,
       ${STOCK_LEDGER_EXPR} AS stok_tersedia,
       bb.dibuat_pada,
       bb.diperbarui_pada
     FROM bahan_baku bb
     WHERE bb.id = $1
     LIMIT 1;`,
    [id]
  );

  if (result.rowCount === 0) return null;

  const unitsResult = await db.query(
    `SELECT id, bahan_baku_id, nama_satuan, simbol, faktor_konversi, adalah_default, konversi_tervalidasi, dibuat_pada, diperbarui_pada
     FROM satuan_bahan
     WHERE bahan_baku_id = $1
     ORDER BY adalah_default DESC, faktor_konversi ASC, nama_satuan ASC;`,
    [id]
  );

  const aliasResult = await db.query(
    `SELECT id, bahan_baku_id, nama_alias, nama_alias_normal, dibuat_pada, diperbarui_pada
     FROM alias_bahan_baku
     WHERE bahan_baku_id = $1
     ORDER BY nama_alias ASC;`,
    [id]
  );

  const bahan = mapBahanBakuRow(result.rows[0]);
  bahan.satuan = unitsResult.rows.map((u) => ({
    id: u.id,
    bahan_baku_id: u.bahan_baku_id,
    nama_satuan: u.nama_satuan,
    simbol: u.simbol,
    faktor_konversi: Number(u.faktor_konversi),
    adalah_default: u.adalah_default,
    konversi_tervalidasi:
      u.konversi_tervalidasi !== undefined
        ? Boolean(u.konversi_tervalidasi)
        : true,
    dibuat_pada:
      u.dibuat_pada instanceof Date ? u.dibuat_pada.toISOString() : u.dibuat_pada,
    diperbarui_pada:
      u.diperbarui_pada instanceof Date
        ? u.diperbarui_pada.toISOString()
        : u.diperbarui_pada,
  }));
  bahan.alias = aliasResult.rows.map(mapAliasRow);

  return bahan;
}

function mapAliasRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    bahan_baku_id: row.bahan_baku_id,
    nama_alias: row.nama_alias,
    nama_alias_normal: row.nama_alias_normal,
    dibuat_pada:
      row.dibuat_pada instanceof Date
        ? row.dibuat_pada.toISOString()
        : row.dibuat_pada,
    diperbarui_pada:
      row.diperbarui_pada instanceof Date
        ? row.diperbarui_pada.toISOString()
        : row.diperbarui_pada,
  };
}

export async function findAliasesByBahanId(bahanBakuId, db = pool) {
  const result = await db.query(
    `SELECT id, bahan_baku_id, nama_alias, nama_alias_normal, dibuat_pada, diperbarui_pada
     FROM alias_bahan_baku
     WHERE bahan_baku_id = $1
     ORDER BY nama_alias ASC;`,
    [bahanBakuId]
  );
  return result.rows.map(mapAliasRow);
}

export async function findAliasByNormalName(namaAliasNormal, db = pool) {
  const result = await db.query(
    `SELECT a.id, a.bahan_baku_id, a.nama_alias, a.nama_alias_normal, bb.nama_bahan
     FROM alias_bahan_baku a
     JOIN bahan_baku bb ON bb.id = a.bahan_baku_id
     WHERE a.nama_alias_normal = $1
     LIMIT 1;`,
    [namaAliasNormal]
  );
  return result.rows[0] || null;
}

export async function findAliasByIdAndBahanId(aliasId, bahanBakuId, db = pool) {
  const result = await db.query(
    `SELECT id, bahan_baku_id, nama_alias, nama_alias_normal, dibuat_pada, diperbarui_pada
     FROM alias_bahan_baku
     WHERE id = $1 AND bahan_baku_id = $2
     LIMIT 1;`,
    [aliasId, bahanBakuId]
  );
  return mapAliasRow(result.rows[0]);
}

export async function insertAliasBahanBaku(
  { bahan_baku_id, nama_alias, nama_alias_normal },
  db = pool
) {
  const result = await db.query(
    `INSERT INTO alias_bahan_baku (bahan_baku_id, nama_alias, nama_alias_normal)
     VALUES ($1, $2, $3)
     RETURNING id, bahan_baku_id, nama_alias, nama_alias_normal, dibuat_pada, diperbarui_pada;`,
    [bahan_baku_id, nama_alias, nama_alias_normal]
  );
  return mapAliasRow(result.rows[0]);
}

export async function deleteAliasBahanBaku(aliasId, bahanBakuId, db = pool) {
  const result = await db.query(
    `DELETE FROM alias_bahan_baku
     WHERE id = $1 AND bahan_baku_id = $2
     RETURNING id, bahan_baku_id, nama_alias, nama_alias_normal, dibuat_pada, diperbarui_pada;`,
    [aliasId, bahanBakuId]
  );
  return mapAliasRow(result.rows[0]);
}

export async function findBahanBakuByNormalizedName(
  namaBahan,
  excludeId = null,
  db = pool
) {
  const params = [namaBahan];
  let excludeClause = "";

  if (excludeId) {
    params.push(excludeId);
    excludeClause = `AND id <> $2`;
  }

  const result = await db.query(
    `SELECT id, nama_bahan
     FROM bahan_baku
     WHERE LOWER(btrim(nama_bahan)) = LOWER(btrim($1))
       ${excludeClause}
     LIMIT 1;`,
    params
  );

  return result.rows[0] || null;
}

export async function insertBahanBakuWithDefaultUnit({
  nama_bahan,
  satuan_dasar,
  simbol_satuan_dasar,
  harga_referensi,
  aktif,
}) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const inserted = await client.query(
      `INSERT INTO bahan_baku (nama_bahan, satuan_dasar, harga_referensi, aktif)
       VALUES ($1, $2, $3::numeric, $4)
       RETURNING id;`,
      [nama_bahan, satuan_dasar, harga_referensi, aktif]
    );

    const bahanId = inserted.rows[0].id;
    const simbol = (simbol_satuan_dasar || satuan_dasar).slice(0, 20);

    await client.query(
      `INSERT INTO satuan_bahan (bahan_baku_id, nama_satuan, simbol, faktor_konversi, adalah_default)
       VALUES ($1, $2, $3, 1.000000, TRUE);`,
      [bahanId, satuan_dasar, simbol]
    );

    const fullBahan = await findBahanBakuById(bahanId, client);
    await client.query("COMMIT");

    return fullBahan;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function updateBahanBakuById(id, fields) {
  const updates = [];
  const values = [];

  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    values.push(value);
    if (key === "harga_referensi") {
      updates.push(`${key} = $${values.length}::numeric`);
    } else {
      updates.push(`${key} = $${values.length}`);
    }
  }

  updates.push("diperbarui_pada = CURRENT_TIMESTAMP");
  values.push(id);

  await pool.query(
    `UPDATE bahan_baku
     SET ${updates.join(", ")}
     WHERE id = $${values.length};`,
    values
  );

  return findBahanBakuById(id);
}

export async function checkBahanBakuUsage(id, db = pool) {
  const result = await db.query(
    `SELECT
       EXISTS(SELECT 1 FROM detail_pembelian WHERE bahan_baku_id = $1) AS used_in_purchases,
       EXISTS(SELECT 1 FROM detail_resep WHERE bahan_baku_id = $1) AS used_in_recipes,
       EXISTS(SELECT 1 FROM mutasi_persediaan WHERE bahan_baku_id = $1) AS used_in_ledger,
       EXISTS(
         SELECT 1 FROM satuan_bahan sb
         WHERE sb.bahan_baku_id = $1
           AND (
             EXISTS(SELECT 1 FROM detail_pembelian dp WHERE dp.satuan_id = sb.id)
             OR EXISTS(SELECT 1 FROM detail_resep dr WHERE dr.satuan_id = sb.id)
           )
       ) AS units_used;`,
    [id]
  );

  const row = result.rows[0];
  return Boolean(
    row.used_in_purchases ||
      row.used_in_recipes ||
      row.used_in_ledger ||
      row.units_used
  );
}

export async function hardDeleteBahanBaku(id) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM satuan_bahan WHERE bahan_baku_id = $1;", [
      id,
    ]);
    await client.query("DELETE FROM bahan_baku WHERE id = $1;", [id]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
