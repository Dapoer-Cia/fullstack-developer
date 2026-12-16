import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import app from "../src/app.js";
import pool from "../src/config/database.js";
import env from "../src/config/env.js";
import { signAdminToken } from "../src/modules/auth/auth.service.js";
import { resetPublicOrderRateLimiter } from "../src/modules/penjualan/penjualan.routes.js";

const PREFIX = "[TEST-PUB-ORD]";
let server;
let baseUrl;
let admin;
let cookieHeader;

const created = {
  orderIds: [],
  produkIds: [],
};

async function cleanupTestData() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `DELETE FROM catatan_penjualan
       WHERE id = ANY($1::uuid[])
          OR nama_pelanggan LIKE $2;`,
      [created.orderIds, `${PREFIX}%`]
    );
    if (created.produkIds.length > 0) {
      await client.query(`DELETE FROM produk WHERE id = ANY($1::uuid[]);`, [
        created.produkIds,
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
  { method = "GET", body, cookie = "", origin = null } = {}
) {
  const headers = {};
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
  return {
    status: res.status,
    retryAfter: res.headers.get("retry-after"),
    json,
  };
}

describe("Public Order Endpoint (POST /api/v1/penjualan/public)", () => {
  before(async () => {
    resetPublicOrderRateLimiter();
    await cleanupTestData();

    const admRes = await pool.query(
      `SELECT id, nama, email FROM pengguna_admin WHERE aktif IS TRUE LIMIT 1;`
    );
    assert.equal(admRes.rowCount, 1);
    admin = admRes.rows[0];
    cookieHeader = `${env.JWT_COOKIE_NAME}=${signAdminToken(admin.id)}`;

    // Ensure at least one active product exists in isolated test DB
    const prodRes = await pool.query(
      `SELECT id FROM produk WHERE aktif IS TRUE LIMIT 1;`
    );
    if (prodRes.rowCount === 0) {
      const insProd = await pool.query(
        `INSERT INTO produk (nama_produk, satuan_produk, aktif)
         VALUES ($1, 'pouch', TRUE) RETURNING id;`,
        [`${PREFIX} Onde Ketawa`]
      );
      created.produkIds.push(insProd.rows[0].id);
    }

    server = await new Promise((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    resetPublicOrderRateLimiter();
    if (server) {
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(resolve));
    }
    await cleanupTestData();
    await pool.end();
  });

  it("1, 2, 8, 9. Valid request tanpa autentikasi -> 201, tersimpan di PostgreSQL, dan muncul pada GET /api/v1/penjualan", async () => {
    const res = await reqApi("/penjualan/public", {
      method: "POST",
      body: {
        nama_pembeli: `${PREFIX} Budi`,
        lokasi_pembeli: "Jakarta",
        jumlah_beli: 10,
      },
    });

    assert.equal(res.status, 201, JSON.stringify(res.json));
    assert.equal(res.json.success, true);
    assert.equal(res.json.message, "Pesanan berhasil disimpan");
    assert.ok(res.json.data.id);
    assert.equal(res.json.data.nama_pembeli, `${PREFIX} Budi`);
    assert.equal(res.json.data.lokasi_pembeli, "Jakarta");
    assert.equal(res.json.data.jumlah_beli, 10);

    created.orderIds.push(res.json.data.id);

    // 2. Verify row in PostgreSQL
    const dbRow = await pool.query(
      `SELECT id, nama_pelanggan, lokasi_pembeli, jumlah_terjual, status, batch_produksi_id
       FROM catatan_penjualan WHERE id = $1;`,
      [res.json.data.id]
    );
    assert.equal(dbRow.rowCount, 1);
    assert.equal(dbRow.rows[0].nama_pelanggan, `${PREFIX} Budi`);
    assert.equal(dbRow.rows[0].lokasi_pembeli, "Jakarta");
    assert.equal(dbRow.rows[0].jumlah_terjual, 10);
    assert.equal(dbRow.rows[0].status, "menunggu_konfirmasi");
    assert.equal(dbRow.rows[0].batch_produksi_id, null);

    // 9. Verify GET /api/v1/penjualan returns the new public order for /dashboard/pesanan
    const listRes = await reqApi("/penjualan?limit=100", {
      cookie: cookieHeader,
    });
    assert.equal(listRes.status, 200);
    const found = listRes.json.data.items.find((it) => it.id === res.json.data.id);
    assert.ok(found, "Public order must appear in GET /api/v1/penjualan");
    assert.equal(found.lokasi_pembeli, "Jakarta");
    assert.equal(found.status, "menunggu_konfirmasi");
    assert.equal(found.jumlah_terjual, 10);
  });

  it("3-7. Menolak nama_pembeli kosong, lokasi_pembeli kosong, jumlah_beli 0, negatif, atau tipe tidak valid (400)", async () => {
    const invalidPayloads = [
      { nama_pembeli: "   ", lokasi_pembeli: "Jakarta", jumlah_beli: 5 },
      { nama_pembeli: `${PREFIX} Siti`, lokasi_pembeli: "", jumlah_beli: 5 },
      { nama_pembeli: `${PREFIX} Siti`, lokasi_pembeli: "Bogor", jumlah_beli: 0 },
      { nama_pembeli: `${PREFIX} Siti`, lokasi_pembeli: "Bogor", jumlah_beli: -3 },
      { nama_pembeli: `${PREFIX} Siti`, lokasi_pembeli: "Bogor", jumlah_beli: "sepuluh" },
      { nama_pembeli: `${PREFIX} Siti`, lokasi_pembeli: "Bogor", jumlah_beli: 2.5 },
    ];

    for (const payload of invalidPayloads) {
      const res = await reqApi("/penjualan/public", {
        method: "POST",
        body: payload,
      });
      assert.equal(res.status, 400, `Expected 400 for ${JSON.stringify(payload)}`);
      assert.equal(res.json.success, false);
    }
  });

  it("10. Endpoint admin penjualan existing tetap membutuhkan autentikasi (401)", async () => {
    const getList = await reqApi("/penjualan");
    assert.equal(getList.status, 401);

    const postAdmin = await reqApi("/penjualan", {
      method: "POST",
      origin: new URL(env.FRONTEND_URL).origin,
      body: {
        produk_id: "11111111-1111-4111-8111-111111111111",
        kanal_penjualan: "whatsapp",
        jumlah_terjual: 1,
        harga_satuan: 15000,
      },
    });
    assert.equal(postAdmin.status, 401);
  });

  it("11. Rate limiting pada POST /api/v1/penjualan/public membatasi spam (429)", async () => {
    resetPublicOrderRateLimiter();

    let hit429 = false;
    for (let i = 0; i < 25; i += 1) {
      // Send invalid payload (still counted by route rate limiter without polluting DB)
      const res = await reqApi("/penjualan/public", {
        method: "POST",
        body: { nama_pembeli: "", lokasi_pembeli: "", jumlah_beli: 0 },
      });
      if (res.status === 429) {
        hit429 = true;
        assert.ok(Number(res.retryAfter) >= 1);
        break;
      }
      assert.equal(res.status, 400);
    }

    assert.equal(hit429, true, "Rate limiter must trigger HTTP 429 after 20 requests");
    resetPublicOrderRateLimiter();
  });
});
