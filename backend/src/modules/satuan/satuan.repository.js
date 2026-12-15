import pool from "../../config/database.js";

function mapSatuanRow(row) {
  if (!row) return null;

  return {
    id: row.id,
    bahan_baku_id: row.bahan_baku_id,
    nama_bahan: row.nama_bahan,
    satuan_dasar: row.satuan_dasar,
    nama_satuan: row.nama_satuan,
    simbol: row.simbol,
    faktor_konversi: Number(row.faktor_konversi),
    adalah_default: row.adalah_default,
    konversi_tervalidasi:
      row.konversi_tervalidasi !== undefined
        ? Boolean(row.konversi_tervalidasi)
        : true,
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

export async function findAllSatuan({ bahan_baku_id, search, page, limit }) {
  const conditions = [];
  const values = [];

  if (bahan_baku_id) {
    values.push(bahan_baku_id);
    conditions.push(`sb.bahan_baku_id = $${values.length}`);
  }

  if (search) {
    values.push(`%${search}%`);
    const idx = values.length;
    conditions.push(
      `(sb.nama_satuan ILIKE $${idx} OR sb.simbol ILIKE $${idx} OR bb.nama_bahan ILIKE $${idx})`
    );
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const countResult = await pool.query(
    `SELECT COUNT(*)::int AS total
     FROM satuan_bahan sb
     JOIN bahan_baku bb ON bb.id = sb.bahan_baku_id
     ${whereClause};`,
    values
  );
  const totalItems = countResult.rows[0]?.total ?? 0;

  const offset = (page - 1) * limit;
  const listValues = [...values, limit, offset];

  const dataResult = await pool.query(
    `SELECT
       sb.id,
       sb.bahan_baku_id,
       bb.nama_bahan,
       bb.satuan_dasar,
       sb.nama_satuan,
       sb.simbol,
       sb.faktor_konversi,
       sb.adalah_default,
       sb.konversi_tervalidasi,
       sb.dibuat_pada,
       sb.diperbarui_pada
     FROM satuan_bahan sb
     JOIN bahan_baku bb ON bb.id = sb.bahan_baku_id
     ${whereClause}
     ORDER BY bb.nama_bahan ASC, sb.adalah_default DESC, sb.faktor_konversi ASC
     LIMIT $${listValues.length - 1} OFFSET $${listValues.length};`,
    listValues
  );

  return {
    items: dataResult.rows.map(mapSatuanRow),
    totalItems,
  };
}

export async function findSatuanById(id, db = pool) {
  const result = await db.query(
    `SELECT
       sb.id,
       sb.bahan_baku_id,
       bb.nama_bahan,
       bb.satuan_dasar,
       sb.nama_satuan,
       sb.simbol,
       sb.faktor_konversi,
       sb.adalah_default,
       sb.konversi_tervalidasi,
       sb.dibuat_pada,
       sb.diperbarui_pada
     FROM satuan_bahan sb
     JOIN bahan_baku bb ON bb.id = sb.bahan_baku_id
     WHERE sb.id = $1
     LIMIT 1;`,
    [id]
  );

  return mapSatuanRow(result.rows[0]);
}

export async function findDuplicateSatuanName(
  bahanBakuId,
  namaSatuan,
  excludeId = null,
  db = pool
) {
  const values = [bahanBakuId, namaSatuan];
  let excludeClause = "";

  if (excludeId) {
    values.push(excludeId);
    excludeClause = `AND id <> $3`;
  }

  const result = await db.query(
    `SELECT id, nama_satuan
     FROM satuan_bahan
     WHERE bahan_baku_id = $1
       AND LOWER(btrim(nama_satuan)) = LOWER(btrim($2))
       ${excludeClause}
     LIMIT 1;`,
    values
  );

  return result.rows[0] || null;
}

export async function checkBahanExists(bahanBakuId, db = pool) {
  const result = await db.query(
    "SELECT id FROM bahan_baku WHERE id = $1 LIMIT 1;",
    [bahanBakuId]
  );
  return result.rowCount > 0;
}

export async function findBahanSatuanDasar(bahanBakuId, db = pool) {
  const result = await db.query(
    "SELECT id, satuan_dasar FROM bahan_baku WHERE id = $1 LIMIT 1;",
    [bahanBakuId]
  );
  return result.rows[0] || null;
}

export async function insertSatuan({
  bahan_baku_id,
  nama_satuan,
  simbol,
  faktor_konversi,
  adalah_default,
  konversi_tervalidasi = true,
}) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    if (adalah_default) {
      await client.query(
        `UPDATE satuan_bahan
         SET adalah_default = FALSE, diperbarui_pada = CURRENT_TIMESTAMP
         WHERE bahan_baku_id = $1 AND adalah_default IS TRUE;`,
        [bahan_baku_id]
      );
    }

    const inserted = await client.query(
      `INSERT INTO satuan_bahan (bahan_baku_id, nama_satuan, simbol, faktor_konversi, adalah_default, konversi_tervalidasi)
       VALUES ($1, $2, $3, $4::numeric, $5, $6)
       RETURNING id;`,
      [
        bahan_baku_id,
        nama_satuan,
        simbol,
        faktor_konversi,
        adalah_default,
        konversi_tervalidasi,
      ]
    );

    const created = await findSatuanById(inserted.rows[0].id, client);
    await client.query("COMMIT");

    return created;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function updateSatuanById(id, bahanBakuId, fields) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    if (fields.adalah_default === true) {
      await client.query(
        `UPDATE satuan_bahan
         SET adalah_default = FALSE, diperbarui_pada = CURRENT_TIMESTAMP
         WHERE bahan_baku_id = $1 AND id <> $2 AND adalah_default IS TRUE;`,
        [bahanBakuId, id]
      );
    }

    const updates = [];
    const values = [];

    for (const [key, value] of Object.entries(fields)) {
      if (value === undefined) continue;
      values.push(value);
      if (key === "faktor_konversi") {
        updates.push(`${key} = $${values.length}::numeric`);
      } else {
        updates.push(`${key} = $${values.length}`);
      }
    }

    updates.push("diperbarui_pada = CURRENT_TIMESTAMP");
    values.push(id);

    await client.query(
      `UPDATE satuan_bahan
       SET ${updates.join(", ")}
       WHERE id = $${values.length};`,
      values
    );

    const updated = await findSatuanById(id, client);
    await client.query("COMMIT");

    return updated;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function checkSatuanInUse(id, db = pool) {
  const result = await db.query(
    `SELECT
       EXISTS(SELECT 1 FROM detail_pembelian WHERE satuan_id = $1) AS used_in_purchases,
       EXISTS(SELECT 1 FROM detail_resep WHERE satuan_id = $1) AS used_in_recipes;`,
    [id]
  );
  const row = result.rows[0];
  return Boolean(row.used_in_purchases || row.used_in_recipes);
}

export async function deleteSatuanById(id) {
  await pool.query("DELETE FROM satuan_bahan WHERE id = $1;", [id]);
}
