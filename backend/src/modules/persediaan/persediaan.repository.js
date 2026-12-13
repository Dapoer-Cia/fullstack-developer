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

export function mapMovementRow(row) {
  if (!row) return null;

  const isInbound =
    row.jenis_mutasi === "masuk_pembelian" ||
    row.jenis_mutasi === "penyesuaian_masuk";

  return {
    id: row.id,
    bahan_baku_id: row.bahan_baku_id,
    nama_bahan: row.nama_bahan,
    satuan_dasar: row.satuan_dasar,
    jenis_mutasi: row.jenis_mutasi,
    arah_mutasi: isInbound ? "masuk" : "keluar",
    jumlah: Number(row.jumlah),
    biaya_satuan: Number(row.biaya_satuan),
    total_biaya: Number(row.total_biaya),
    detail_pembelian_id: row.detail_pembelian_id,
    pembelian_id: row.pembelian_id ?? null,
    tanggal_pembelian: toIsoDateOnly(row.tanggal_pembelian),
    batch_produksi_id: row.batch_produksi_id,
    kode_batch: row.kode_batch ?? null,
    tanggal_produksi: toIsoDateOnly(row.tanggal_produksi),
    waktu_mutasi: toIsoTimestamp(row.waktu_mutasi),
    keterangan: row.keterangan,
    dibuat_pada: toIsoTimestamp(row.dibuat_pada),
  };
}

export async function lockBahanBakuRowsInOrder(bahanBakuIds, client) {
  const sortedUniqueIds = [...new Set(bahanBakuIds)].sort();
  if (sortedUniqueIds.length === 0) return [];

  const result = await client.query(
    `SELECT id, nama_bahan, satuan_dasar, harga_referensi, aktif
     FROM bahan_baku
     WHERE id = ANY($1::uuid[])
     ORDER BY id ASC
     FOR UPDATE;`,
    [sortedUniqueIds]
  );

  return result.rows;
}

export async function getLedgerStatsForBahanIds(bahanBakuIds, db = pool) {
  const uniqueIds = [...new Set(bahanBakuIds)];
  const statsMap = new Map();
  if (uniqueIds.length === 0) return statsMap;

  const result = await db.query(
    `SELECT
       bb.id AS bahan_baku_id,
       COALESCE(SUM(
         CASE
           WHEN mp.jenis_mutasi IN ('masuk_pembelian', 'penyesuaian_masuk') THEN mp.jumlah
           ELSE 0
         END
       ), 0) AS total_masuk,
       COALESCE(SUM(
         CASE
           WHEN mp.jenis_mutasi IN ('keluar_produksi', 'penyesuaian_keluar', 'rusak_kadaluarsa') THEN mp.jumlah
           ELSE 0
         END
       ), 0) AS total_keluar,
       COALESCE(SUM(
         CASE
           WHEN mp.jenis_mutasi IN ('masuk_pembelian', 'penyesuaian_masuk') THEN mp.total_biaya
           ELSE 0
         END
       ), 0) AS total_nilai_masuk,
       COALESCE(SUM(
         CASE
           WHEN mp.jenis_mutasi = 'penyesuaian_keluar' AND mp.detail_pembelian_id IS NOT NULL THEN mp.jumlah
           ELSE 0
         END
       ), 0) AS total_reversal_pembelian_qty,
       COALESCE(SUM(
         CASE
           WHEN mp.jenis_mutasi = 'penyesuaian_keluar' AND mp.detail_pembelian_id IS NOT NULL THEN mp.total_biaya
           ELSE 0
         END
       ), 0) AS total_reversal_pembelian_nilai
     FROM bahan_baku bb
     LEFT JOIN mutasi_persediaan mp ON mp.bahan_baku_id = bb.id
     WHERE bb.id = ANY($1::uuid[])
     GROUP BY bb.id;`,
    [uniqueIds]
  );

  for (const row of result.rows) {
    const totalMasuk = Number(row.total_masuk);
    const totalKeluar = Number(row.total_keluar);
    const totalNilaiMasuk = Number(row.total_nilai_masuk);
    const reversalQty = Number(row.total_reversal_pembelian_qty);
    const reversalNilai = Number(row.total_reversal_pembelian_nilai);

    const saldoStok = Number((totalMasuk - totalKeluar).toFixed(4));
    const netInboundQty = Number((totalMasuk - reversalQty).toFixed(4));
    const netInboundNilai = Number((totalNilaiMasuk - reversalNilai).toFixed(2));

    const memilikiBiayaMasuk = netInboundQty > 0 && netInboundNilai > 0;
    const rataBiayaMasuk = memilikiBiayaMasuk
      ? Number((netInboundNilai / netInboundQty).toFixed(4))
      : 0;

    statsMap.set(row.bahan_baku_id, {
      total_masuk: totalMasuk,
      total_keluar: totalKeluar,
      saldo_stok: saldoStok,
      net_inbound_qty: netInboundQty,
      net_inbound_nilai: netInboundNilai,
      memiliki_biaya_masuk: memilikiBiayaMasuk,
      rata_biaya_masuk: rataBiayaMasuk,
    });
  }

  return statsMap;
}

export async function findAllInventoryBalances({ search, aktif, page, limit }) {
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
       bb.id AS bahan_baku_id,
       bb.nama_bahan,
       bb.satuan_dasar,
       bb.harga_referensi,
       bb.aktif,
       COALESCE(SUM(
         CASE
           WHEN mp.jenis_mutasi IN ('masuk_pembelian', 'penyesuaian_masuk') THEN mp.jumlah
           ELSE 0
         END
       ), 0) AS total_masuk,
       COALESCE(SUM(
         CASE
           WHEN mp.jenis_mutasi IN ('keluar_produksi', 'penyesuaian_keluar', 'rusak_kadaluarsa') THEN mp.jumlah
           ELSE 0
         END
       ), 0) AS total_keluar,
       MAX(mp.waktu_mutasi) AS waktu_mutasi_terakhir
     FROM bahan_baku bb
     LEFT JOIN mutasi_persediaan mp ON mp.bahan_baku_id = bb.id
     ${whereClause}
     GROUP BY bb.id
     ORDER BY bb.nama_bahan ASC
     LIMIT $${listValues.length - 1} OFFSET $${listValues.length};`,
    listValues
  );

  const items = dataResult.rows.map((row) => {
    const totalMasuk = Number(row.total_masuk);
    const totalKeluar = Number(row.total_keluar);
    return {
      bahan_baku_id: row.bahan_baku_id,
      nama_bahan: row.nama_bahan,
      satuan_dasar: row.satuan_dasar,
      harga_referensi: Number(row.harga_referensi),
      aktif: row.aktif,
      total_stok_masuk: totalMasuk,
      total_stok_keluar: totalKeluar,
      saldo_stok: Number((totalMasuk - totalKeluar).toFixed(4)),
      waktu_mutasi_terakhir: toIsoTimestamp(row.waktu_mutasi_terakhir),
    };
  });

  return { items, totalItems };
}

export async function findInventoryDetailByBahanId(
  bahanId,
  { page, limit },
  db = pool
) {
  const bahanRes = await db.query(
    `SELECT
       bb.id AS bahan_baku_id,
       bb.nama_bahan,
       bb.satuan_dasar,
       bb.harga_referensi,
       bb.aktif,
       COALESCE(SUM(
         CASE
           WHEN mp.jenis_mutasi IN ('masuk_pembelian', 'penyesuaian_masuk') THEN mp.jumlah
           ELSE 0
         END
       ), 0) AS total_masuk,
       COALESCE(SUM(
         CASE
           WHEN mp.jenis_mutasi IN ('keluar_produksi', 'penyesuaian_keluar', 'rusak_kadaluarsa') THEN mp.jumlah
           ELSE 0
         END
       ), 0) AS total_keluar,
       MAX(mp.waktu_mutasi) AS waktu_mutasi_terakhir
     FROM bahan_baku bb
     LEFT JOIN mutasi_persediaan mp ON mp.bahan_baku_id = bb.id
     WHERE bb.id = $1
     GROUP BY bb.id;`,
    [bahanId]
  );

  if (bahanRes.rowCount === 0) return null;

  const b = bahanRes.rows[0];
  const totalMasuk = Number(b.total_masuk);
  const totalKeluar = Number(b.total_keluar);

  const countMovRes = await db.query(
    `SELECT COUNT(*)::int AS total FROM mutasi_persediaan WHERE bahan_baku_id = $1;`,
    [bahanId]
  );
  const totalMovements = countMovRes.rows[0]?.total ?? 0;
  const offset = (page - 1) * limit;

  const movRes = await db.query(
    `SELECT
       mp.*,
       bb.nama_bahan,
       bb.satuan_dasar,
       dp.pembelian_id,
       pp.tanggal_pembelian,
       bp.kode_batch,
       bp.tanggal_produksi
     FROM mutasi_persediaan mp
     JOIN bahan_baku bb ON bb.id = mp.bahan_baku_id
     LEFT JOIN detail_pembelian dp ON dp.id = mp.detail_pembelian_id
     LEFT JOIN pencatatan_pembelian pp ON pp.id = dp.pembelian_id
     LEFT JOIN batch_produksi bp ON bp.id = mp.batch_produksi_id
     WHERE mp.bahan_baku_id = $1
     ORDER BY mp.waktu_mutasi DESC, mp.id DESC
     LIMIT $2 OFFSET $3;`,
    [bahanId, limit, offset]
  );

  return {
    bahan_baku_id: b.bahan_baku_id,
    nama_bahan: b.nama_bahan,
    satuan_dasar: b.satuan_dasar,
    harga_referensi: Number(b.harga_referensi),
    aktif: b.aktif,
    total_stok_masuk: totalMasuk,
    total_stok_keluar: totalKeluar,
    saldo_stok: Number((totalMasuk - totalKeluar).toFixed(4)),
    waktu_mutasi_terakhir: toIsoTimestamp(b.waktu_mutasi_terakhir),
    riwayat_mutasi: movRes.rows.map(mapMovementRow),
    pagination_mutasi: {
      page,
      limit,
      total_items: totalMovements,
      total_pages: Math.max(1, Math.ceil(totalMovements / limit)),
    },
  };
}

export async function findAllStockMovements({
  bahan_baku_id,
  jenis_mutasi,
  tanggal_dari,
  tanggal_sampai,
  page,
  limit,
}) {
  const conditions = [];
  const values = [];

  if (bahan_baku_id) {
    values.push(bahan_baku_id);
    conditions.push(`mp.bahan_baku_id = $${values.length}`);
  }

  if (jenis_mutasi) {
    values.push(jenis_mutasi);
    conditions.push(`mp.jenis_mutasi = $${values.length}`);
  }

  if (tanggal_dari) {
    values.push(`${tanggal_dari}T00:00:00.000Z`);
    conditions.push(`mp.waktu_mutasi >= $${values.length}::timestamptz`);
  }

  if (tanggal_sampai) {
    values.push(`${tanggal_sampai}T23:59:59.999Z`);
    conditions.push(`mp.waktu_mutasi <= $${values.length}::timestamptz`);
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const countResult = await pool.query(
    `SELECT COUNT(*)::int AS total FROM mutasi_persediaan mp ${whereClause};`,
    values
  );
  const totalItems = countResult.rows[0]?.total ?? 0;

  const offset = (page - 1) * limit;
  const listValues = [...values, limit, offset];

  const dataResult = await pool.query(
    `SELECT
       mp.*,
       bb.nama_bahan,
       bb.satuan_dasar,
       dp.pembelian_id,
       pp.tanggal_pembelian,
       bp.kode_batch,
       bp.tanggal_produksi
     FROM mutasi_persediaan mp
     JOIN bahan_baku bb ON bb.id = mp.bahan_baku_id
     LEFT JOIN detail_pembelian dp ON dp.id = mp.detail_pembelian_id
     LEFT JOIN pencatatan_pembelian pp ON pp.id = dp.pembelian_id
     LEFT JOIN batch_produksi bp ON bp.id = mp.batch_produksi_id
     ${whereClause}
     ORDER BY mp.waktu_mutasi DESC, mp.id DESC
     LIMIT $${listValues.length - 1} OFFSET $${listValues.length};`,
    listValues
  );

  return {
    items: dataResult.rows.map(mapMovementRow),
    totalItems,
  };
}

export async function findStockMovementById(id, db = pool) {
  const result = await db.query(
    `SELECT
       mp.*,
       bb.nama_bahan,
       bb.satuan_dasar,
       dp.pembelian_id,
       pp.tanggal_pembelian,
       bp.kode_batch,
       bp.tanggal_produksi
     FROM mutasi_persediaan mp
     JOIN bahan_baku bb ON bb.id = mp.bahan_baku_id
     LEFT JOIN detail_pembelian dp ON dp.id = mp.detail_pembelian_id
     LEFT JOIN pencatatan_pembelian pp ON pp.id = dp.pembelian_id
     LEFT JOIN batch_produksi bp ON bp.id = mp.batch_produksi_id
     WHERE mp.id = $1
     LIMIT 1;`,
    [id]
  );

  return mapMovementRow(result.rows[0]);
}

export async function insertLedgerMovement(
  {
    bahan_baku_id,
    detail_pembelian_id = null,
    batch_produksi_id = null,
    jenis_mutasi,
    jumlah,
    biaya_satuan,
    total_biaya,
    keterangan = null,
  },
  db
) {
  const result = await db.query(
    `INSERT INTO mutasi_persediaan (
       bahan_baku_id,
       detail_pembelian_id,
       batch_produksi_id,
       jenis_mutasi,
       jumlah,
       biaya_satuan,
       total_biaya,
       waktu_mutasi,
       keterangan
     )
     VALUES ($1, $2, $3, $4, $5::numeric, $6::numeric, $7::numeric, CURRENT_TIMESTAMP, $8)
     RETURNING id;`,
    [
      bahan_baku_id,
      detail_pembelian_id,
      batch_produksi_id,
      jenis_mutasi,
      Number(jumlah).toFixed(4),
      Number(biaya_satuan).toFixed(4),
      Number(total_biaya).toFixed(2),
      keterangan,
    ]
  );

  return findStockMovementById(result.rows[0].id, db);
}
