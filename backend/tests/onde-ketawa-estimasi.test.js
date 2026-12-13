import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import pool from "../src/config/database.js";
import { calculateMaterialRequirements } from "../src/modules/produksi/services/materialRequirementCalculator.js";
import { createEstimasiProduksi } from "../src/modules/estimasi-produksi/estimasiProduksi.service.js";

const PREFIX = "[TEST-EST]";
let adminId;
const created = {
  bahanIds: [],
  produkIds: [],
  resepIds: [],
  estimasiIds: [],
};

async function cleanupTestData() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `DELETE FROM estimasi_produksi WHERE id = ANY($1::uuid[]) OR produk_id = ANY($2::uuid[]);`,
      [created.estimasiIds, created.produkIds]
    );
    await client.query(
      `DELETE FROM detail_resep WHERE resep_id = ANY($1::uuid[]);`,
      [created.resepIds]
    );
    await client.query(`DELETE FROM resep WHERE id = ANY($1::uuid[]);`, [
      created.resepIds,
    ]);
    await client.query(`DELETE FROM produk WHERE id = ANY($1::uuid[]);`, [
      created.produkIds,
    ]);
    await client.query(
      `DELETE FROM mutasi_persediaan WHERE bahan_baku_id = ANY($1::uuid[]);`,
      [created.bahanIds]
    );
    await client.query(
      `DELETE FROM satuan_bahan WHERE bahan_baku_id = ANY($1::uuid[]);`,
      [created.bahanIds]
    );
    await client.query(`DELETE FROM bahan_baku WHERE id = ANY($1::uuid[]);`, [
      created.bahanIds,
    ]);
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

describe("Estimasi Produksi Onde Ketawa: Konversi Valid/Invalid, Biaya Nullable & Biaya Tetap", () => {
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

  it("1. Unit calculator: konversi valid, konversi tidak valid (sendok teh -> gram), harga tidak tersedia, estimasi parsial, dan biaya tetap", () => {
    const komposisi = [
      {
        bahan_baku_id: "11111111-1111-4111-8111-111111111111",
        nama_bahan: "Terigu Cakra",
        satuan_id: "22222222-2222-4222-8222-222222222221",
        nama_satuan: "kg",
        simbol_satuan: "kg",
        faktor_konversi: 1000,
        konversi_tervalidasi: true,
        satuan_dasar: "gram",
        jumlah: 2.5,
        harga_referensi: 12,
      },
      {
        bahan_baku_id: "11111111-1111-4111-8111-111111111112",
        nama_bahan: "Baking Powder",
        satuan_id: "22222222-2222-4222-8222-222222222222",
        nama_satuan: "sendok teh",
        simbol_satuan: "sdt",
        faktor_konversi: 1,
        konversi_tervalidasi: false,
        satuan_dasar: "gram",
        jumlah: 2,
        harga_referensi: 100,
      },
      {
        bahan_baku_id: "11111111-1111-4111-8111-111111111113",
        nama_bahan: "Vanili",
        satuan_id: "22222222-2222-4222-8222-222222222223",
        nama_satuan: "gram",
        simbol_satuan: "g",
        faktor_konversi: 1,
        konversi_tervalidasi: true,
        satuan_dasar: "gram",
        jumlah: 10,
        harga_referensi: 0,
      },
    ];

    const ledgerMap = new Map([
      [
        "11111111-1111-4111-8111-111111111111",
        { saldo_stok: 2000, rata_biaya_masuk: 14 },
      ],
    ]);

    const res = calculateMaterialRequirements({
      hasilProduksiResep: 25,
      jumlahTargetProduksi: 50,
      komposisiItems: komposisi,
      ledgerStatsByBahanId: ledgerMap,
      fixedCosts: { tenaga_kerja: 20000, transportasi: 20000 },
    });

    // Terigu: 2.5 kg * 2 = 5000 g; stok 2000 g -> kurang 3000 g; biaya = 5000 * 14 = 70000
    assert.equal(res.items[0].kebutuhan_jumlah_dasar, 5000);
    assert.equal(res.items[0].status_stok, "kurang");
    assert.equal(res.items[0].kekurangan_stok, 3000);
    assert.equal(res.items[0].biaya_satuan_dasar, 14);
    assert.equal(res.items[0].total_biaya_bahan, 70000);

    // Baking Powder: konversi_tervalidasi = false -> null cost & null shortage (never fake 1:1!)
    assert.equal(res.items[1].status_stok, "konversi_tidak_valid");
    assert.equal(res.items[1].kebutuhan_jumlah_dasar, null);
    assert.equal(res.items[1].kekurangan_stok, null);
    assert.equal(res.items[1].biaya_satuan_dasar, null);
    assert.equal(res.items[1].total_biaya_bahan, null);

    // Vanili: no ledger cost and harga_referensi = 0 -> null cost (never Rp0!)
    assert.equal(res.items[2].status_biaya, "harga_tidak_tersedia");
    assert.equal(res.items[2].biaya_satuan_dasar, null);
    assert.equal(res.items[2].total_biaya_bahan, null);

    // Partial summary + fixed costs
    assert.equal(res.ringkasan.status_estimasi_biaya, "parsial");
    assert.equal(res.ringkasan.estimasi_biaya_lengkap, false);
    assert.equal(res.ringkasan.total_biaya_bahan, 70000);
    assert.equal(res.ringkasan.biaya_tetap.total_biaya_tetap, 40000);
    assert.equal(res.ringkasan.total_biaya_produksi, 110000);
    assert.equal(res.ringkasan.hpp_per_pouch, 2200);
  });

  it("2. Database integration: estimasi produksi membaca kolom konversi_tervalidasi dari satuan_bahan", async () => {
    const b1 = await pool.query(
      `INSERT INTO bahan_baku (nama_bahan, satuan_dasar, harga_referensi, aktif)
       VALUES ($1, 'gram', 15, TRUE) RETURNING id;`,
      [`${PREFIX} Terigu Onde`]
    );
    const teriguId = b1.rows[0].id;
    created.bahanIds.push(teriguId);

    const s1 = await pool.query(
      `INSERT INTO satuan_bahan (bahan_baku_id, nama_satuan, simbol, faktor_konversi, adalah_default, konversi_tervalidasi)
       VALUES ($1, 'sendok teh', 'sdt', 1, FALSE, FALSE) RETURNING id;`,
      [teriguId]
    );
    const sdtId = s1.rows[0].id;

    const p1 = await pool.query(
      `INSERT INTO produk (nama_produk, satuan_produk, aktif)
       VALUES ($1, 'pouch', TRUE) RETURNING id;`,
      [`${PREFIX} Onde Ketawa Unyil`]
    );
    const produkId = p1.rows[0].id;
    created.produkIds.push(produkId);

    const r1 = await pool.query(
      `INSERT INTO resep (produk_id, pengguna_admin_id, versi, hasil_produksi, berlaku_mulai, aktif)
       VALUES ($1, $2, 1, 25, CURRENT_DATE, TRUE) RETURNING id;`,
      [produkId, adminId]
    );
    const resepId = r1.rows[0].id;
    created.resepIds.push(resepId);

    await pool.query(
      `INSERT INTO detail_resep (resep_id, bahan_baku_id, satuan_id, jumlah)
       VALUES ($1, $2, $3, 3);`,
      [resepId, teriguId, sdtId]
    );

    const est = await createEstimasiProduksi(adminId, {
      produk_id: produkId,
      resep_id: resepId,
      jumlah_target_pouch: 50,
      status: "draft",
    });
    created.estimasiIds.push(est.id);

    const item = est.hasil_prediksi.kebutuhan_bahan[0];
    assert.equal(item.konversi_tervalidasi, false);
    assert.equal(item.status_stok, "konversi_tidak_valid");
    assert.equal(item.total_biaya_bahan, null);
    assert.equal(est.hasil_prediksi.ringkasan.total_biaya_bahan, null);
    assert.equal(
      est.hasil_prediksi.ringkasan.status_estimasi_biaya,
      "tidak_tersedia"
    );
  });
});
