import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import app from "../src/app.js";
import pool from "../src/config/database.js";
import env from "../src/config/env.js";
import { signAdminToken } from "../src/modules/auth/auth.service.js";
import { aiExtractionProvider } from "../src/modules/pembelian/services/aiProvider.js";
import { registerAiExtractionProvider } from "../src/modules/pembelian/services/purchaseExtraction.interface.js";

const PREFIX = "[TEST-TG-FLOW]";
const TEST_BOT_API_KEY = "test-telegram-bot-api-key-min-32-chars-001";

let server;
let baseUrl;
let admin;
let cookieHeader;
let frontendOrigin;
let prevBotApiKey;
let prevBotAdminId;

let teriguId;
let teriguKgId;
let gulaId;
let gulaKgId;

const createdDraftIds = [];
const createdPurchaseIds = [];
const createdBahanIds = [];

async function cleanupTestData() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `DELETE FROM draft_pembelian
       WHERE id = ANY($1::uuid[])
          OR input_asli LIKE $2;`,
      [createdDraftIds, `${PREFIX}%`]
    );
    if (createdPurchaseIds.length > 0) {
      await client.query(
        `DELETE FROM mutasi_persediaan
         WHERE detail_pembelian_id IN (
           SELECT id FROM detail_pembelian WHERE pembelian_id = ANY($1::uuid[])
         );`,
        [createdPurchaseIds]
      );
      await client.query(
        `DELETE FROM detail_pembelian WHERE pembelian_id = ANY($1::uuid[]);`,
        [createdPurchaseIds]
      );
      await client.query(
        `DELETE FROM pencatatan_pembelian WHERE id = ANY($1::uuid[]);`,
        [createdPurchaseIds]
      );
    }
    if (createdBahanIds.length > 0) {
      await client.query(
        `DELETE FROM satuan_bahan WHERE bahan_baku_id = ANY($1::uuid[]);`,
        [createdBahanIds]
      );
      await client.query(
        `DELETE FROM bahan_baku WHERE id = ANY($1::uuid[]);`,
        [createdBahanIds]
      );
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

async function reqApi(
  path,
  { method = "GET", body, cookie = "", origin = null, headers: extraHeaders = {} } = {}
) {
  const headers = { ...extraHeaders };
  if (origin) headers.Origin = origin;
  if (cookie) headers.Cookie = cookie;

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

describe("Telegram Purchase Flow -> Riwayat Catatan Belanja", () => {
  before(async () => {
    frontendOrigin = new URL(env.FRONTEND_URL).origin;
    prevBotApiKey = process.env.TELEGRAM_BOT_API_KEY;
    prevBotAdminId = process.env.TELEGRAM_BOT_ADMIN_ID;

    const admRes = await pool.query(
      `SELECT id, nama, email FROM pengguna_admin WHERE aktif IS TRUE LIMIT 1;`
    );
    assert.equal(admRes.rowCount, 1);
    admin = admRes.rows[0];
    cookieHeader = `${env.JWT_COOKIE_NAME}=${signAdminToken(admin.id)}`;

    process.env.TELEGRAM_BOT_API_KEY = TEST_BOT_API_KEY;
    process.env.TELEGRAM_BOT_ADMIN_ID = admin.id;

    await cleanupTestData();

    // Seed master bahan baku & satuan tervalidasi di DB test
    const insTerigu = await pool.query(
      `INSERT INTO bahan_baku (nama_bahan, satuan_dasar, harga_referensi, aktif)
       VALUES ($1, 'gram', 12, TRUE) RETURNING id;`,
      [`${PREFIX} Terigu`]
    );
    teriguId = insTerigu.rows[0].id;
    createdBahanIds.push(teriguId);
    const insTeriguKg = await pool.query(
      `INSERT INTO satuan_bahan (bahan_baku_id, nama_satuan, simbol, faktor_konversi, adalah_default, konversi_tervalidasi)
       VALUES ($1, 'kilogram', 'kg', 1000, FALSE, TRUE) RETURNING id;`,
      [teriguId]
    );
    teriguKgId = insTeriguKg.rows[0].id;

    const insGula = await pool.query(
      `INSERT INTO bahan_baku (nama_bahan, satuan_dasar, harga_referensi, aktif)
       VALUES ($1, 'gram', 15, TRUE) RETURNING id;`,
      [`${PREFIX} Gula`]
    );
    gulaId = insGula.rows[0].id;
    createdBahanIds.push(gulaId);
    const insGulaKg = await pool.query(
      `INSERT INTO satuan_bahan (bahan_baku_id, nama_satuan, simbol, faktor_konversi, adalah_default, konversi_tervalidasi)
       VALUES ($1, 'kilogram', 'kg', 1000, FALSE, TRUE) RETURNING id;`,
      [gulaId]
    );
    gulaKgId = insGulaKg.rows[0].id;

    await new Promise((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await cleanupTestData();
    if (prevBotApiKey === undefined) {
      delete process.env.TELEGRAM_BOT_API_KEY;
    } else {
      process.env.TELEGRAM_BOT_API_KEY = prevBotApiKey;
    }
    if (prevBotAdminId === undefined) {
      delete process.env.TELEGRAM_BOT_ADMIN_ID;
    } else {
      process.env.TELEGRAM_BOT_ADMIN_ID = prevBotAdminId;
    }
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await pool.end();
  });

  it("1. Autentikasi: X-Bot-Key valid di master-options, key salah/kosong/tanpa auth ditolak, endpoint admin tetap terkunci", async () => {
    const validMaster = await reqApi("/pembelian/draft/master-options", {
      headers: { "X-Bot-Key": TEST_BOT_API_KEY },
    });
    assert.equal(validMaster.status, 200);

    const wrongKey = await reqApi("/pembelian/draft/master-options", {
      headers: { "X-Bot-Key": "wrong-key-00000000000000000000000" },
    });
    assert.equal(wrongKey.status, 401);

    const emptyKey = await reqApi("/pembelian/draft/master-options", {
      headers: { "X-Bot-Key": "" },
    });
    assert.equal(emptyKey.status, 401);

    const noAuth = await reqApi("/pembelian/draft/master-options");
    assert.equal(noAuth.status, 401);

    for (const path of [
      "/pembelian",
      "/pembelian/draft",
      "/penjualan",
      "/laporan/penjualan",
    ]) {
      const res = await reqApi(path, {
        headers: { "X-Bot-Key": TEST_BOT_API_KEY },
      });
      assert.equal(res.status, 401);
    }
  });

  it("2. Telegram 1 bahan & multi bahan valid -> langsung tersimpan ke pencatatan_pembelian, mutasi_persediaan, dan muncul di Riwayat (GET /pembelian)", async () => {
    // 1 bahan
    const singleRes = await reqApi("/pembelian/draft", {
      method: "POST",
      headers: { "X-Bot-Key": TEST_BOT_API_KEY },
      body: {
        sumber_input: "telegram",
        metode_input: "teks",
        input_asli: `${PREFIX} Beli terigu 5 kg @12.000`,
        telegram_user_id: "123456789",
        items: [
          {
            bahan_baku_id: teriguId,
            nama_bahan: `${PREFIX} Terigu`,
            jumlah: 5,
            satuan_id: teriguKgId,
            satuan: "kg",
            harga_satuan: 12000,
          },
        ],
      },
    });
    assert.equal(singleRes.status, 201);
    assert.equal(singleRes.json.data.draft.status, "confirmed");
    assert.equal(singleRes.json.data.draft.sumber_input, "telegram");
    assert.equal(
      singleRes.json.data.draft.metadata_ekstraksi.telegram_user_id,
      "123456789"
    );
    const singlePurchase = singleRes.json.data.pembelian;
    assert.equal(singlePurchase.status, "terkonfirmasi");
    assert.equal(Number(singlePurchase.total_pembelian), 60000);
    createdDraftIds.push(singleRes.json.data.draft.id);
    createdPurchaseIds.push(singlePurchase.id);

    // Multi bahan
    const multiRes = await reqApi("/pembelian/draft", {
      method: "POST",
      headers: { "X-Bot-Key": TEST_BOT_API_KEY },
      body: {
        sumber_input: "telegram",
        metode_input: "teks",
        input_asli: `${PREFIX} Beli terigu 5 kg @12.000 dan gula 2 kg @15.000`,
        telegram_user_id: "123456789",
        items: [
          {
            bahan_baku_id: teriguId,
            nama_bahan: `${PREFIX} Terigu`,
            jumlah: 5,
            satuan_id: teriguKgId,
            satuan: "kg",
            harga_satuan: 12000,
          },
          {
            bahan_baku_id: gulaId,
            nama_bahan: `${PREFIX} Gula`,
            jumlah: 2,
            satuan_id: gulaKgId,
            satuan: "kg",
            harga_satuan: 15000,
          },
        ],
      },
    });
    assert.equal(multiRes.status, 201);
    const multiPurchase = multiRes.json.data.pembelian;
    assert.equal(multiPurchase.status, "terkonfirmasi");
    assert.equal(Number(multiPurchase.total_pembelian), 90000);
    assert.equal(multiPurchase.items.length, 2);
    assert.equal(multiPurchase.mutasi_persediaan.length, 2);
    createdDraftIds.push(multiRes.json.data.draft.id);
    createdPurchaseIds.push(multiPurchase.id);

    // Muncul di Riwayat Catatan Belanja (GET /api/v1/pembelian)
    const historyRes = await reqApi("/pembelian?limit=30", {
      cookie: cookieHeader,
    });
    assert.equal(historyRes.status, 200);
    assert.ok(historyRes.json.data.items.some((p) => p.id === singlePurchase.id));
    assert.ok(historyRes.json.data.items.some((p) => p.id === multiPurchase.id));
  });

  it("3. Validasi Telegram: bahan tidak cocok, satuan tidak valid, jumlah/harga tidak valid -> ditolak tanpa membuat transaksi/mutasi stok", async () => {
    const beforeCounts = await pool.query(
      `SELECT
         (SELECT COUNT(*)::int FROM pencatatan_pembelian) AS p_cnt,
         (SELECT COUNT(*)::int FROM mutasi_persediaan) AS m_cnt;`
    );

    // Bahan tidak cocok
    const unknownBahan = await reqApi("/pembelian/draft", {
      method: "POST",
      headers: { "X-Bot-Key": TEST_BOT_API_KEY },
      body: {
        sumber_input: "telegram",
        metode_input: "teks",
        input_asli: `${PREFIX} Beli bahan tidak terdaftar 2 kg`,
        items: [
          {
            nama_bahan: "Bahan Tidak Terdaftar XYZ",
            jumlah: 2,
            satuan: "kg",
            harga_satuan: 10000,
          },
        ],
      },
    });
    assert.equal(unknownBahan.status, 422);

    // Satuan tidak valid
    const invalidUnit = await reqApi("/pembelian/draft", {
      method: "POST",
      headers: { "X-Bot-Key": TEST_BOT_API_KEY },
      body: {
        sumber_input: "telegram",
        metode_input: "teks",
        input_asli: `${PREFIX} Beli terigu 2 karung_asing`,
        items: [
          {
            bahan_baku_id: teriguId,
            nama_bahan: `${PREFIX} Terigu`,
            jumlah: 2,
            satuan: "karung_asing",
            harga_satuan: 10000,
          },
        ],
      },
    });
    assert.equal(invalidUnit.status, 422);

    // Jumlah 0 & harga negatif -> 400
    const badQty = await reqApi("/pembelian/draft", {
      method: "POST",
      headers: { "X-Bot-Key": TEST_BOT_API_KEY },
      body: {
        sumber_input: "telegram",
        metode_input: "teks",
        input_asli: `${PREFIX} Beli terigu 0 kg`,
        items: [
          {
            bahan_baku_id: teriguId,
            nama_bahan: `${PREFIX} Terigu`,
            jumlah: 0,
            satuan: "kg",
            harga_satuan: 10000,
          },
        ],
      },
    });
    assert.equal(badQty.status, 400);

    const badPrice = await reqApi("/pembelian/draft", {
      method: "POST",
      headers: { "X-Bot-Key": TEST_BOT_API_KEY },
      body: {
        sumber_input: "telegram",
        metode_input: "teks",
        input_asli: `${PREFIX} Beli terigu 2 kg -500`,
        items: [
          {
            bahan_baku_id: teriguId,
            nama_bahan: `${PREFIX} Terigu`,
            jumlah: 2,
            satuan: "kg",
            harga_satuan: -500,
          },
        ],
      },
    });
    assert.equal(badPrice.status, 400);

    const afterCounts = await pool.query(
      `SELECT
         (SELECT COUNT(*)::int FROM pencatatan_pembelian) AS p_cnt,
         (SELECT COUNT(*)::int FROM mutasi_persediaan) AS m_cnt;`
    );
    assert.equal(afterCounts.rows[0].p_cnt, beforeCounts.rows[0].p_cnt);
    assert.equal(afterCounts.rows[0].m_cnt, beforeCounts.rows[0].m_cnt);
  });

  it("4. Idempotency: pesan Telegram yang sama dikirim ulang tidak membuat transaksi maupun mutasi stok ganda", async () => {
    const idempotencyKey = `tg-flow-retry-${Date.now()}`;
    const payload = {
      sumber_input: "telegram",
      metode_input: "teks",
      input_asli: `${PREFIX} Retry terigu 3 kg @12.000`,
      telegram_user_id: "123456789",
      items: [
        {
          bahan_baku_id: teriguId,
          nama_bahan: `${PREFIX} Terigu`,
          jumlah: 3,
          satuan_id: teriguKgId,
          satuan: "kg",
          harga_satuan: 12000,
        },
      ],
    };

    const first = await reqApi("/pembelian/draft", {
      method: "POST",
      headers: {
        "X-Bot-Key": TEST_BOT_API_KEY,
        "Idempotency-Key": idempotencyKey,
      },
      body: payload,
    });
    assert.equal(first.status, 201);
    assert.equal(first.json.data.idempotent_replayed, false);
    const firstPurchaseId = first.json.data.pembelian.id;
    createdDraftIds.push(first.json.data.draft.id);
    createdPurchaseIds.push(firstPurchaseId);

    const second = await reqApi("/pembelian/draft", {
      method: "POST",
      headers: {
        "X-Bot-Key": TEST_BOT_API_KEY,
        "Idempotency-Key": idempotencyKey,
      },
      body: payload,
    });
    assert.equal(second.status, 200);
    assert.equal(second.json.data.idempotent_replayed, true);
    assert.equal(second.json.data.pembelian.id, firstPurchaseId);

    const mutasiCnt = await pool.query(
      `SELECT COUNT(*)::int AS cnt
       FROM mutasi_persediaan mp
       JOIN detail_pembelian dp ON dp.id = mp.detail_pembelian_id
       WHERE dp.pembelian_id = $1;`,
      [firstPurchaseId]
    );
    assert.equal(mutasiCnt.rows[0].cnt, 1);
  });

  it("5. AI Engine timeout (503) dan skip AI ketika payload items sudah tersedia", async () => {
    let aiCalls = 0;
    registerAiExtractionProvider({
      async extractPurchaseItems() {
        aiCalls += 1;
        const err = new Error("Permintaan ke layanan AI melebihi batas waktu.");
        err.statusCode = 503;
        err.publicMessage = err.message;
        throw err;
      },
    });

    try {
      // Dengan items -> AI tidak dipanggil
      const withItems = await reqApi("/pembelian/draft", {
        method: "POST",
        headers: { "X-Bot-Key": TEST_BOT_API_KEY },
        body: {
          sumber_input: "telegram",
          metode_input: "teks",
          input_asli: `${PREFIX} Skip AI terigu 1 kg`,
          items: [
            {
              bahan_baku_id: teriguId,
              nama_bahan: `${PREFIX} Terigu`,
              jumlah: 1,
              satuan_id: teriguKgId,
              satuan: "kg",
              harga_satuan: 12000,
            },
          ],
        },
      });
      assert.equal(withItems.status, 201);
      assert.equal(aiCalls, 0);
      createdDraftIds.push(withItems.json.data.draft.id);
      createdPurchaseIds.push(withItems.json.data.pembelian.id);

      // Tanpa items -> memanggil AI dan menghasilkan 503 saat timeout
      const timeoutRes = await reqApi("/pembelian/draft", {
        method: "POST",
        headers: { "X-Bot-Key": TEST_BOT_API_KEY },
        body: {
          sumber_input: "telegram",
          metode_input: "teks",
          input_asli: `${PREFIX} Uji AI timeout`,
        },
      });
      assert.equal(timeoutRes.status, 503);
      assert.equal(aiCalls, 1);
    } finally {
      registerAiExtractionProvider(aiExtractionProvider);
    }
  });
});
