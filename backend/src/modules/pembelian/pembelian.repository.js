import pool from "../../config/database.js";

function toIsoDateOnly(value) {
  if (!value) return null;
  if (typeof value === "string") return value.slice(0, 10);
  if (value instanceof Date) {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, "0");
    const day = String(value.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  return String(value);
}

function toIsoTimestamp(value) {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : value;
}

export function mapDraftRow(row) {
  if (!row) return null;

  return {
    id: row.id,
    pengguna_admin_id: row.pengguna_admin_id,
    idempotency_key: row.idempotency_key ?? null,
    sumber_input: row.sumber_input,
    metode_input: row.metode_input,
    input_asli: row.input_asli,
    transkrip: row.transkrip,
    referensi_audio: row.referensi_audio,
    tanggal_pembelian: toIsoDateOnly(row.tanggal_pembelian),
    nama_pemasok: row.nama_pemasok,
    metode_pembayaran: row.metode_pembayaran,
    catatan: row.catatan,
    items: row.parsed_items || [],
    total_estimasi: Number(row.total_estimasi),
    ringkasan: row.metadata_ekstraksi?.summary || null,
    metadata_ekstraksi: row.metadata_ekstraksi || null,
    status: row.status,
    pembelian_terkonfirmasi_id: row.pembelian_terkonfirmasi_id,
    kedaluwarsa_pada: toIsoTimestamp(row.kedaluwarsa_pada),
    dikonfirmasi_pada: toIsoTimestamp(row.dikonfirmasi_pada),
    dibatalkan_pada: toIsoTimestamp(row.dibatalkan_pada),
    dibuat_pada: toIsoTimestamp(row.dibuat_pada),
    diperbarui_pada: toIsoTimestamp(row.diperbarui_pada),
  };
}

export async function insertDraftRecord(data, db = pool) {
  const result = await db.query(
    `INSERT INTO draft_pembelian (
       pengguna_admin_id,
       idempotency_key,
       sumber_input,
       metode_input,
       input_asli,
       transkrip,
       referensi_audio,
       tanggal_pembelian,
       nama_pemasok,
       metode_pembayaran,
       catatan,
       parsed_items,
       total_estimasi,
       metadata_ekstraksi,
       status,
       kedaluwarsa_pada
     )
     VALUES (
       $1, $2, $3, $4, $5, $6, $7,
       COALESCE($8::date, CURRENT_DATE),
       $9, $10, $11,
       $12::jsonb,
       $13::numeric,
       $14::jsonb,
       'draft',
       $15
     )
     RETURNING *;`,
    [
      data.pengguna_admin_id,
      data.idempotency_key ?? null,
      data.sumber_input,
      data.metode_input,
      data.input_asli,
      data.transkrip ?? null,
      data.referensi_audio ?? null,
      data.tanggal_pembelian ?? null,
      data.nama_pemasok ?? null,
      data.metode_pembayaran ?? null,
      data.catatan ?? null,
      JSON.stringify(data.parsed_items),
      data.total_estimasi.toFixed(2),
      JSON.stringify(data.metadata_ekstraksi ?? {}),
      data.kedaluwarsa_pada,
    ]
  );

  return mapDraftRow(result.rows[0]);
}

export async function findDraftByAdminAndIdempotencyKey(
  adminId,
  idempotencyKey,
  db = pool
) {
  const result = await db.query(
    `SELECT * FROM draft_pembelian
     WHERE pengguna_admin_id = $1
       AND idempotency_key = $2
     LIMIT 1;`,
    [adminId, idempotencyKey]
  );
  return result.rows[0] || null;
}

export async function listActiveMasterOptions(db = pool) {
  const [bahanRes, satuanRes, aliasRes] = await Promise.all([
    db.query(
      `SELECT id, nama_bahan, satuan_dasar, harga_referensi
       FROM bahan_baku
       WHERE aktif IS TRUE
       ORDER BY nama_bahan ASC;`
    ),
    db.query(
      `SELECT sb.id, sb.bahan_baku_id, sb.nama_satuan, sb.simbol, sb.faktor_konversi, sb.adalah_default, sb.konversi_tervalidasi
       FROM satuan_bahan sb
       JOIN bahan_baku bb ON bb.id = sb.bahan_baku_id
       WHERE bb.aktif IS TRUE
       ORDER BY sb.adalah_default DESC, sb.faktor_konversi ASC, sb.nama_satuan ASC;`
    ),
    db.query(
      `SELECT a.id, a.bahan_baku_id, a.nama_alias
       FROM alias_bahan_baku a
       JOIN bahan_baku bb ON bb.id = a.bahan_baku_id
       WHERE bb.aktif IS TRUE
       ORDER BY a.nama_alias ASC;`
    ),
  ]);

  const unitsByBahan = new Map();
  for (const u of satuanRes.rows) {
    if (!unitsByBahan.has(u.bahan_baku_id)) unitsByBahan.set(u.bahan_baku_id, []);
    unitsByBahan.get(u.bahan_baku_id).push({
      id: u.id,
      nama_satuan: u.nama_satuan,
      simbol: u.simbol,
      faktor_konversi: Number(u.faktor_konversi),
      adalah_default: u.adalah_default,
      konversi_tervalidasi: Boolean(u.konversi_tervalidasi),
    });
  }

  const aliasByBahan = new Map();
  for (const a of aliasRes.rows) {
    if (!aliasByBahan.has(a.bahan_baku_id)) aliasByBahan.set(a.bahan_baku_id, []);
    aliasByBahan.get(a.bahan_baku_id).push({
      id: a.id,
      nama_alias: a.nama_alias,
    });
  }

  return bahanRes.rows.map((b) => ({
    id: b.id,
    nama_bahan: b.nama_bahan,
    satuan_dasar: b.satuan_dasar,
    harga_referensi: Number(b.harga_referensi),
    satuan: unitsByBahan.get(b.id) || [],
    alias: aliasByBahan.get(b.id) || [],
  }));
}

export async function findDraftById(id, { forUpdate = false } = {}, db = pool) {
  const lockClause = forUpdate ? "FOR UPDATE" : "";
  const result = await db.query(
    `SELECT * FROM draft_pembelian WHERE id = $1 ${lockClause};`,
    [id]
  );
  return result.rows[0] || null;
}

export async function findAllDrafts(
  { adminId, status = "draft", sumber_input, page = 1, limit = 20 },
  db = pool
) {
  await db.query(
    `UPDATE draft_pembelian
     SET status = 'expired',
         diperbarui_pada = CURRENT_TIMESTAMP
     WHERE pengguna_admin_id = $1
       AND status = 'draft'
       AND kedaluwarsa_pada < CURRENT_TIMESTAMP;`,
    [adminId]
  );

  const values = [adminId];
  const conditions = [`pengguna_admin_id = $1`];

  if (status && status !== "all") {
    values.push(status);
    conditions.push(`status = $${values.length}`);
  }

  if (sumber_input) {
    values.push(sumber_input);
    conditions.push(`sumber_input = $${values.length}`);
  }

  const whereClause = `WHERE ${conditions.join(" AND ")}`;

  const countResult = await db.query(
    `SELECT COUNT(*)::int AS total FROM draft_pembelian ${whereClause};`,
    values
  );
  const totalItems = countResult.rows[0]?.total ?? 0;

  const offset = (page - 1) * limit;
  const listValues = [...values, limit, offset];

  const dataResult = await db.query(
    `SELECT *
     FROM draft_pembelian
     ${whereClause}
     ORDER BY dibuat_pada DESC
     LIMIT $${listValues.length - 1} OFFSET $${listValues.length};`,
    listValues
  );

  return {
    items: dataResult.rows.map(mapDraftRow),
    totalItems,
  };
}

export async function markDraftExpired(id, db = pool) {
  const result = await db.query(
    `UPDATE draft_pembelian
     SET status = 'expired',
         diperbarui_pada = CURRENT_TIMESTAMP
     WHERE id = $1 AND status = 'draft'
     RETURNING *;`,
    [id]
  );
  return result.rows[0] || null;
}

export async function updateDraftRecord(id, fields, db = pool) {
  const result = await db.query(
    `UPDATE draft_pembelian
     SET tanggal_pembelian = COALESCE($2::date, tanggal_pembelian),
         nama_pemasok = $3,
         metode_pembayaran = $4,
         catatan = $5,
         parsed_items = $6::jsonb,
         total_estimasi = $7::numeric,
         metadata_ekstraksi = $8::jsonb,
         diperbarui_pada = CURRENT_TIMESTAMP
     WHERE id = $1
     RETURNING *;`,
    [
      id,
      fields.tanggal_pembelian ?? null,
      fields.nama_pemasok,
      fields.metode_pembayaran,
      fields.catatan,
      JSON.stringify(fields.parsed_items),
      fields.total_estimasi.toFixed(2),
      JSON.stringify(fields.metadata_ekstraksi),
    ]
  );

  return mapDraftRow(result.rows[0]);
}

export async function markDraftCancelled(id, db = pool) {
  const result = await db.query(
    `UPDATE draft_pembelian
     SET status = 'cancelled',
         dibatalkan_pada = CURRENT_TIMESTAMP,
         diperbarui_pada = CURRENT_TIMESTAMP
     WHERE id = $1
     RETURNING *;`,
    [id]
  );
  return mapDraftRow(result.rows[0]);
}

export async function markDraftConfirmed(
  id,
  { pembelianId, parsedItems, totalEstimasi, metadataEkstraksi },
  db
) {
  const result = await db.query(
    `UPDATE draft_pembelian
     SET status = 'confirmed',
         pembelian_terkonfirmasi_id = $2,
         dikonfirmasi_pada = CURRENT_TIMESTAMP,
         parsed_items = $3::jsonb,
         total_estimasi = $4::numeric,
         metadata_ekstraksi = $5::jsonb,
         diperbarui_pada = CURRENT_TIMESTAMP
     WHERE id = $1
     RETURNING *;`,
    [
      id,
      pembelianId,
      JSON.stringify(parsedItems),
      totalEstimasi.toFixed(2),
      JSON.stringify(metadataEkstraksi),
    ]
  );
  return mapDraftRow(result.rows[0]);
}

export async function insertConfirmedPurchaseHeader(data, db) {
  const result = await db.query(
    `INSERT INTO pencatatan_pembelian (
       pengguna_admin_id,
       tanggal_pembelian,
       metode_input,
       input_asli,
       transkrip,
       referensi_audio,
       nama_pemasok,
       metode_pembayaran,
       status,
       total_pembelian,
       catatan,
       dikonfirmasi_pada
     )
     VALUES (
       $1, $2::date, $3, $4, $5, $6, $7, $8,
       'terkonfirmasi',
       $9::numeric,
       $10,
       CURRENT_TIMESTAMP
     )
     RETURNING *;`,
    [
      data.pengguna_admin_id,
      data.tanggal_pembelian,
      data.metode_input,
      data.input_asli,
      data.transkrip,
      data.referensi_audio,
      data.nama_pemasok,
      data.metode_pembayaran,
      data.total_pembelian.toFixed(2),
      data.catatan,
    ]
  );

  return result.rows[0];
}

export async function insertConfirmedPurchaseDetail(item, pembelianId, draftId, db) {
  const metadataAi = {
    source_draft_id: draftId,
    status_harga: item.status_harga,
    selisih_persen: item.selisih_persen,
    arah_selisih: item.arah_selisih,
    harga_per_satuan_dasar: item.harga_per_satuan_dasar,
  };

  const result = await db.query(
    `INSERT INTO detail_pembelian (
       pembelian_id,
       bahan_baku_id,
       satuan_id,
       nama_bahan_asli,
       satuan_input,
       jumlah,
       jumlah_dasar,
       harga_satuan,
       subtotal,
       harga_referensi,
       selisih_harga,
       metadata_ai,
       field_belum_lengkap
     )
     VALUES (
       $1, $2, $3, $4, $5,
       $6::numeric,
       $7::numeric,
       $8::numeric,
       $9::numeric,
       $10::numeric,
       $11::numeric,
       $12::jsonb,
       '[]'::jsonb
     )
     RETURNING *;`,
    [
      pembelianId,
      item.bahan_baku_id,
      item.satuan_id,
      item.nama_bahan_input,
      item.satuan_input,
      item.jumlah.toFixed(4),
      item.jumlah_dasar.toFixed(4),
      item.harga_satuan.toFixed(4),
      item.subtotal.toFixed(2),
      item.harga_referensi !== null ? item.harga_referensi.toFixed(4) : null,
      item.selisih_harga !== null ? item.selisih_harga.toFixed(4) : null,
      JSON.stringify(metadataAi),
    ]
  );

  return result.rows[0];
}

export async function insertPurchaseStockMovement(
  { bahanBakuId, detailPembelianId, jumlahDasar, biayaSatuanDasar, subtotal, keterangan },
  db
) {
  const result = await db.query(
    `INSERT INTO mutasi_persediaan (
       bahan_baku_id,
       detail_pembelian_id,
       jenis_mutasi,
       jumlah,
       biaya_satuan,
       total_biaya,
       waktu_mutasi,
       keterangan
     )
     VALUES ($1, $2, 'masuk_pembelian', $3::numeric, $4::numeric, $5::numeric, CURRENT_TIMESTAMP, $6)
     RETURNING *;`,
    [
      bahanBakuId,
      detailPembelianId,
      jumlahDasar.toFixed(4),
      biayaSatuanDasar.toFixed(4),
      subtotal.toFixed(2),
      keterangan,
    ]
  );

  return result.rows[0];
}

export async function findAllPurchases({
  tanggal_dari,
  tanggal_sampai,
  status,
  search,
  page,
  limit,
}) {
  const conditions = [];
  const values = [];

  if (tanggal_dari) {
    values.push(tanggal_dari);
    conditions.push(`pp.tanggal_pembelian >= $${values.length}::date`);
  }

  if (tanggal_sampai) {
    values.push(tanggal_sampai);
    conditions.push(`pp.tanggal_pembelian <= $${values.length}::date`);
  }

  if (status) {
    values.push(status);
    conditions.push(`pp.status = $${values.length}`);
  }

  if (search) {
    values.push(`%${search}%`);
    const idx = values.length;
    conditions.push(
      `(COALESCE(pp.nama_pemasok, '') ILIKE $${idx} OR COALESCE(pp.input_asli, '') ILIKE $${idx} OR COALESCE(pp.catatan, '') ILIKE $${idx})`
    );
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const countResult = await pool.query(
    `SELECT COUNT(*)::int AS total FROM pencatatan_pembelian pp ${whereClause};`,
    values
  );
  const totalItems = countResult.rows[0]?.total ?? 0;

  const offset = (page - 1) * limit;
  const listValues = [...values, limit, offset];

  const dataResult = await pool.query(
    `SELECT
       pp.id,
       pp.pengguna_admin_id,
       pp.tanggal_pembelian,
       pp.metode_input,
       pp.input_asli,
       pp.nama_pemasok,
       pp.metode_pembayaran,
       pp.status,
       pp.total_pembelian,
       pp.catatan,
       pp.dikonfirmasi_pada,
       pp.dibuat_pada,
       pp.diperbarui_pada,
       (SELECT COUNT(*)::int FROM detail_pembelian dp WHERE dp.pembelian_id = pp.id) AS jumlah_item
     FROM pencatatan_pembelian pp
     ${whereClause}
     ORDER BY pp.tanggal_pembelian DESC, pp.dibuat_pada DESC
     LIMIT $${listValues.length - 1} OFFSET $${listValues.length};`,
    listValues
  );

  const items = dataResult.rows.map((row) => ({
    id: row.id,
    pengguna_admin_id: row.pengguna_admin_id,
    tanggal_pembelian: toIsoDateOnly(row.tanggal_pembelian),
    metode_input: row.metode_input,
    input_asli: row.input_asli,
    nama_pemasok: row.nama_pemasok,
    metode_pembayaran: row.metode_pembayaran,
    status: row.status,
    total_pembelian: Number(row.total_pembelian),
    jumlah_item: row.jumlah_item,
    catatan: row.catatan,
    dikonfirmasi_pada: toIsoTimestamp(row.dikonfirmasi_pada),
    dibuat_pada: toIsoTimestamp(row.dibuat_pada),
    diperbarui_pada: toIsoTimestamp(row.diperbarui_pada),
  }));

  return { items, totalItems };
}

export async function findPurchaseByIdWithDetails(id, db = pool) {
  const headerResult = await db.query(
    `SELECT * FROM pencatatan_pembelian WHERE id = $1 LIMIT 1;`,
    [id]
  );

  if (headerResult.rowCount === 0) return null;
  const h = headerResult.rows[0];

  const detailsResult = await db.query(
    `SELECT
       dp.*,
       bb.nama_bahan,
       bb.satuan_dasar,
       sb.nama_satuan,
       sb.simbol AS simbol_satuan,
       sb.faktor_konversi
     FROM detail_pembelian dp
     LEFT JOIN bahan_baku bb ON bb.id = dp.bahan_baku_id
     LEFT JOIN satuan_bahan sb ON sb.id = dp.satuan_id
     WHERE dp.pembelian_id = $1
     ORDER BY dp.dibuat_pada ASC, dp.id ASC;`,
    [id]
  );

  const movementsResult = await db.query(
    `SELECT mp.*
     FROM mutasi_persediaan mp
     JOIN detail_pembelian dp ON dp.id = mp.detail_pembelian_id
     WHERE dp.pembelian_id = $1
     ORDER BY mp.waktu_mutasi ASC, mp.id ASC;`,
    [id]
  );

  return {
    id: h.id,
    pengguna_admin_id: h.pengguna_admin_id,
    tanggal_pembelian: toIsoDateOnly(h.tanggal_pembelian),
    metode_input: h.metode_input,
    input_asli: h.input_asli,
    transkrip: h.transkrip,
    referensi_audio: h.referensi_audio,
    nama_pemasok: h.nama_pemasok,
    metode_pembayaran: h.metode_pembayaran,
    status: h.status,
    total_pembelian: Number(h.total_pembelian),
    catatan: h.catatan,
    dikonfirmasi_pada: toIsoTimestamp(h.dikonfirmasi_pada),
    dibuat_pada: toIsoTimestamp(h.dibuat_pada),
    diperbarui_pada: toIsoTimestamp(h.diperbarui_pada),
    items: detailsResult.rows.map((d) => ({
      id: d.id,
      pembelian_id: d.pembelian_id,
      bahan_baku_id: d.bahan_baku_id,
      nama_bahan: d.nama_bahan,
      nama_bahan_asli: d.nama_bahan_asli,
      satuan_id: d.satuan_id,
      nama_satuan: d.nama_satuan,
      simbol_satuan: d.simbol_satuan,
      satuan_input: d.satuan_input,
      satuan_dasar: d.satuan_dasar,
      faktor_konversi:
        d.faktor_konversi !== null ? Number(d.faktor_konversi) : null,
      jumlah: d.jumlah !== null ? Number(d.jumlah) : null,
      jumlah_dasar: d.jumlah_dasar !== null ? Number(d.jumlah_dasar) : null,
      harga_satuan: d.harga_satuan !== null ? Number(d.harga_satuan) : null,
      subtotal: Number(d.subtotal),
      harga_referensi:
        d.harga_referensi !== null ? Number(d.harga_referensi) : null,
      selisih_harga: d.selisih_harga !== null ? Number(d.selisih_harga) : null,
      metadata_ai: d.metadata_ai,
    })),
    mutasi_persediaan: movementsResult.rows.map((m) => ({
      id: m.id,
      bahan_baku_id: m.bahan_baku_id,
      detail_pembelian_id: m.detail_pembelian_id,
      jenis_mutasi: m.jenis_mutasi,
      jumlah: Number(m.jumlah),
      biaya_satuan: Number(m.biaya_satuan),
      total_biaya: Number(m.total_biaya),
      waktu_mutasi: toIsoTimestamp(m.waktu_mutasi),
      keterangan: m.keterangan,
    })),
  };
}
