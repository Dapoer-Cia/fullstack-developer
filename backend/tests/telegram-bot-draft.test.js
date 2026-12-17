import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import app from "../src/app.js";
import pool from "../src/config/database.js";
import env from "../src/config/env.js";
import { signAdminToken } from "../src/modules/auth/auth.service.js";
import { aiExtractionProvider } from "../src/modules/pembelian/services/aiProvider.js";
import { registerAiExtractionProvider } from "../src/modules/pembelian/services/purchaseExtraction.interface.js";

const PREFIX = "[TEST-TG-BOT]";
const TEST_BOT_API_KEY = "test-telegram-bot-api-key-min-32-chars-001";

let server;
let baseUrl;
let admin;
let cookieHeader;
let frontendOrigin;
let prevBotApiKey;
let prevBotAdminId;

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

function buildValidTelegramPayload(suffix = "1") {
  return {
    sumber_input: "telegram",
    metode_input: "teks",
    input_asli: `${PREFIX} Beli terigu 6 kg @12.000 (${suffix})`,
    items: [
      {
        nama_bahan: "Terigu",
        jumlah: 6,
        satuan: "kg",
        harga_satuan: 12000,
      },
    ],
    telegram_user_id: "123456789",
  };
}

describe("Telegram Bot Draft Integration (POST /api/v1/pembelian/draft)", () => {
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

  it("1, 7, 8, 10. X-Bot-Key valid membuat draft (201), simpan telegram_user_id di metadata, sumber_input telegram, dan tidak membuat transaksi final/mutasi stok", async () => {
    const beforeCountRes = await pool.query(
      `SELECT
         (SELECT COUNT(*)::int FROM pencatatan_pembelian) AS pembelian_count,
         (SELECT COUNT(*)::int FROM mutasi_persediaan) AS mutasi_count;`
    );

    const res = await reqApi("/pembelian/draft", {
      method: "POST",
      headers: { "X-Bot-Key": TEST_BOT_API_KEY },
      body: buildValidTelegramPayload("valid"),
    });

    assert.equal(res.status, 201);
    assert.equal(res.json.success, true);

    const draft = res.json.data.draft;
    createdDraftIds.push(draft.id);

    assert.equal(draft.status, "draft");
    assert.equal(draft.sumber_input, "telegram");
    assert.equal(draft.pengguna_admin_id, admin.id);
    assert.equal(draft.metadata_ekstraksi.telegram_user_id, "123456789");

    const afterCountRes = await pool.query(
      `SELECT
         (SELECT COUNT(*)::int FROM pencatatan_pembelian) AS pembelian_count,
         (SELECT COUNT(*)::int FROM mutasi_persediaan) AS mutasi_count;`
    );
    assert.equal(
      afterCountRes.rows[0].pembelian_count,
      beforeCountRes.rows[0].pembelian_count
    );
    assert.equal(
      afterCountRes.rows[0].mutasi_count,
      beforeCountRes.rows[0].mutasi_count
    );
  });

  it("2, 3, 4. X-Bot-Key salah, X-Bot-Key kosong, dan request tanpa autentikasi ditolak dengan 401", async () => {
    const wrongKey = await reqApi("/pembelian/draft", {
      method: "POST",
      headers: { "X-Bot-Key": "wrong-bot-key-0000000000000000000" },
      body: buildValidTelegramPayload("wrong"),
    });
    assert.equal(wrongKey.status, 401);

    const emptyKey = await reqApi("/pembelian/draft", {
      method: "POST",
      headers: { "X-Bot-Key": "" },
      body: buildValidTelegramPayload("empty"),
    });
    assert.equal(emptyKey.status, 401);

    const noAuth = await reqApi("/pembelian/draft", {
      method: "POST",
      origin: frontendOrigin,
      body: buildValidTelegramPayload("noauth"),
    });
    assert.equal(noAuth.status, 401);
  });

  it("5. Admin tetap bisa membuat draft seperti sebelumnya (JWT cookie)", async () => {
    const res = await reqApi("/pembelian/draft", {
      method: "POST",
      cookie: cookieHeader,
      origin: frontendOrigin,
      body: {
        sumber_input: "web",
        metode_input: "teks",
        input_asli: `${PREFIX} Admin web draft`,
        items: [
          {
            nama_bahan: "Terigu",
            jumlah: 2,
            satuan: "kg",
            harga_satuan: 12000,
          },
        ],
      },
    });
    assert.equal(res.status, 201);
    const draft = res.json.data.draft;
    createdDraftIds.push(draft.id);
    assert.equal(draft.sumber_input, "web");
    assert.equal(draft.status, "draft");
  });

  it("6. Telegram X-Bot-Key tidak dapat mengakses endpoint admin lain", async () => {
    const listPembelian = await reqApi("/pembelian", {
      headers: { "X-Bot-Key": TEST_BOT_API_KEY },
    });
    assert.equal(listPembelian.status, 401);

    const detailPembelian = await reqApi(
      "/pembelian/11111111-1111-4111-8111-111111111111",
      {
        headers: { "X-Bot-Key": TEST_BOT_API_KEY },
      }
    );
    assert.equal(detailPembelian.status, 401);

    const patchDraft = await reqApi(
      "/pembelian/draft/11111111-1111-4111-8111-111111111111",
      {
        method: "PATCH",
        headers: { "X-Bot-Key": TEST_BOT_API_KEY },
        body: { catatan: "test" },
      }
    );
    assert.equal(patchDraft.status, 401);

    const listPenjualan = await reqApi("/penjualan", {
      headers: { "X-Bot-Key": TEST_BOT_API_KEY },
    });
    assert.equal(listPenjualan.status, 401);

    const listLaporan = await reqApi("/laporan/penjualan", {
      headers: { "X-Bot-Key": TEST_BOT_API_KEY },
    });
    assert.equal(listLaporan.status, 401);

    const confirmDraft = await reqApi(
      `/pembelian/draft/11111111-1111-4111-8111-111111111111/confirm`,
      {
        method: "POST",
        headers: { "X-Bot-Key": TEST_BOT_API_KEY },
      }
    );
    assert.equal(confirmDraft.status, 401);
  });

  it("10. GET /pembelian/draft/master-options menerima X-Bot-Key valid dan menolak key salah/kosong/tanpa auth", async () => {
    const validRes = await reqApi("/pembelian/draft/master-options", {
      headers: { "X-Bot-Key": TEST_BOT_API_KEY },
    });
    assert.equal(validRes.status, 200);
    assert.equal(validRes.json.success, true);
    assert.ok(validRes.json.data && typeof validRes.json.data === "object");

    const wrongRes = await reqApi("/pembelian/draft/master-options", {
      headers: { "X-Bot-Key": "wrong-bot-key-0000000000000000000" },
    });
    assert.equal(wrongRes.status, 401);

    const emptyRes = await reqApi("/pembelian/draft/master-options", {
      headers: { "X-Bot-Key": "" },
    });
    assert.equal(emptyRes.status, 401);

    const noAuthRes = await reqApi("/pembelian/draft/master-options");
    assert.equal(noAuthRes.status, 401);
  });

  it("9. Idempotency-Key mencegah duplikasi draft pada retry Telegram", async () => {
    const idempotencyKey = `tg-retry-${Date.now()}`;
    const payload = buildValidTelegramPayload("idemp");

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
    const firstId = first.json.data.draft.id;
    createdDraftIds.push(firstId);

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
    assert.equal(second.json.data.draft.id, firstId);

    const countRes = await pool.query(
      `SELECT COUNT(*)::int AS cnt
       FROM draft_pembelian
       WHERE pengguna_admin_id = $1 AND idempotency_key = $2;`,
      [admin.id, idempotencyKey]
    );
    assert.equal(countRes.rows[0].cnt, 1);
  });

  it("11. GET /pembelian/draft: admin mengambil daftar draft, scope admin, X-Bot-Key ditolak, filter status, dan hasil kosong", async () => {
    // 1. X-Bot-Key dan unauthenticated ditolak (401)
    const noAuth = await reqApi("/pembelian/draft");
    assert.equal(noAuth.status, 401);

    const botKeyRes = await reqApi("/pembelian/draft", {
      headers: { "X-Bot-Key": TEST_BOT_API_KEY },
    });
    assert.equal(botKeyRes.status, 401);

    // 2. Database/filter kosong menghasilkan array kosong
    const emptyRes = await reqApi("/pembelian/draft?status=expired", {
      cookie: cookieHeader,
    });
    assert.equal(emptyRes.status, 200);
    assert.equal(emptyRes.json.success, true);
    assert.ok(Array.isArray(emptyRes.json.data.items));
    assert.equal(emptyRes.json.data.items.length, 0);
    assert.equal(emptyRes.json.data.pagination.total_items, 0);

    // 3. Buat draft Telegram & draft Web lalu batalkan satu untuk uji filter status
    const tgRes = await reqApi("/pembelian/draft", {
      method: "POST",
      headers: { "X-Bot-Key": TEST_BOT_API_KEY },
      body: buildValidTelegramPayload("list-tg"),
    });
    assert.equal(tgRes.status, 201);
    const tgDraftId = tgRes.json.data.draft.id;
    createdDraftIds.push(tgDraftId);

    const cancelTargetRes = await reqApi("/pembelian/draft", {
      method: "POST",
      headers: { "X-Bot-Key": TEST_BOT_API_KEY },
      body: buildValidTelegramPayload("list-cancel"),
    });
    assert.equal(cancelTargetRes.status, 201);
    const cancelDraftId = cancelTargetRes.json.data.draft.id;
    createdDraftIds.push(cancelDraftId);

    const delRes = await reqApi(`/pembelian/draft/${cancelDraftId}`, {
      method: "DELETE",
      cookie: cookieHeader,
      origin: frontendOrigin,
    });
    assert.equal(delRes.status, 200);

    // 4. Default (tanpa query status) hanya menampilkan status 'draft' milik admin
    const defaultList = await reqApi("/pembelian/draft", {
      cookie: cookieHeader,
    });
    assert.equal(defaultList.status, 200);
    assert.ok(defaultList.json.data.items.some((d) => d.id === tgDraftId));
    assert.ok(!defaultList.json.data.items.some((d) => d.id === cancelDraftId));
    for (const item of defaultList.json.data.items) {
      assert.equal(item.status, "draft");
      assert.equal(item.pengguna_admin_id, admin.id);
    }

    // 5. Filter status=cancelled menampilkan draft yang dibatalkan
    const cancelledList = await reqApi("/pembelian/draft?status=cancelled", {
      cookie: cookieHeader,
    });
    assert.equal(cancelledList.status, 200);
    assert.ok(cancelledList.json.data.items.some((d) => d.id === cancelDraftId));
    for (const item of cancelledList.json.data.items) {
      assert.equal(item.status, "cancelled");
      assert.equal(item.pengguna_admin_id, admin.id);
    }
  });

  it("12. Review: tolak konfirmasi jika needs_review (422), edit, resolve item, konfirmasi -> masuk pencatatan_pembelian & mutasi_persediaan", async () => {
    let masterRes = await reqApi("/pembelian/draft/master-options", {
      cookie: cookieHeader,
    });
    assert.equal(masterRes.status, 200);
    let masterList = masterRes.json.data.items;
    if (masterList.length === 0) {
      const insBahan = await pool.query(
        `INSERT INTO bahan_baku (nama_bahan, satuan_dasar, harga_referensi, aktif)
         VALUES ($1, 'gram', 12, TRUE) RETURNING id;`,
        [`${PREFIX} Terigu Review`]
      );
      const bahanId = insBahan.rows[0].id;
      createdBahanIds.push(bahanId);
      await pool.query(
        `INSERT INTO satuan_bahan (bahan_baku_id, nama_satuan, simbol, faktor_konversi, adalah_default, konversi_tervalidasi)
         VALUES ($1, 'gram', 'gram', 1, TRUE, TRUE);`,
        [bahanId]
      );
      masterRes = await reqApi("/pembelian/draft/master-options", {
        cookie: cookieHeader,
      });
      masterList = masterRes.json.data.items;
    }
    const bahan = masterList[0];
    const satuan = bahan.satuan[0];

    // Buat draft dengan bahan & satuan belum dikenal -> needs_review
    const draftRes = await reqApi("/pembelian/draft", {
      method: "POST",
      headers: { "X-Bot-Key": TEST_BOT_API_KEY },
      body: {
        sumber_input: "telegram",
        metode_input: "teks",
        input_asli: `${PREFIX} Beli Bahan Misterius XYZ 5 karung_asing`,
        items: [
          {
            nama_bahan: "Bahan Misterius XYZ",
            jumlah: 5,
            satuan: "karung_asing",
            harga_satuan: 8000,
          },
        ],
      },
    });
    assert.equal(draftRes.status, 201);
    const draft = draftRes.json.data.draft;
    createdDraftIds.push(draft.id);
    assert.equal(draft.items[0].match_status, "needs_review");

    // Tolak konfirmasi saat masih needs_review
    const earlyConfirm = await reqApi(`/pembelian/draft/${draft.id}/confirm`, {
      method: "POST",
      cookie: cookieHeader,
      origin: frontendOrigin,
    });
    assert.equal(earlyConfirm.status, 422);

    // Edit harga/jumlah pada draft
    const patchRes = await reqApi(`/pembelian/draft/${draft.id}`, {
      method: "PATCH",
      cookie: cookieHeader,
      origin: frontendOrigin,
      body: {
        nama_pemasok: "Pemasok Review",
        items: [
          {
            item_id: draft.items[0].item_id,
            nama_bahan: "Bahan Misterius XYZ",
            jumlah: 6,
            satuan: "karung_asing",
            harga_satuan: 9000,
          },
        ],
      },
    });
    assert.equal(patchRes.status, 200);
    assert.equal(Number(patchRes.json.data.draft.total_estimasi), 54000);

    // Resolve item -> tautkan ke master bahan
    const resolveRes = await reqApi(
      `/pembelian/draft/${draft.id}/resolve-item`,
      {
        method: "POST",
        cookie: cookieHeader,
        origin: frontendOrigin,
        body: {
          item_id: patchRes.json.data.draft.items[0].item_id,
          action: "link_master",
          bahan_baku_id: bahan.id,
          satuan_id: satuan.id,
          save_as_alias: false,
        },
      }
    );
    assert.equal(resolveRes.status, 200);
    assert.equal(resolveRes.json.data.draft.items[0].match_status, "matched");

    // Konfirmasi draft valid
    const confirmRes = await reqApi(`/pembelian/draft/${draft.id}/confirm`, {
      method: "POST",
      cookie: cookieHeader,
      origin: frontendOrigin,
    });
    assert.equal(confirmRes.status, 201);
    const purchaseId = confirmRes.json.data.pembelian.id;
    createdPurchaseIds.push(purchaseId);

    // Pastikan mutasi_persediaan dan pencatatan_pembelian tercatat
    const mutasiRes = await pool.query(
      `SELECT COUNT(*)::int AS cnt
       FROM mutasi_persediaan mp
       JOIN detail_pembelian dp ON dp.id = mp.detail_pembelian_id
       WHERE dp.pembelian_id = $1;`,
      [purchaseId]
    );
    assert.equal(mutasiRes.rows[0].cnt, 1);

    // Pastikan tidak lagi muncul di daftar draft aktif (status=draft)
    const activeDrafts = await reqApi("/pembelian/draft?status=draft", {
      cookie: cookieHeader,
    });
    assert.ok(!activeDrafts.json.data.items.some((d) => d.id === draft.id));
  });

  it("13. AI Extraction: items sudah tersedia tidak panggil AI, ekstraksi sukses, timeout (503), dan error (502)", async () => {
    let aiCallCount = 0;
    let mode = "ok";

    registerAiExtractionProvider({
      async extractPurchaseItems() {
        aiCallCount += 1;
        if (mode === "timeout") {
          const err = new Error("Permintaan ke layanan AI melebihi batas waktu.");
          err.statusCode = 503;
          err.publicMessage = err.message;
          throw err;
        }
        if (mode === "error") {
          const err = new Error("Layanan AI sedang bermasalah.");
          err.statusCode = 502;
          err.publicMessage = err.message;
          throw err;
        }
        return {
          items: [
            {
              nama_bahan: "Terigu AI",
              jumlah: 2,
              satuan: "kg",
              harga_satuan: 12000,
            },
          ],
        };
      },
    });

    try {
      // 1. Payload sudah berisi items -> AI tidak dipanggil
      const skipRes = await reqApi("/pembelian/draft", {
        method: "POST",
        headers: { "X-Bot-Key": TEST_BOT_API_KEY },
        body: buildValidTelegramPayload("skip-ai"),
      });
      assert.equal(skipRes.status, 201);
      createdDraftIds.push(skipRes.json.data.draft.id);
      assert.equal(aiCallCount, 0);

      // 2. Payload tanpa items -> AI dipanggil 1x dan berhasil
      mode = "ok";
      const aiOkRes = await reqApi("/pembelian/draft", {
        method: "POST",
        headers: { "X-Bot-Key": TEST_BOT_API_KEY },
        body: {
          sumber_input: "telegram",
          metode_input: "teks",
          input_asli: `${PREFIX} Beli terigu AI 2 kg @12.000`,
        },
      });
      assert.equal(aiOkRes.status, 201);
      createdDraftIds.push(aiOkRes.json.data.draft.id);
      assert.equal(aiCallCount, 1);

      // 3. AI timeout -> 503
      mode = "timeout";
      const timeoutRes = await reqApi("/pembelian/draft", {
        method: "POST",
        headers: { "X-Bot-Key": TEST_BOT_API_KEY },
        body: {
          sumber_input: "telegram",
          metode_input: "teks",
          input_asli: `${PREFIX} Uji timeout`,
        },
      });
      assert.equal(timeoutRes.status, 503);

      // 4. AI error -> 502
      mode = "error";
      const errRes = await reqApi("/pembelian/draft", {
        method: "POST",
        headers: { "X-Bot-Key": TEST_BOT_API_KEY },
        body: {
          sumber_input: "telegram",
          metode_input: "teks",
          input_asli: `${PREFIX} Uji error`,
        },
      });
      assert.equal(errRes.status, 502);
    } finally {
      registerAiExtractionProvider(aiExtractionProvider);
    }
  });
});
