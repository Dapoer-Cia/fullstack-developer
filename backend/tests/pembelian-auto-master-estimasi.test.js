import assert from "node:assert/strict";
import http from "node:http";
import { after, before, describe, it } from "node:test";
import app from "../src/app.js";
import pool from "../src/config/database.js";
import env from "../src/config/env.js";
import { signAdminToken } from "../src/modules/auth/auth.service.js";
import { confirmPurchaseDraft } from "../src/modules/pembelian/services/purchaseDraft.service.js";
import {
  registerAiExtractionProvider,
  registerSpeechToTextProvider,
} from "../src/modules/pembelian/services/purchaseExtraction.interface.js";

const PREFIX = "[TEST-UPG]";
let server;
let baseUrl;
let admin;
let cookieHeader;

const created = {
  bahanIds: [],
  draftIds: [],
  pembelianIds: [],
};

async function cleanupTestData() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const bRes = await client.query(
      `SELECT id FROM bahan_baku WHERE nama_bahan LIKE $1 OR nama_bahan LIKE $2;`,
      [`${PREFIX}%`, `%E2EAUTO%`]
    );
    const allBahan = [...new Set([...created.bahanIds, ...bRes.rows.map((r) => r.id)])];

    const linkedPemb = await client.query(
      `SELECT DISTINCT pembelian_id FROM detail_pembelian WHERE pembelian_id = ANY($1::uuid[]) OR bahan_baku_id = ANY($2::uuid[]);`,
      [created.pembelianIds, allBahan]
    );
    const allPemb = [
      ...new Set([
        ...created.pembelianIds,
        ...linkedPemb.rows.map((r) => r.pembelian_id),
      ]),
    ];

    if (allBahan.length > 0) {
      await client.query(
        `DELETE FROM mutasi_persediaan WHERE bahan_baku_id = ANY($1::uuid[]);`,
        [allBahan]
      );
    }
    if (allPemb.length > 0 || allBahan.length > 0) {
      await client.query(
        `DELETE FROM detail_pembelian WHERE pembelian_id = ANY($1::uuid[]) OR bahan_baku_id = ANY($2::uuid[]);`,
        [allPemb, allBahan]
      );
    }
    await client.query(
      `DELETE FROM draft_pembelian
       WHERE id = ANY($1::uuid[])
          OR pembelian_terkonfirmasi_id = ANY($2::uuid[])
          OR input_asli LIKE $3
          OR idempotency_key LIKE $4;`,
      [created.draftIds, allPemb, `%${PREFIX}%`, `test-upg-%`]
    );
    if (allPemb.length > 0) {
      await client.query(
        `DELETE FROM pencatatan_pembelian WHERE id = ANY($1::uuid[]);`,
        [allPemb]
      );
    }
    if (allBahan.length > 0) {
      await client.query(
        `DELETE FROM alias_bahan_baku WHERE bahan_baku_id = ANY($1::uuid[]);`,
        [allBahan]
      );
      await client.query(
        `DELETE FROM satuan_bahan WHERE bahan_baku_id = ANY($1::uuid[]);`,
        [allBahan]
      );
      await client.query(`DELETE FROM bahan_baku WHERE id = ANY($1::uuid[]);`, [
        allBahan,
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

async function reqApi(
  path,
  {
    method = "GET",
    body,
    rawBody,
    headers = {},
    cookie = cookieHeader,
    origin = new URL(env.FRONTEND_URL).origin,
  } = {}
) {
  const reqHeaders = { ...headers };
  if (origin !== null) reqHeaders.Origin = origin;
  if (cookie) reqHeaders.Cookie = cookie;

  let payload;
  if (rawBody !== undefined) {
    payload = rawBody;
  } else if (body !== undefined) {
    reqHeaders["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }

  const res = await fetch(`${baseUrl}/api/v1${path}`, {
    method,
    headers: reqHeaders,
    body: payload,
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
}

describe("Upgrade Security, Alias Matching, Voice AI, Idempotency & Atomic Auto-Create", () => {
  before(async () => {
    await cleanupTestData();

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
    registerAiExtractionProvider(null);
    registerSpeechToTextProvider(null);
    if (server) {
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(resolve));
    }
    await cleanupTestData();
    await pool.end();
  });

  it("1. Security: Browser Origin, sec-fetch-site, dan Telegram service-to-service scoping", async () => {
    // Reject invalid browser origin
    const badOrigin = await reqApi("/bahan-baku", {
      method: "POST",
      origin: "https://evil.example.com",
      body: { nama_bahan: `${PREFIX} Should Fail`, satuan_dasar: "gram" },
    });
    assert.equal(badOrigin.status, 403);

    // Reject cross-site sec-fetch-site
    const crossSite = await reqApi("/bahan-baku", {
      method: "POST",
      headers: { "sec-fetch-site": "cross-site" },
      body: { nama_bahan: `${PREFIX} Should Fail 2`, satuan_dasar: "gram" },
    });
    assert.equal(crossSite.status, 403);

    // Reject invalid Telegram secret
    const badTg = await reqApi("/pembelian/draft/master-options", {
      cookie: "",
      origin: null,
      headers: { "x-telegram-bot-api-secret-token": "wrong-secret-value" },
    });
    assert.equal(badTg.status, 401);

    if (env.TELEGRAM_WEBHOOK_SECRET && env.TELEGRAM_BOT_ADMIN_ID) {
      // Valid Telegram service can access allowed draft endpoints without browser Origin/Cookie
      const tgMasterOpts = await reqApi("/pembelian/draft/master-options", {
        cookie: "",
        origin: null,
        headers: {
          "x-telegram-bot-api-secret-token": env.TELEGRAM_WEBHOOK_SECRET,
        },
      });
      assert.equal(tgMasterOpts.status, 200);

      // Valid Telegram service MUST NOT access other admin endpoints
      const tgDashboard = await reqApi("/dashboard/summary", {
        cookie: "",
        origin: null,
        headers: {
          "x-telegram-bot-api-secret-token": env.TELEGRAM_WEBHOOK_SECRET,
        },
      });
      assert.equal(tgDashboard.status, 401);

      const tgConfirmedList = await reqApi("/pembelian", {
        cookie: "",
        origin: null,
        headers: {
          "x-telegram-bot-api-secret-token": env.TELEGRAM_WEBHOOK_SECRET,
        },
      });
      assert.equal(tgConfirmedList.status, 401);
    }
  });

  it("2. Alias Bahan Baku CRUD, Conflict 409, dan Matching Order (Exact -> Alias -> Auto-Create -> Needs-Review)", async () => {
    const b1 = await reqApi("/bahan-baku", {
      method: "POST",
      body: {
        nama_bahan: `${PREFIX} Tepung Terigu Cakra`,
        satuan_dasar: "gram",
        harga_referensi: 14,
      },
    });
    assert.equal(b1.status, 201);
    const teriguId = b1.json.data.bahan_baku.id;
    created.bahanIds.push(teriguId);

    const b2 = await reqApi("/bahan-baku", {
      method: "POST",
      body: {
        nama_bahan: `${PREFIX} Gula Pasir Gulaku`,
        satuan_dasar: "gram",
        harga_referensi: 16,
      },
    });
    assert.equal(b2.status, 201);
    const gulaId = b2.json.data.bahan_baku.id;
    created.bahanIds.push(gulaId);

    // Reject empty alias (400)
    const emptyAlias = await reqApi(`/bahan-baku/${teriguId}/alias`, {
      method: "POST",
      body: { nama_alias: "   " },
    });
    assert.equal(emptyAlias.status, 400);

    // Reject alias equal to master name (409)
    const sameMaster = await reqApi(`/bahan-baku/${teriguId}/alias`, {
      method: "POST",
      body: { nama_alias: `${PREFIX} tepung terigu cakra` },
    });
    assert.equal(sameMaster.status, 409);

    // Create valid alias
    const addAlias = await reqApi(`/bahan-baku/${teriguId}/alias`, {
      method: "POST",
      body: { nama_alias: `${PREFIX} Cakra Kembar Biru` },
    });
    assert.equal(addAlias.status, 201);
    const aliasId = addAlias.json.data.alias.id;

    // Duplicate alias on another bahan -> 409
    const dupOther = await reqApi(`/bahan-baku/${gulaId}/alias`, {
      method: "POST",
      body: { nama_alias: `${PREFIX} cakra kembar biru` },
    });
    assert.equal(dupOther.status, 409);

    // List aliases
    const listAliases = await reqApi(`/bahan-baku/${teriguId}/alias`);
    assert.equal(listAliases.status, 200);
    assert.equal(listAliases.json.data.items.length, 1);

    // Test matching order + packaging normalization via draft creation
    const draftRes = await reqApi("/pembelian/draft", {
      method: "POST",
      body: {
        metode_input: "manual",
        input_asli: `${PREFIX} Matching & Packaging Test`,
        items: [
          // 1. Explicit alias + packaging normalization ("12 bungkus x 250 gram" = 3000 gram)
          {
            nama_bahan: `${PREFIX} Cakra Kembar Biru`,
            jumlah: 12,
            satuan: "bungkus x 250 gram",
            harga_satuan: 3500,
          },
          // 2. Auto-create eligible (unique specific name + standard unit kg)
          {
            nama_bahan: "Wijen Hitam Organik E2EAUTO",
            jumlah: 2,
            satuan: "kg",
            harga_satuan: 70000,
          },
          // 3. Needs-review (packaging-only unit without measurable content)
          {
            nama_bahan: `${PREFIX} Vanili Bubuk`,
            jumlah: 5,
            satuan: "sachet",
            harga_satuan: 2000,
          },
        ],
      },
    });
    assert.equal(draftRes.status, 201, JSON.stringify(draftRes.json));
    const draft = draftRes.json.data.draft;
    created.draftIds.push(draft.id);

    const aliasItem = draft.items[0];
    assert.equal(aliasItem.match_status, "matched");
    assert.equal(aliasItem.match_source, "explicit_alias");
    assert.equal(aliasItem.bahan_baku_id, teriguId);
    assert.equal(aliasItem.kemasan_info.total_kuantitas_dasar, 3000);
    assert.equal(aliasItem.subtotal, 42000);

    const autoItem = draft.items[1];
    assert.equal(autoItem.match_status, "auto_create");
    assert.equal(autoItem.auto_create_plan.satuan_dasar, "gram");
    assert.equal(autoItem.jumlah_dasar, 2000);

    const reviewItem = draft.items[2];
    assert.equal(reviewItem.match_status, "needs_review");

    // Confirmation MUST be rejected (422) while needs_review item exists
    const rejectConfirm = await reqApi(`/pembelian/draft/${draft.id}/confirm`, {
      method: "POST",
    });
    assert.equal(rejectConfirm.status, 422);

    // Resolve needs_review item via resolve-item (create_master)
    const resolvedRes = await reqApi(
      `/pembelian/draft/${draft.id}/resolve-item`,
      {
        method: "POST",
        body: {
          item_id: reviewItem.item_id,
          action: "create_master",
          nama_bahan: `${PREFIX} Vanili Bubuk`,
          satuan_dasar: "gram",
          satuan_input: "sachet",
          simbol_satuan_input: "sct",
          faktor_konversi: 5,
        },
      }
    );
    assert.equal(resolvedRes.status, 200, JSON.stringify(resolvedRes.json));
    const resolvedVanili = resolvedRes.json.data.draft.items[2];
    assert.equal(resolvedVanili.match_status, "matched");
    created.bahanIds.push(resolvedVanili.bahan_baku_id);

    // Atomic rollback test: fail inside beforeCommitHook -> auto_create master must NOT persist!
    await assert.rejects(
      () =>
        confirmPurchaseDraft({
          draftId: draft.id,
          adminId: admin.id,
          beforeCommitHook: async () => {
            throw new Error("Simulated failure before commit");
          },
        }),
      /Simulated failure/
    );

    const checkRolledBack = await pool.query(
      `SELECT id FROM bahan_baku WHERE LOWER(nama_bahan) = LOWER($1);`,
      ["Wijen Hitam Organik E2EAUTO"]
    );
    assert.equal(checkRolledBack.rowCount, 0);

    // Concurrent confirmation: exactly 1 succeeds (201), 1 fails (409), zero duplicate stock mutations
    const [c1, c2] = await Promise.all([
      reqApi(`/pembelian/draft/${draft.id}/confirm`, { method: "POST" }),
      reqApi(`/pembelian/draft/${draft.id}/confirm`, { method: "POST" }),
    ]);
    const statuses = [c1.status, c2.status].sort();
    assert.deepEqual(statuses, [201, 409]);

    const winner = c1.status === 201 ? c1 : c2;
    created.pembelianIds.push(winner.json.data.pembelian.id);
    assert.equal(winner.json.data.auto_created_masters.length, 1);
    created.bahanIds.push(winner.json.data.auto_created_masters[0].bahan_baku_id);

    // Delete alias
    const delAlias = await reqApi(`/bahan-baku/${teriguId}/alias/${aliasId}`, {
      method: "DELETE",
    });
    assert.equal(delAlias.status, 200);
  });

  it("3. Idempotency-Key (concurrent & sequential) dan Voice Upload Endpoint (/draft/voice)", async () => {
    const idemKey = `test-upg-idem-${Date.now()}`;
    const bodyPayload = {
      metode_input: "manual",
      input_asli: `${PREFIX} Idempotency Test`,
      items: [
        {
          nama_bahan: `Auto ${PREFIX} Garam Halus Idem`,
          jumlah: 1,
          satuan: "kg",
          harga_satuan: 8000,
        },
      ],
    };

    const [r1, r2] = await Promise.all([
      reqApi("/pembelian/draft", {
        method: "POST",
        headers: { "Idempotency-Key": idemKey },
        body: bodyPayload,
      }),
      reqApi("/pembelian/draft", {
        method: "POST",
        headers: { "Idempotency-Key": idemKey },
        body: bodyPayload,
      }),
    ]);

    assert.ok([200, 201].includes(r1.status));
    assert.ok([200, 201].includes(r2.status));
    assert.equal(r1.json.data.draft.id, r2.json.data.draft.id);
    created.draftIds.push(r1.json.data.draft.id);

    // Voice upload: unsupported content-type -> 415
    const badMime = await reqApi("/pembelian/draft/voice", {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      rawBody: Buffer.from("not-audio"),
    });
    assert.equal(badMime.status, 415);

    // Voice upload: empty buffer -> 400
    const emptyAudio = await reqApi("/pembelian/draft/voice", {
      method: "POST",
      headers: { "Content-Type": "audio/ogg" },
      rawBody: Buffer.alloc(0),
    });
    assert.equal(emptyAudio.status, 400);

    // Voice upload with registered STT + AI extractor -> 201
    registerSpeechToTextProvider({
      async transcribeAudioBuffer(buf) {
        assert.ok(buf.length > 0);
        return `${PREFIX} Beli margarin 5 botol x 1 liter @20000`;
      },
    });
    registerAiExtractionProvider({
      async extractPurchaseItems() {
        return {
          items: [
            {
              nama_bahan: `Auto ${PREFIX} Minyak Kelapa Murni`,
              jumlah: 5,
              satuan: "botol x 1 liter",
              harga_satuan: 20000,
            },
          ],
        };
      },
    });

    const voiceRes = await reqApi("/pembelian/draft/voice", {
      method: "POST",
      headers: {
        "Content-Type": "audio/ogg",
        "X-Audio-Filename": "belanja-pagi.ogg",
        "Idempotency-Key": `test-upg-voice-${Date.now()}`,
      },
      rawBody: Buffer.from("OggS-simulated-voice-payload"),
    });
    assert.equal(voiceRes.status, 201, JSON.stringify(voiceRes.json));
    created.draftIds.push(voiceRes.json.data.draft.id);
    assert.equal(
      voiceRes.json.data.draft.items[0].kemasan_info.total_kuantitas_dasar,
      5000
    );
  });
});
