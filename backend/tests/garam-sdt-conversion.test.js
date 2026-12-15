import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import app from "../src/app.js";
import pool from "../src/config/database.js";
import env from "../src/config/env.js";
import { signAdminToken } from "../src/modules/auth/auth.service.js";
import { calculateMaterialRequirements } from "../src/modules/produksi/services/materialRequirementCalculator.js";

const PREFIX = "[TEST-GARAM-SDT]";
let server;
let baseUrl;
let admin;
let cookieHeader;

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

async function apiReq(path, { method = "GET", body } = {}) {
  const headers = {
    Origin: new URL(env.FRONTEND_URL).origin,
    Cookie: cookieHeader,
  };
  let payload;
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${baseUrl}/api/v1${path}`, {
    method,
    headers,
    body: payload,
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
}

describe("Konversi Satuan Garam (sdt -> gram) pada Estimasi Produksi", () => {
  before(async () => {
    const admRes = await pool.query(
      `SELECT id, nama, email FROM pengguna_admin WHERE aktif IS TRUE LIMIT 1;`
    );
    assert.equal(admRes.rowCount, 1);
    admin = admRes.rows[0];
    cookieHeader = `${env.JWT_COOKIE_NAME}=${signAdminToken(admin.id)}`;

    server = await new Promise((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    if (server) {
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(resolve));
    }
    await cleanupTestData();
    await pool.end();
  });

  it("1-4. Kalkulator menolak faktor konversi kosong, null, 0, dan negatif tanpa menghasilkan biaya Rp 0", () => {
    for (const badFactor of ["", undefined, null, 0, -5]) {
      const res = calculateMaterialRequirements({
        hasilProduksiResep: 10,
        jumlahTargetProduksi: 5,
        komposisiItems: [
          {
            bahan_baku_id: "30dadb3b-f6a9-49a1-8c52-6e7ee1839b1d",
            nama_bahan: "Garam",
            satuan_id: "926cc9a4-56a4-41d9-86d0-23af57cd2b78",
            nama_satuan: "sdt",
            simbol_satuan: "sdt",
            faktor_konversi: badFactor,
            konversi_tervalidasi: true,
            satuan_dasar: "gram",
            jumlah: 0.5,
            harga_referensi: 23,
          },
        ],
        ledgerStatsByBahanId: new Map([
          ["30dadb3b-f6a9-49a1-8c52-6e7ee1839b1d", { saldo_stok: 1000, rata_biaya_masuk: 23 }],
        ]),
      });

      const item = res.items[0];
      assert.equal(item.konversi_tervalidasi, false);
      assert.equal(item.status_stok, "konversi_tidak_valid");
      assert.equal(item.status_biaya, "konversi_tidak_valid");
      assert.equal(item.kebutuhan_jumlah_dasar, null);
      assert.equal(item.biaya_satuan_dasar, null);
      assert.equal(item.total_biaya_bahan, null);
      assert.equal(res.ringkasan.total_biaya_bahan, null);
      assert.equal(res.ringkasan.semua_stok_cukup, false);
    }
  });

  it("5-10. Alur konfigurasi Garam sdt -> gram terverifikasi via API, hitung 5 pouch & 10 pouch, biaya, stok, dan isolasi bahan lain", async () => {
    // Setup Bahan 1: Garam (gram, Rp23/gram, stok 1000 gram) + satuan sdt unvalidated (1:1)
    const bGaram = await pool.query(
      `INSERT INTO bahan_baku (nama_bahan, satuan_dasar, harga_referensi, aktif)
       VALUES ($1, 'gram', 23, TRUE) RETURNING id;`,
      [`${PREFIX} Garam`]
    );
    const garamId = bGaram.rows[0].id;
    created.bahanIds.push(garamId);

    const sGaramSdt = await pool.query(
      `INSERT INTO satuan_bahan (bahan_baku_id, nama_satuan, simbol, faktor_konversi, adalah_default, konversi_tervalidasi)
       VALUES ($1, 'sdt', 'sdt', 1, FALSE, FALSE) RETURNING id;`,
      [garamId]
    );
    const garamSdtId = sGaramSdt.rows[0].id;

    // Saldo ledger Garam: 1000 gram @ Rp23/gram
    await pool.query(
      `INSERT INTO mutasi_persediaan (bahan_baku_id, jenis_mutasi, jumlah, biaya_satuan, total_biaya, keterangan)
       VALUES ($1, 'penyesuaian_masuk', 1000, 23, 23000, 'Saldo uji Garam 1000 gram');`,
      [garamId]
    );

    // Setup Bahan 2: Gula halus (gram, Rp15/gram, stok 500 gram) to verify isolation
    const bGula = await pool.query(
      `INSERT INTO bahan_baku (nama_bahan, satuan_dasar, harga_referensi, aktif)
       VALUES ($1, 'gram', 15, TRUE) RETURNING id;`,
      [`${PREFIX} Gula Halus`]
    );
    const gulaId = bGula.rows[0].id;
    created.bahanIds.push(gulaId);

    const sGulaGram = await pool.query(
      `INSERT INTO satuan_bahan (bahan_baku_id, nama_satuan, simbol, faktor_konversi, adalah_default, konversi_tervalidasi)
       VALUES ($1, 'gram', 'gram', 1, TRUE, TRUE) RETURNING id;`,
      [gulaId]
    );
    const gulaGramId = sGulaGram.rows[0].id;

    await pool.query(
      `INSERT INTO mutasi_persediaan (bahan_baku_id, jenis_mutasi, jumlah, biaya_satuan, total_biaya, keterangan)
       VALUES ($1, 'penyesuaian_masuk', 500, 15, 7500, 'Saldo uji Gula 500 gram');`,
      [gulaId]
    );

    // Produk + Resep (yield 10 pouch: 0.5 sdt Garam + 100 gram Gula)
    const pRes = await pool.query(
      `INSERT INTO produk (nama_produk, satuan_produk, aktif)
       VALUES ($1, 'pouch', TRUE) RETURNING id;`,
      [`${PREFIX} Onde Ketawa`]
    );
    const produkId = pRes.rows[0].id;
    created.produkIds.push(produkId);

    const rRes = await pool.query(
      `INSERT INTO resep (produk_id, pengguna_admin_id, versi, hasil_produksi, berlaku_mulai, aktif)
       VALUES ($1, $2, 1, 10, CURRENT_DATE, TRUE) RETURNING id;`,
      [produkId, admin.id]
    );
    const resepId = rRes.rows[0].id;
    created.resepIds.push(resepId);

    await pool.query(
      `INSERT INTO detail_resep (resep_id, bahan_baku_id, satuan_id, jumlah)
       VALUES ($1, $2, $3, 0.5), ($1, $4, $5, 100);`,
      [resepId, garamId, garamSdtId, gulaId, gulaGramId]
    );

    // Before verification: Garam is konversi_tidak_valid, Gula is valid
    const estBefore = await apiReq("/estimasi-produksi", {
      method: "POST",
      body: { produk_id: produkId, resep_id: resepId, jumlah_target_pouch: 10 },
    });
    assert.equal(estBefore.status, 201);
    created.estimasiIds.push(estBefore.json.data.estimasi.id);
    const garamBefore = estBefore.json.data.estimasi.hasil_prediksi.kebutuhan_bahan.find(
      (i) => i.bahan_baku_id === garamId
    );
    assert.equal(garamBefore.status_stok, "konversi_tidak_valid");
    assert.equal(garamBefore.total_biaya_bahan, null);

    // Reject invalid updates on PATCH /satuan/:id (0, negative, or verifying without factor)
    const rejZero = await apiReq(`/satuan/${garamSdtId}`, {
      method: "PATCH",
      body: { faktor_konversi: 0, konversi_tervalidasi: true },
    });
    assert.equal(rejZero.status, 400);

    const rejNeg = await apiReq(`/satuan/${garamSdtId}`, {
      method: "PATCH",
      body: { faktor_konversi: -2, konversi_tervalidasi: true },
    });
    assert.equal(rejNeg.status, 400);

    const rejVerifyOnly = await apiReq(`/satuan/${garamSdtId}`, {
      method: "PATCH",
      body: { konversi_tervalidasi: true },
    });
    assert.equal(rejVerifyOnly.status, 400);

    // Verify Garam sdt -> gram using an example measured factor (e.g. 6 gram/sdt)
    const MEASURED_TEST_FACTOR = 6;
    const validUpdate = await apiReq(`/satuan/${garamSdtId}`, {
      method: "PATCH",
      body: {
        faktor_konversi: MEASURED_TEST_FACTOR,
        konversi_tervalidasi: true,
      },
    });
    assert.equal(validUpdate.status, 200);
    assert.equal(validUpdate.json.data.satuan.faktor_konversi, MEASURED_TEST_FACTOR);
    assert.equal(validUpdate.json.data.satuan.konversi_tervalidasi, true);

    // 6. Calculation for 5 pouch: 0.25 sdt * 6 g/sdt = 1.5 gram; cost = 1.5 * Rp23 = Rp34.5
    const est5 = await apiReq("/estimasi-produksi", {
      method: "POST",
      body: { produk_id: produkId, resep_id: resepId, jumlah_target_pouch: 5 },
    });
    assert.equal(est5.status, 201);
    created.estimasiIds.push(est5.json.data.estimasi.id);

    const garam5 = est5.json.data.estimasi.hasil_prediksi.kebutuhan_bahan.find(
      (i) => i.bahan_baku_id === garamId
    );
    const gula5 = est5.json.data.estimasi.hasil_prediksi.kebutuhan_bahan.find(
      (i) => i.bahan_baku_id === gulaId
    );
    assert.equal(garam5.kebutuhan_jumlah_resep, 0.25);
    assert.equal(garam5.kebutuhan_jumlah_dasar, 1.5);
    assert.equal(garam5.biaya_satuan_dasar, 23);
    assert.equal(garam5.total_biaya_bahan, 34.5);
    assert.equal(garam5.status_stok, "cukup");

    // 10. Gula unit & calculation untouched
    assert.equal(gula5.faktor_konversi, 1);
    assert.equal(gula5.kebutuhan_jumlah_dasar, 50);
    assert.equal(gula5.total_biaya_bahan, 750);

    // 7-9. Calculation for 10 pouch: 0.5 sdt * 6 g/sdt = 3 gram; cost = 3 * Rp23 = Rp69
    const est10 = await apiReq("/estimasi-produksi", {
      method: "POST",
      body: { produk_id: produkId, resep_id: resepId, jumlah_target_pouch: 10 },
    });
    assert.equal(est10.status, 201);
    created.estimasiIds.push(est10.json.data.estimasi.id);

    const garam10 = est10.json.data.estimasi.hasil_prediksi.kebutuhan_bahan.find(
      (i) => i.bahan_baku_id === garamId
    );
    assert.equal(garam10.kebutuhan_jumlah_resep, 0.5);
    assert.equal(garam10.kebutuhan_jumlah_dasar, 3);
    assert.equal(garam10.total_biaya_bahan, 69);
    assert.equal(garam10.status_stok, "cukup");

    // 9b. Stock shortage check in gram: 5000 pouch -> 250 sdt * 6 = 1500 gram > 1000 gram -> stok_tidak_cukup (kurang 500 gram)
    const estShort = await apiReq("/estimasi-produksi", {
      method: "POST",
      body: { produk_id: produkId, resep_id: resepId, jumlah_target_pouch: 5000 },
    });
    assert.equal(estShort.status, 201);
    created.estimasiIds.push(estShort.json.data.estimasi.id);

    const garamShort = estShort.json.data.estimasi.hasil_prediksi.kebutuhan_bahan.find(
      (i) => i.bahan_baku_id === garamId
    );
    assert.equal(garamShort.kebutuhan_jumlah_dasar, 1500);
    assert.equal(garamShort.status_stok, "stok_tidak_cukup");
    assert.equal(garamShort.kekurangan_stok, 500);
  });
});
