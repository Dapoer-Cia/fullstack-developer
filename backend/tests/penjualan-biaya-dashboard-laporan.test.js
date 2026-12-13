import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import app from "../src/app.js";
import pool from "../src/config/database.js";
import env from "../src/config/env.js";
import { signAdminToken } from "../src/modules/auth/auth.service.js";
import { createPenjualan } from "../src/modules/penjualan/penjualan.service.js";

const TEST_PREFIX = "[SALES-TEST]";
const RANDOM_UUID = "00000000-0000-4000-8000-000000000099";

let server;
let baseUrl;
let admin;
let token;

const cleanupIds = {
  bahanIds: [],
  produkIds: [],
  resepIds: [],
  draftIds: [],
  pembelianIds: [],
  batchIds: [],
  penjualanIds: [],
  biayaIds: [],
};

async function cleanupTestData() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const prefixBahan = await client.query(
      `SELECT id FROM bahan_baku WHERE nama_bahan LIKE $1;`,
      [`${TEST_PREFIX}%`]
    );
    const allBahanIds = [
      ...new Set([
        ...cleanupIds.bahanIds,
        ...prefixBahan.rows.map((r) => r.id),
      ]),
    ];

    const prefixProduk = await client.query(
      `SELECT id FROM produk WHERE nama_produk LIKE $1;`,
      [`${TEST_PREFIX}%`]
    );
    const allProdukIds = [
      ...new Set([
        ...cleanupIds.produkIds,
        ...prefixProduk.rows.map((r) => r.id),
      ]),
    ];

    await client.query(
      `DELETE FROM catatan_penjualan
       WHERE id = ANY($1::uuid[])
          OR produk_id = ANY($2::uuid[])
          OR kode_transaksi LIKE 'TRX-STEST-%';`,
      [cleanupIds.penjualanIds, allProdukIds]
    );

    await client.query(
      `DELETE FROM biaya_operasional
       WHERE id = ANY($1::uuid[])
          OR keterangan LIKE $2;`,
      [cleanupIds.biayaIds, `${TEST_PREFIX}%`]
    );

    if (cleanupIds.batchIds.length > 0 || allBahanIds.length > 0 || allProdukIds.length > 0) {
      await client.query(
        `DELETE FROM mutasi_persediaan
         WHERE batch_produksi_id = ANY($1::uuid[])
            OR bahan_baku_id = ANY($2::uuid[])
            OR batch_produksi_id IN (SELECT id FROM batch_produksi WHERE produk_id = ANY($3::uuid[]));`,
        [cleanupIds.batchIds, allBahanIds, allProdukIds]
      );
    }

    if (cleanupIds.draftIds.length > 0 || cleanupIds.pembelianIds.length > 0 || allBahanIds.length > 0) {
      const linkedPembelian = await client.query(
        `SELECT DISTINCT pembelian_id
         FROM detail_pembelian
         WHERE pembelian_id = ANY($1::uuid[])
            OR bahan_baku_id = ANY($2::uuid[]);`,
        [cleanupIds.pembelianIds, allBahanIds]
      );
      const allPembelianIds = [
        ...new Set([
          ...cleanupIds.pembelianIds,
          ...linkedPembelian.rows.map((r) => r.pembelian_id),
        ]),
      ];

      await client.query(
        `DELETE FROM detail_pembelian
         WHERE pembelian_id = ANY($1::uuid[])
            OR bahan_baku_id = ANY($2::uuid[]);`,
        [allPembelianIds, allBahanIds]
      );
      await client.query(
        `DELETE FROM draft_pembelian
         WHERE id = ANY($1::uuid[])
            OR pembelian_terkonfirmasi_id = ANY($2::uuid[])
            OR input_asli LIKE $3;`,
        [cleanupIds.draftIds, allPembelianIds, `${TEST_PREFIX}%`]
      );
      if (allPembelianIds.length > 0) {
        await client.query(
          `DELETE FROM pencatatan_pembelian WHERE id = ANY($1::uuid[]);`,
          [allPembelianIds]
        );
      }
    }

    if (cleanupIds.batchIds.length > 0 || allProdukIds.length > 0) {
      await client.query(
        `DELETE FROM batch_produksi
         WHERE id = ANY($1::uuid[])
            OR produk_id = ANY($2::uuid[])
            OR kode_batch LIKE 'BATCH-STEST-%';`,
        [cleanupIds.batchIds, allProdukIds]
      );
    }

    if (cleanupIds.resepIds.length > 0 || allProdukIds.length > 0) {
      await client.query(
        `DELETE FROM detail_resep
         WHERE resep_id = ANY($1::uuid[])
            OR resep_id IN (SELECT id FROM resep WHERE produk_id = ANY($2::uuid[]));`,
        [cleanupIds.resepIds, allProdukIds]
      );
      await client.query(
        `DELETE FROM resep
         WHERE id = ANY($1::uuid[])
            OR produk_id = ANY($2::uuid[]);`,
        [cleanupIds.resepIds, allProdukIds]
      );
    }

    if (allProdukIds.length > 0) {
      await client.query(`DELETE FROM produk WHERE id = ANY($1::uuid[]);`, [
        allProdukIds,
      ]);
    }

    if (allBahanIds.length > 0) {
      await client.query(
        `DELETE FROM satuan_bahan WHERE bahan_baku_id = ANY($1::uuid[]);`,
        [allBahanIds]
      );
      await client.query(`DELETE FROM bahan_baku WHERE id = ANY($1::uuid[]);`, [
        allBahanIds,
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

async function api(
  path,
  { method = "GET", body, auth = true, useCookie = false, includeOrigin = true } = {}
) {
  const headers = {};
  if (auth) {
    if (useCookie) {
      headers.Cookie = `${env.JWT_COOKIE_NAME}=${token}`;
      if (includeOrigin) {
        headers.Origin = env.FRONTEND_URL;
      }
    } else {
      headers.Authorization = `Bearer ${token}`;
    }
  }
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("text/csv")) {
    const text = await res.text();
    return {
      status: res.status,
      contentType,
      disposition: res.headers.get("content-disposition"),
      text,
    };
  }

  const json = await res.json().catch(() => null);
  return { status: res.status, contentType, json };
}

describe("Integrasi Penjualan, Biaya Operasional, Dashboard & Laporan", () => {
  let teriguId;
  let teriguKgSatuanId;
  let produkOriginalId;
  let produkCokelatId;
  let batchOriginalId;
  let batchCokelatId;
  let saleUtamaId;
  let saleCokelatId;
  let biayaKemasanId;
  let biayaListrikId;
  let biayaTransportId;

  before(async () => {
    await cleanupTestData();

    const adminRes = await pool.query(
      `SELECT id, nama, email FROM pengguna_admin WHERE aktif IS TRUE LIMIT 1;`
    );
    assert.equal(adminRes.rowCount, 1, "Singleton active admin harus tersedia");
    admin = adminRes.rows[0];
    token = signAdminToken(admin.id);

    server = await new Promise((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
  });

  after(async () => {
    await cleanupTestData();
    if (server) {
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(resolve));
    }
    await pool.end();
  });

  it("1. Menolak request tanpa autentikasi (401) & memvalidasi CSRF Origin pada Cookie", async () => {
    const endpoints = [
      "/penjualan",
      "/biaya-operasional",
      "/dashboard/summary",
      "/dashboard/charts",
      "/dashboard/recent-transactions",
      "/laporan/penjualan",
      "/laporan/pembelian",
      "/laporan/biaya-operasional",
      "/laporan/pengeluaran",
      "/laporan/laba-rugi",
      "/laporan/produk-terjual",
    ];

    for (const ep of endpoints) {
      const res = await api(ep, { auth: false });
      assert.equal(res.status, 401, `Endpoint ${ep} wajib mengembalikan 401`);
    }

    // Cookie without Origin on POST must fail with 403
    const csrfBlocked = await api("/biaya-operasional", {
      method: "POST",
      useCookie: true,
      includeOrigin: false,
      body: {
        kategori: "kemasan",
        keterangan: `${TEST_PREFIX} Uji CSRF`,
        jumlah_biaya: 10000,
      },
    });
    assert.equal(csrfBlocked.status, 403);
  });

  it("2. Dashboard & Laporan mengembalikan nilai 0 pada periode/database kosong tanpa dummy data", async () => {
    const summaryRes = await api("/dashboard/summary?bulan=2025-01");
    assert.equal(summaryRes.status, 200);
    const k = summaryRes.json.data.keuangan;
    assert.equal(k.total_penjualan, 0);
    assert.equal(k.total_pembelian_bahan_baku, 0);
    assert.equal(k.total_biaya_operasional, 0);
    assert.equal(k.total_pengeluaran, 0);
    assert.equal(k.laba_rugi_operasional, 0);
    assert.equal(k.status_laba_rugi, "impas");

    const chartsRes = await api("/dashboard/charts?bulan=2025-01");
    assert.equal(chartsRes.status, 200);
    assert.deepEqual(
      chartsRes.json.data.perbandingan_penjualan_pengeluaran.labels,
      []
    );

    const lrEmpty = await api("/laporan/laba-rugi?bulan=2025-01");
    assert.equal(lrEmpty.status, 200);
    assert.equal(lrEmpty.json.data.ringkasan.laba_rugi_operasional, 0);
    assert.equal(lrEmpty.json.data.items.length, 0);
  });

  it("3. Setup Master Data, Pembelian Bahan Baku (Rp150.000), dan 2 Batch Produksi Selesai", async () => {
    const bTerigu = await api("/bahan-baku", {
      method: "POST",
      body: {
        nama_bahan: `${TEST_PREFIX} Tepung Terigu`,
        satuan_dasar: "gram",
        harga_referensi: 15,
      },
    });
    assert.equal(bTerigu.status, 201);
    teriguId = bTerigu.json.data.bahan_baku.id;
    cleanupIds.bahanIds.push(teriguId);

    const sKg = await api("/satuan", {
      method: "POST",
      body: {
        bahan_baku_id: teriguId,
        nama_satuan: "kilogram",
        simbol: "kg",
        faktor_konversi: 1000,
        adalah_default: false,
      },
    });
    assert.equal(sKg.status, 201);
    teriguKgSatuanId = sKg.json.data.satuan.id;

    const pOrig = await api("/produk", {
      method: "POST",
      body: {
        nama_produk: `${TEST_PREFIX} Onde Ketawa Original`,
        satuan_produk: "pouch",
        aktif: true,
      },
    });
    assert.equal(pOrig.status, 201);
    produkOriginalId = pOrig.json.data.produk.id;
    cleanupIds.produkIds.push(produkOriginalId);

    const pCok = await api("/produk", {
      method: "POST",
      body: {
        nama_produk: `${TEST_PREFIX} Onde Ketawa Cokelat`,
        satuan_produk: "pouch",
        aktif: true,
      },
    });
    assert.equal(pCok.status, 201);
    produkCokelatId = pCok.json.data.produk.id;
    cleanupIds.produkIds.push(produkCokelatId);

    // Resep: 25 pouch membutuhkan 2.5 kg (2500 g) Terigu -> 100 g Terigu per pouch
    for (const prodId of [produkOriginalId, produkCokelatId]) {
      const rRes = await api("/resep", {
        method: "POST",
        body: {
          produk_id: prodId,
          versi: 1,
          hasil_produksi: 25,
          aktif: true,
          komposisi: [
            {
              bahan_baku_id: teriguId,
              satuan_id: teriguKgSatuanId,
              jumlah: 2.5,
            },
          ],
        },
      });
      assert.equal(rRes.status, 201);
      cleanupIds.resepIds.push(rRes.json.data.resep.id);
    }

    // Pembelian 2026-12-01: 10 kg (10000 g) Terigu @ Rp15.000/kg = Rp150.000 (Rp15/gram)
    const draftRes = await api("/pembelian/draft", {
      method: "POST",
      body: {
        metode_input: "manual",
        input_asli: `${TEST_PREFIX} Beli 10 kg terigu`,
        tanggal_pembelian: "2026-12-01",
        nama_pemasok: "Pemasok Utama Terigu",
        metode_pembayaran: "transfer",
        items: [
          {
            bahan_baku_id: teriguId,
            satuan_id: teriguKgSatuanId,
            jumlah: 10,
            harga_satuan: 15000,
          },
        ],
      },
    });
    assert.equal(draftRes.status, 201);
    cleanupIds.draftIds.push(draftRes.json.data.draft.id);

    const confirmRes = await api(
      `/pembelian/draft/${draftRes.json.data.draft.id}/confirm`,
      { method: "POST" }
    );
    assert.equal(confirmRes.status, 201);
    cleanupIds.pembelianIds.push(confirmRes.json.data.pembelian.id);

    // Batch 1 (2026-12-02): 50 pouch Original (memakai 5000 g Terigu -> HPP Rp1.500/pouch)
    const b1 = await api("/batch-produksi", {
      method: "POST",
      body: {
        produk_id: produkOriginalId,
        kode_batch: `BATCH-STEST-ORIG-${Date.now()}`,
        tanggal_produksi: "2026-12-02",
        jumlah_produksi: 50,
      },
    });
    assert.equal(b1.status, 201);
    batchOriginalId = b1.json.data.batch.id;
    cleanupIds.batchIds.push(batchOriginalId);
    await api(`/batch-produksi/${batchOriginalId}/start`, { method: "PATCH" });
    const b1Done = await api(`/batch-produksi/${batchOriginalId}/complete`, {
      method: "PATCH",
      body: { jumlah_produksi: 50 },
    });
    assert.equal(b1Done.status, 200);
    assert.equal(b1Done.json.data.batch.sisa_stok_pouch, 50);

    // Batch 2 (2026-12-03): 25 pouch Cokelat (memakai 2500 g Terigu -> HPP Rp1.500/pouch)
    const b2 = await api("/batch-produksi", {
      method: "POST",
      body: {
        produk_id: produkCokelatId,
        kode_batch: `BATCH-STEST-COK-${Date.now()}`,
        tanggal_produksi: "2026-12-03",
        jumlah_produksi: 25,
      },
    });
    assert.equal(b2.status, 201);
    batchCokelatId = b2.json.data.batch.id;
    cleanupIds.batchIds.push(batchCokelatId);
    await api(`/batch-produksi/${batchCokelatId}/start`, { method: "PATCH" });
    const b2Done = await api(`/batch-produksi/${batchCokelatId}/complete`, {
      method: "PATCH",
      body: { jumlah_produksi: 25 },
    });
    assert.equal(b2Done.status, 200);
  });

  it("4. Pencatatan Penjualan: menolak produk tidak ditemukan (404), jumlah <= 0 (400), dan nominal tidak valid (400)", async () => {
    const notFoundProd = await api("/penjualan", {
      method: "POST",
      body: {
        produk_id: RANDOM_UUID,
        kanal_penjualan: "whatsapp",
        jumlah_terjual: 5,
        harga_satuan: 15000,
      },
    });
    assert.equal(notFoundProd.status, 404);

    const zeroQty = await api("/penjualan", {
      method: "POST",
      body: {
        produk_id: produkOriginalId,
        kanal_penjualan: "whatsapp",
        jumlah_terjual: 0,
        harga_satuan: 15000,
      },
    });
    assert.equal(zeroQty.status, 400);

    const negQty = await api("/penjualan", {
      method: "POST",
      body: {
        produk_id: produkOriginalId,
        kanal_penjualan: "whatsapp",
        jumlah_terjual: -3,
        harga_satuan: 15000,
      },
    });
    assert.equal(negQty.status, 400);

    const invalidPriceZero = await api("/penjualan", {
      method: "POST",
      body: {
        produk_id: produkOriginalId,
        kanal_penjualan: "whatsapp",
        jumlah_terjual: 3,
        harga_satuan: 0,
      },
    });
    assert.equal(invalidPriceZero.status, 400);

    const invalidPriceText = await api("/penjualan", {
      method: "POST",
      body: {
        produk_id: produkOriginalId,
        kanal_penjualan: "whatsapp",
        jumlah_terjual: 3,
        harga_satuan: "gratis",
      },
    });
    assert.equal(invalidPriceText.status, 400);
  });

  it("5. Pencatatan Penjualan: create valid menghitung total di backend, mengurangi stok produk jadi, dan TIDAK memotong bahan baku lagi", async () => {
    const persBefore = await api(`/persediaan/${teriguId}`);
    assert.equal(persBefore.json.data.persediaan.saldo_stok, 2500);

    const kodeUnik = `TRX-STEST-MAIN-${Date.now()}`;
    const createRes = await api("/penjualan", {
      method: "POST",
      useCookie: true,
      body: {
        produk_id: produkOriginalId,
        kode_transaksi: kodeUnik,
        tanggal_penjualan: "2026-12-05",
        kanal_penjualan: "whatsapp",
        nama_pelanggan: "Ibu Sari",
        metode_pembayaran: "transfer",
        jumlah_terjual: 20,
        harga_satuan: 15000,
        // Spoofed total from client must be ignored by backend!
        total_penjualan: 100,
        catatan: "Pesanan pengajian",
      },
    });
    assert.equal(createRes.status, 201, JSON.stringify(createRes.json));
    const sale = createRes.json.data.penjualan;
    saleUtamaId = sale.id;
    cleanupIds.penjualanIds.push(saleUtamaId);

    assert.equal(sale.total_penjualan, 300000); // 20 * 15000 (not 100!)
    assert.equal(sale.hpp_per_unit, 1500);
    assert.equal(sale.total_hpp_bahan, 30000);
    assert.equal(sale.estimasi_laba_kotor, 270000);

    // Duplicate kode_transaksi -> 409
    const dupRes = await api("/penjualan", {
      method: "POST",
      body: {
        produk_id: produkOriginalId,
        kode_transaksi: kodeUnik,
        kanal_penjualan: "whatsapp",
        jumlah_terjual: 2,
        harga_satuan: 15000,
      },
    });
    assert.equal(dupRes.status, 409);

    // Raw material stock MUST remain untouched (2500 g)
    const persAfter = await api(`/persediaan/${teriguId}`);
    assert.equal(persAfter.json.data.persediaan.saldo_stok, 2500);

    // Finished goods stock on Batch Original MUST drop 50 -> 30
    const stokProduk = await api(
      `/penjualan/stok-produk?produk_id=${produkOriginalId}`
    );
    assert.equal(stokProduk.status, 200);
    assert.equal(stokProduk.json.data.items[0].stok_tersedia, 30);
  });

  it("6. Pencatatan Penjualan: list, detail, update valid, dan penolakan update melebihi stok", async () => {
    const listRes = await api(`/penjualan?produk_id=${produkOriginalId}`);
    assert.equal(listRes.status, 200);
    assert.equal(listRes.json.data.items.length, 1);

    const detRes = await api(`/penjualan/${saleUtamaId}`);
    assert.equal(detRes.status, 200);
    assert.equal(detRes.json.data.penjualan.id, saleUtamaId);

    // Update melebihi kapasitas batch (55 > 50) -> 409
    const overUpdate = await api(`/penjualan/${saleUtamaId}`, {
      method: "PATCH",
      body: { jumlah_terjual: 55 },
    });
    assert.equal(overUpdate.status, 409);

    // Update valid: 20 -> 25 pouch @ Rp16.000 = Rp400.000 (sisa stok batch Original = 50 - 25 = 25)
    const updRes = await api(`/penjualan/${saleUtamaId}`, {
      method: "PATCH",
      body: {
        jumlah_terjual: 25,
        harga_satuan: 16000,
      },
    });
    assert.equal(updRes.status, 200);
    assert.equal(updRes.json.data.penjualan.total_penjualan, 400000);
    assert.equal(updRes.json.data.penjualan.total_hpp_bahan, 37500);
  });

  it("7. Pencatatan Penjualan: rollback atomik saat salah satu item/operasi gagal & konkurensi paralel (Promise.all) & cancel membalikkan stok", async () => {
    // Multi-item rollback: Item 1 valid (5 Original), Item 2 meminta 100 Cokelat (> 25 tersedia) -> 409 & Item 1 tidak tersimpan
    const multiFail = await api("/penjualan", {
      method: "POST",
      body: {
        tanggal_penjualan: "2026-12-05",
        kanal_penjualan: "toko",
        items: [
          {
            produk_id: produkOriginalId,
            jumlah_terjual: 5,
            harga_satuan: 15000,
          },
          {
            produk_id: produkCokelatId,
            jumlah_terjual: 100,
            harga_satuan: 18000,
          },
        ],
      },
    });
    assert.equal(multiFail.status, 409);

    // Simulate mid-transaction DB failure via beforeCommitHook -> must rollback
    await assert.rejects(
      () =>
        createPenjualan(
          admin.id,
          {
            isMultiItem: false,
            tanggal_penjualan: "2026-12-05",
            kanal_penjualan: "toko",
            items: [
              {
                produk_id: produkOriginalId,
                jumlah_terjual: 5,
                harga_satuan: 15000,
              },
            ],
          },
          {
            beforeCommitHook: async () => {
              throw new Error("Simulated mid-sale commit failure");
            },
          }
        ),
      /Simulated mid-sale commit failure/
    );

    // Verify Batch Original still has exactly 25 pouches left after both rollbacks!
    const checkStok = await api(
      `/penjualan/stok-produk?produk_id=${produkOriginalId}`
    );
    assert.equal(checkStok.json.data.items[0].stok_tersedia, 25);

    // Parallel Concurrency Race (Promise.all): 2 buyers simultaneously request 20 pouches from 25 remaining
    const [raceA, raceB] = await Promise.all([
      api("/penjualan", {
        method: "POST",
        body: {
          produk_id: produkOriginalId,
          tanggal_penjualan: "2026-12-05",
          kanal_penjualan: "whatsapp",
          jumlah_terjual: 20,
          harga_satuan: 15000,
        },
      }),
      api("/penjualan", {
        method: "POST",
        body: {
          produk_id: produkOriginalId,
          tanggal_penjualan: "2026-12-05",
          kanal_penjualan: "marketplace",
          jumlah_terjual: 20,
          harga_satuan: 15000,
        },
      }),
    ]);

    const statuses = [raceA.status, raceB.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [201, 409]);

    const winner = raceA.status === 201 ? raceA : raceB;
    const raceWinnerId = winner.json.data.penjualan.id;
    cleanupIds.penjualanIds.push(raceWinnerId);

    const stokAfterRace = await api(
      `/penjualan/stok-produk?produk_id=${produkOriginalId}`
    );
    assert.equal(stokAfterRace.json.data.items[0].stok_tersedia, 5); // 25 - 20 = 5

    // Cancel race winner -> stock must return from 5 back to 25!
    const cancelRes = await api(`/penjualan/${raceWinnerId}/cancel`, {
      method: "PATCH",
      body: { alasan_pembatalan: "Pelanggan membatalkan pesanan" },
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.json.data.penjualan.status, "dibatalkan");

    const stokAfterCancel = await api(
      `/penjualan/stok-produk?produk_id=${produkOriginalId}`
    );
    assert.equal(stokAfterCancel.json.data.items[0].stok_tersedia, 25);

    // Double cancel must fail with 409 and NOT over-restore stock
    const cancelAgain = await api(`/penjualan/${raceWinnerId}/cancel`, {
      method: "PATCH",
    });
    assert.equal(cancelAgain.status, 409);

    // Add 1 active Cokelat sale in Dec 2026 (10 * 18000 = 180000) & 1 active Original sale in Nov 2026 (5 * 15000 = 75000)
    const saleCok = await api("/penjualan", {
      method: "POST",
      body: {
        produk_id: produkCokelatId,
        tanggal_penjualan: "2026-12-06",
        kanal_penjualan: "toko",
        jumlah_terjual: 10,
        harga_satuan: 18000,
      },
    });
    assert.equal(saleCok.status, 201);
    saleCokelatId = saleCok.json.data.penjualan.id;
    cleanupIds.penjualanIds.push(saleCokelatId);

    const saleNov = await api("/penjualan", {
      method: "POST",
      body: {
        produk_id: produkOriginalId,
        tanggal_penjualan: "2026-11-15",
        kanal_penjualan: "whatsapp",
        jumlah_terjual: 5,
        harga_satuan: 15000,
      },
    });
    assert.equal(saleNov.status, 201);
    cleanupIds.penjualanIds.push(saleNov.json.data.penjualan.id);
  });

  it("8. Biaya Operasional: validasi negatif/kategori/tanggal, CRUD, filter, dan pembatalan", async () => {
    // Nominal negatif -> 400
    const negBiaya = await api("/biaya-operasional", {
      method: "POST",
      body: {
        kategori: "kemasan",
        keterangan: `${TEST_PREFIX} Biaya negatif`,
        jumlah_biaya: -25000,
      },
    });
    assert.equal(negBiaya.status, 400);

    // Kategori tidak valid & kategori bahan_baku (anti double counting) -> 400
    const invalidCat = await api("/biaya-operasional", {
      method: "POST",
      body: {
        kategori: "kategori_asing",
        keterangan: `${TEST_PREFIX} Kategori salah`,
        jumlah_biaya: 25000,
      },
    });
    assert.equal(invalidCat.status, 400);

    const bahanBakuCat = await api("/biaya-operasional", {
      method: "POST",
      body: {
        kategori: "bahan_baku",
        keterangan: `${TEST_PREFIX} Salah kamar bahan baku`,
        jumlah_biaya: 50000,
      },
    });
    assert.equal(bahanBakuCat.status, 400);

    // Tanggal kalender tidak valid -> 400
    const invalidDate = await api("/biaya-operasional", {
      method: "POST",
      body: {
        kategori: "kemasan",
        keterangan: `${TEST_PREFIX} Tanggal salah`,
        jumlah_biaya: 25000,
        tanggal_biaya: "2026-02-30",
      },
    });
    assert.equal(invalidDate.status, 400);

    // Create 3 valid expenses in Dec 2026
    const b1 = await api("/biaya-operasional", {
      method: "POST",
      body: {
        kategori: "kemasan",
        keterangan: `${TEST_PREFIX} Standing pouch & stiker`,
        jumlah_biaya: 80000,
        tanggal_biaya: "2026-12-04",
        metode_pembayaran: "tunai",
      },
    });
    assert.equal(b1.status, 201);
    biayaKemasanId = b1.json.data.biaya.id;
    cleanupIds.biayaIds.push(biayaKemasanId);

    const b2 = await api("/biaya-operasional", {
      method: "POST",
      body: {
        kategori: "listrik_air",
        keterangan: `${TEST_PREFIX} Token listrik dapur`,
        jumlah_biaya: 50000,
        tanggal_biaya: "2026-12-05",
        metode_pembayaran: "transfer",
      },
    });
    assert.equal(b2.status, 201);
    biayaListrikId = b2.json.data.biaya.id;
    cleanupIds.biayaIds.push(biayaListrikId);

    const b3 = await api("/biaya-operasional", {
      method: "POST",
      body: {
        kategori: "transportasi",
        keterangan: `${TEST_PREFIX} Ongkos kurir batal`,
        jumlah_biaya: 25000,
        tanggal_biaya: "2026-12-06",
      },
    });
    assert.equal(b3.status, 201);
    biayaTransportId = b3.json.data.biaya.id;
    cleanupIds.biayaIds.push(biayaTransportId);

    // Update biayaKemasan: 80.000 -> 90.000
    const updBiaya = await api(`/biaya-operasional/${biayaKemasanId}`, {
      method: "PATCH",
      body: { jumlah_biaya: 90000 },
    });
    assert.equal(updBiaya.status, 200);
    assert.equal(updBiaya.json.data.biaya.jumlah_biaya, 90000);

    // Cancel biayaTransport (25.000) -> excluded from active expenses!
    const cancelBiaya = await api(`/biaya-operasional/${biayaTransportId}/cancel`, {
      method: "PATCH",
      body: { alasan_pembatalan: "Pengiriman digabung gratis" },
    });
    assert.equal(cancelBiaya.status, 200);
    assert.equal(cancelBiaya.json.data.biaya.status, "dibatalkan");

    // Get detail & filtered list
    const getDet = await api(`/biaya-operasional/${biayaKemasanId}`);
    assert.equal(getDet.status, 200);

    const listFiltered = await api(
      `/biaya-operasional?kategori=kemasan&tanggal_dari=2026-12-01&tanggal_sampai=2026-12-31&search=${encodeURIComponent(TEST_PREFIX)}`
    );
    assert.equal(listFiltered.status, 200);
    assert.equal(listFiltered.json.data.items.length, 1);
    assert.equal(listFiltered.json.data.ringkasan.total_biaya_aktif, 90000);
  });

  it("9. Dashboard & Laporan: akurasi perhitungan Desember vs November, bebas double counting, grafik sesuai DB, dan Export CSV", async () => {
    // Desember 2026 expected numbers:
    // - Penjualan aktif = 400.000 (25 Original @ 16.000) + 180.000 (10 Cokelat @ 18.000) = 580.000 (1 transaksi batal Rp300.000 dikecualikan!)
    // - Pembelian bahan baku = 150.000
    // - Biaya operasional aktif = 90.000 (kemasan updated) + 50.000 (listrik_air) = 140.000 (1 biaya batal Rp25.000 dikecualikan!)
    // - Total pengeluaran = 150.000 + 140.000 = 290.000
    // - Laba/rugi operasional = 580.000 - 290.000 = 290.000
    // - HPP bahan terjual = 35 pouch * 1.500 = 52.500 -> Laba kotor = 527.500 -> Estimasi laba op HPP = 387.500
    const sumDec = await api("/dashboard/summary?bulan=2026-12");
    assert.equal(sumDec.status, 200);
    const kDec = sumDec.json.data.keuangan;
    const tDec = sumDec.json.data.transaksi;

    assert.equal(kDec.total_penjualan, 580000);
    assert.equal(kDec.total_pembelian_bahan_baku, 150000);
    assert.equal(kDec.total_biaya_operasional, 140000);
    assert.equal(kDec.total_pengeluaran, 290000);
    assert.equal(kDec.laba_rugi_operasional, 290000);
    assert.equal(kDec.status_laba_rugi, "laba");
    assert.equal(kDec.analisis_berbasis_hpp.total_hpp_bahan_terjual, 52500);
    assert.equal(kDec.analisis_berbasis_hpp.laba_kotor_penjualan, 527500);
    assert.equal(kDec.analisis_berbasis_hpp.estimasi_laba_operasional_hpp, 387500);

    assert.equal(tDec.jumlah_transaksi_penjualan, 2);
    assert.equal(tDec.jumlah_transaksi_penjualan_dibatalkan, 1);
    assert.equal(tDec.jumlah_biaya_operasional_aktif, 2);
    assert.equal(tDec.jumlah_biaya_operasional_dibatalkan, 1);
    assert.equal(tDec.total_transaksi_dibatalkan, 2);

    // Filter rentang tanggal produces identical numbers
    const sumRange = await api(
      "/dashboard/summary?tanggal_dari=2026-12-01&tanggal_sampai=2026-12-31"
    );
    assert.equal(sumRange.status, 200);
    assert.deepEqual(sumRange.json.data.keuangan, kDec);

    // Filter bulan November 2026 (only 1 sale = Rp75.000)
    const sumNov = await api("/dashboard/summary?bulan=2026-11");
    assert.equal(sumNov.status, 200);
    assert.equal(sumNov.json.data.keuangan.total_penjualan, 75000);
    assert.equal(sumNov.json.data.keuangan.total_pengeluaran, 0);
    assert.equal(sumNov.json.data.keuangan.laba_rugi_operasional, 75000);

    // Dashboard Charts verification
    const chartsDec = await api("/dashboard/charts?bulan=2026-12");
    assert.equal(chartsDec.status, 200);
    const compChart = chartsDec.json.data.perbandingan_penjualan_pengeluaran;
    const sumChartSales = compChart.datasets[0].data.reduce((a, b) => a + b, 0);
    const sumChartExp = compChart.datasets[1].data.reduce((a, b) => a + b, 0);
    assert.equal(sumChartSales, 580000);
    assert.equal(sumChartExp, 290000);
    assert.equal(
      chartsDec.json.data.penjualan_berdasarkan_produk.labels.length,
      2
    );
    assert.equal(
      chartsDec.json.data.biaya_berdasarkan_kategori.labels.length,
      2
    );

    // Recent transactions
    const recentRes = await api("/dashboard/recent-transactions?limit=5");
    assert.equal(recentRes.status, 200);
    assert.ok(recentRes.json.data.items.length > 0);

    // Verify all 6 Laporan endpoints (JSON)
    const [lapPenj, lapPemb, lapBiaya, lapPeng, lapLr, lapProd] =
      await Promise.all([
        api("/laporan/penjualan?bulan=2026-12"),
        api("/laporan/pembelian?bulan=2026-12"),
        api("/laporan/biaya-operasional?bulan=2026-12"),
        api("/laporan/pengeluaran?bulan=2026-12"),
        api("/laporan/laba-rugi?bulan=2026-12"),
        api("/laporan/produk-terjual?bulan=2026-12"),
      ]);

    assert.equal(lapPenj.status, 200);
    assert.equal(lapPenj.json.data.ringkasan.total_penjualan, 580000);

    assert.equal(lapPemb.status, 200);
    assert.equal(lapPemb.json.data.ringkasan.total_pembelian_bahan_baku, 150000);

    assert.equal(lapBiaya.status, 200);
    assert.equal(lapBiaya.json.data.ringkasan.total_biaya_operasional, 140000);

    assert.equal(lapPeng.status, 200);
    assert.equal(lapPeng.json.data.ringkasan.total_pengeluaran, 290000);

    assert.equal(lapLr.status, 200);
    assert.equal(lapLr.json.data.ringkasan.laba_rugi_operasional, 290000);

    assert.equal(lapProd.status, 200);
    assert.equal(lapProd.json.data.ringkasan.total_pouch_terjual, 35);
    assert.equal(lapProd.json.data.items.length, 2);

    // CSV Export check via ?format=csv and /export
    const csvPenj = await api("/laporan/penjualan?bulan=2026-12&format=csv");
    assert.equal(csvPenj.status, 200);
    assert.ok(csvPenj.contentType.includes("text/csv"));
    assert.ok(csvPenj.text.includes("Kode Transaksi,Tanggal Penjualan"));
    assert.ok(csvPenj.text.includes("400000"));

    const csvLr = await api("/laporan/laba-rugi/export?bulan=2026-12");
    assert.equal(csvLr.status, 200);
    assert.ok(csvLr.contentType.includes("text/csv"));
    assert.ok(csvLr.disposition.includes("laporan-laba-rugi.csv"));
  });

  it("10. Regresi modul existing tetap berjalan normal (200 OK)", async () => {
    const endpoints = [
      "/health",
      "/health/db",
      "/auth/me",
      "/satuan",
      "/bahan-baku",
      "/produk",
      "/resep",
      "/pembelian",
      "/estimasi-produksi",
      "/batch-produksi",
      "/persediaan",
    ];

    for (const ep of endpoints) {
      const isPublic = ep.startsWith("/health");
      const res = await api(ep, { auth: !isPublic });
      assert.equal(res.status, 200, `Regresi gagal pada ${ep}`);
    }
  });
});
