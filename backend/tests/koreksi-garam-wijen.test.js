import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import pool from "../src/config/database.js";
import {
  getLedgerStatsForBahanIds,
  insertLedgerMovement,
} from "../src/modules/persediaan/persediaan.repository.js";

const PREFIX = "[TEST-LEDGER]";
let adminId;
const created = {
  bahanIds: [],
  pembelianIds: [],
};

async function cleanupTestData() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    if (created.bahanIds.length > 0) {
      await client.query(
        `DELETE FROM mutasi_persediaan WHERE bahan_baku_id = ANY($1::uuid[]);`,
        [created.bahanIds]
      );
      await client.query(
        `DELETE FROM detail_pembelian WHERE bahan_baku_id = ANY($1::uuid[]);`,
        [created.bahanIds]
      );
    }
    if (created.pembelianIds.length > 0) {
      await client.query(
        `DELETE FROM pencatatan_pembelian WHERE id = ANY($1::uuid[]);`,
        [created.pembelianIds]
      );
    }
    if (created.bahanIds.length > 0) {
      await client.query(
        `DELETE FROM satuan_bahan WHERE bahan_baku_id = ANY($1::uuid[]);`,
        [created.bahanIds]
      );
      await client.query(`DELETE FROM bahan_baku WHERE id = ANY($1::uuid[]);`, [
        created.bahanIds,
      ]);
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

describe("Persediaan Ledger: Opname Penyesuaian Keluar vs Reversal Pembelian", () => {
  before(async () => {
    const admRes = await pool.query(
      `SELECT id FROM pengguna_admin WHERE aktif IS TRUE LIMIT 1;`
    );
    assert.equal(admRes.rowCount, 1);
    adminId = admRes.rows[0].id;
  });

  after(async () => {
    await cleanupTestData();
    await pool.end();
  });

  it("Opname/kehilangan (penyesuaian_keluar tanpa detail_pembelian_id) TIDAK mengubah rata_biaya_masuk, sedangkan reversal pembelian (dengan detail_pembelian_id) mengoreksinya", async () => {
    const bRes = await pool.query(
      `INSERT INTO bahan_baku (nama_bahan, satuan_dasar, harga_referensi, aktif)
       VALUES ($1, 'gram', 60, TRUE) RETURNING id;`,
      [`${PREFIX} Wijen Putih`]
    );
    const wijenId = bRes.rows[0].id;
    created.bahanIds.push(wijenId);

    const sRes = await pool.query(
      `INSERT INTO satuan_bahan (bahan_baku_id, nama_satuan, simbol, faktor_konversi, adalah_default, konversi_tervalidasi)
       VALUES ($1, 'gram', 'g', 1, TRUE, TRUE) RETURNING id;`,
      [wijenId]
    );
    const gramId = sRes.rows[0].id;

    // Purchase 1: 1000 g @ Rp60/g = Rp60.000
    const p1 = await pool.query(
      `INSERT INTO pencatatan_pembelian (pengguna_admin_id, tanggal_pembelian, metode_input, input_asli, status, total_pembelian)
       VALUES ($1, CURRENT_DATE, 'manual', 'beli wijen 1', 'terkonfirmasi', 60000) RETURNING id;`,
      [adminId]
    );
    created.pembelianIds.push(p1.rows[0].id);

    const dp1 = await pool.query(
      `INSERT INTO detail_pembelian (pembelian_id, bahan_baku_id, satuan_id, nama_bahan_asli, satuan_input, jumlah, jumlah_dasar, harga_satuan, subtotal)
       VALUES ($1, $2, $3, 'Wijen Putih', 'gram', 1000, 1000, 60, 60000) RETURNING id;`,
      [p1.rows[0].id, wijenId, gramId]
    );

    await insertLedgerMovement(
      {
        bahan_baku_id: wijenId,
        detail_pembelian_id: dp1.rows[0].id,
        jenis_mutasi: "masuk_pembelian",
        jumlah: 1000,
        biaya_satuan: 60,
        total_biaya: 60000,
        keterangan: "Pembelian valid 1000g",
      },
      pool
    );

    // Purchase 2 (erroneous inflated price): 1000 g @ Rp120/g = Rp120.000
    const p2 = await pool.query(
      `INSERT INTO pencatatan_pembelian (pengguna_admin_id, tanggal_pembelian, metode_input, input_asli, status, total_pembelian)
       VALUES ($1, CURRENT_DATE, 'manual', 'beli wijen 2 salah harga', 'terkonfirmasi', 120000) RETURNING id;`,
      [adminId]
    );
    created.pembelianIds.push(p2.rows[0].id);

    const dp2 = await pool.query(
      `INSERT INTO detail_pembelian (pembelian_id, bahan_baku_id, satuan_id, nama_bahan_asli, satuan_input, jumlah, jumlah_dasar, harga_satuan, subtotal)
       VALUES ($1, $2, $3, 'Wijen Putih', 'gram', 1000, 1000, 120, 120000) RETURNING id;`,
      [p2.rows[0].id, wijenId, gramId]
    );

    await insertLedgerMovement(
      {
        bahan_baku_id: wijenId,
        detail_pembelian_id: dp2.rows[0].id,
        jenis_mutasi: "masuk_pembelian",
        jumlah: 1000,
        biaya_satuan: 120,
        total_biaya: 120000,
        keterangan: "Pembelian salah input 1000g",
      },
      pool
    );

    // Before reversal: 2000g total, Rp180.000 -> avg Rp90/g
    let stats = (await getLedgerStatsForBahanIds([wijenId])).get(wijenId);
    assert.equal(stats.saldo_stok, 2000);
    assert.equal(stats.rata_biaya_masuk, 90);

    // Stock opname loss (200g lost, NO detail_pembelian_id) -> saldo drops to 1800, rata_biaya_masuk MUST stay Rp90/g!
    await insertLedgerMovement(
      {
        bahan_baku_id: wijenId,
        detail_pembelian_id: null,
        jenis_mutasi: "penyesuaian_keluar",
        jumlah: 200,
        biaya_satuan: 90,
        total_biaya: 18000,
        keterangan: "Susut / tumpah saat opname",
      },
      pool
    );

    stats = (await getLedgerStatsForBahanIds([wijenId])).get(wijenId);
    assert.equal(stats.saldo_stok, 1800);
    assert.equal(stats.rata_biaya_masuk, 90);

    // Explicit purchase reversal of dp2 (linked via detail_pembelian_id) -> saldo drops to 800, avg returns to Rp60/g!
    await insertLedgerMovement(
      {
        bahan_baku_id: wijenId,
        detail_pembelian_id: dp2.rows[0].id,
        jenis_mutasi: "penyesuaian_keluar",
        jumlah: 1000,
        biaya_satuan: 120,
        total_biaya: 120000,
        keterangan: "Reversal kesalahan transaksi pembelian #2",
      },
      pool
    );

    stats = (await getLedgerStatsForBahanIds([wijenId])).get(wijenId);
    assert.equal(stats.saldo_stok, 800);
    assert.equal(stats.rata_biaya_masuk, 60);
  });
});
