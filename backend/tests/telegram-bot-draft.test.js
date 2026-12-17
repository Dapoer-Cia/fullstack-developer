import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import app from "../src/app.js";
import pool from "../src/config/database.js";
import env from "../src/config/env.js";
import { signAdminToken } from "../src/modules/auth/auth.service.js";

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

async function cleanupTestData() {
  if (createdDraftIds.length > 0) {
    await pool.query(
      `DELETE FROM draft_pembelian WHERE id = ANY($1::uuid[]);`,
      [createdDraftIds]
    );
  }
  await pool.query(`DELETE FROM draft_pembelian WHERE input_asli LIKE $1;`, [
    `${PREFIX}%`,
  ]);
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
});
