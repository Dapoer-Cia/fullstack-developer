import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import app from "../src/app.js";
import pool from "../src/config/database.js";
import env from "../src/config/env.js";
import { signAdminToken } from "../src/modules/auth/auth.service.js";
import { resetPublicOrderRateLimiter } from "../src/modules/penjualan/penjualan.routes.js";

const PREFIX = "[TEST-STS-ORD]";
let server;
let baseUrl;
let admin;
let cookieHeader;
let frontendOrigin;

const created = {
  orderIds: [],
  batchIds: [],
  resepIds: [],
  produkIds: [],
};

let activeProdukId;
let validBatchId;
let lowStockBatchId;
let plannedBatchId;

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
    if (created.batchIds.length > 0) {
      await client.query(
        `DELETE FROM batch_produksi WHERE id = ANY($1::uuid[]);`,
        [created.batchIds]
      );
    }
    if (created.resepIds.length > 0) {
      await client.query(`DELETE FROM resep WHERE id = ANY($1::uuid[]);`, [
        created.resepIds,
      ]);
    }
    if (created.produkIds.length > 0) {
      await client.query(`DELETE FROM produk WHERE id = ANY($1::uuid[]);`, [
        created.produkIds,
      ]);
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => { });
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
  return { status: res.status, json };
}

async function createPublicOrderFixture(nama, lokasi, jumlah) {
  const res = await reqApi("/penjualan/public", {
    method: "POST",
    body: {
      nama_pembeli: `${PREFIX} ${nama}`,
      lokasi_pembeli: lokasi,
      jumlah_beli: jumlah,
    },
  });
  assert.equal(res.status, 201);
  created.orderIds.push(res.json.data.id);
  return res.json.data;
}

describe("Inline Order Status Completion (PATCH /api/v1/penjualan/:id/status)", () => {
  before(async () => {
    resetPublicOrderRateLimiter();
    frontendOrigin = new URL(env.FRONTEND_URL).origin;
    await cleanupTestData();

    const admRes = await pool.query(
      `SELECT id, nama, email FROM pengguna_admin WHERE aktif IS TRUE LIMIT 1;`
    );
    assert.equal(admRes.rowCount, 1);
    admin = admRes.rows[0];
    cookieHeader = `${env.JWT_COOKIE_NAME}=${signAdminToken(admin.id)}`;

    // Use existing active product (since createPublicOrder picks first active product)
    const prodRes = await pool.query(
      `SELECT id FROM produk WHERE aktif IS TRUE ORDER BY dibuat_pada ASC LIMIT 1;`
    );
    if (prodRes.rowCount === 0) {
      const insProd = await pool.query(
        `INSERT INTO produk (nama_produk, satuan_produk, aktif)
         VALUES ($1, 'pouch', TRUE) RETURNING id;`,
        [`${PREFIX} Onde Ketawa`]
      );
      activeProdukId = insProd.rows[0].id;
      created.produkIds.push(activeProdukId);
    } else {
      activeProdukId = prodRes.rows[0].id;
    }

    const insResep = await pool.query(
      `INSERT INTO resep (produk_id, pengguna_admin_id, versi, hasil_produksi, berlaku_mulai, aktif)
       VALUES ($1, $2, 999, 10, CURRENT_DATE, TRUE)
       RETURNING id;`,
      [activeProdukId, admin.id]
    );
    created.resepIds.push(insResep.rows[0].id);

    const snapshot = JSON.stringify({
      ringkasan_biaya: { hpp_bahan_per_pouch: 4500 },
    });

    const insValidBatch = await pool.query(
      `INSERT INTO batch_produksi
         (produk_id, resep_id, pengguna_admin_id, kode_batch, tanggal_produksi, jumlah_produksi, status, snapshot_resep, diselesaikan_pada)
       VALUES ($1, $2, $3, $4, CURRENT_DATE, 10, 'selesai', $5::jsonb, CURRENT_TIMESTAMP)
       RETURNING id;`,
      [
        activeProdukId,
        insResep.rows[0].id,
        admin.id,
        `${PREFIX}-BATCH-OK-${Date.now()}`,
        snapshot,
      ]
    );
    validBatchId = insValidBatch.rows[0].id;
    created.batchIds.push(validBatchId);

    const insLowBatch = await pool.query(
      `INSERT INTO batch_produksi
         (produk_id, resep_id, pengguna_admin_id, kode_batch, tanggal_produksi, jumlah_produksi, status, snapshot_resep, diselesaikan_pada)
       VALUES ($1, $2, $3, $4, CURRENT_DATE, 1, 'selesai', $5::jsonb, CURRENT_TIMESTAMP)
       RETURNING id;`,
      [
        activeProdukId,
        insResep.rows[0].id,
        admin.id,
        `${PREFIX}-BATCH-LOW-${Date.now()}`,
        snapshot,
      ]
    );
    lowStockBatchId = insLowBatch.rows[0].id;
    created.batchIds.push(lowStockBatchId);

    const insPlannedBatch = await pool.query(
      `INSERT INTO batch_produksi
         (produk_id, resep_id, pengguna_admin_id, kode_batch, tanggal_produksi, jumlah_produksi, status)
       VALUES ($1, $2, $3, $4, CURRENT_DATE, 20, 'direncanakan')
       RETURNING id;`,
      [
        activeProdukId,
        insResep.rows[0].id,
        admin.id,
        `${PREFIX}-BATCH-PLAN-${Date.now()}`,
      ]
    );
    plannedBatchId = insPlannedBatch.rows[0].id;
    created.batchIds.push(plannedBatchId);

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
    resetPublicOrderRateLimiter();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await pool.end();
  });

  it("1, 8, 9, 10. Admin menyelesaikan pesanan -> status selesai, total dihitung backend, stok berkurang, tidak bisa diproses 2x", async () => {
    const order = await createPublicOrderFixture("Iqbal", "Depok", 2);

    // Before completion: summary total_penjualan only counts 'selesai'
    const beforeList = await reqApi("/penjualan?limit=100", {
      cookie: cookieHeader,
    });
    assert.equal(beforeList.status, 200);
    const beforeTotal = Number(
      beforeList.json.data.ringkasan.total_penjualan_aktif
    );

    // 1. Complete order
    const completeRes = await reqApi(`/penjualan/${order.id}/status`, {
      method: "PATCH",
      cookie: cookieHeader,
      origin: frontendOrigin,
      body: {
        status: "selesai",
        batch_produksi_id: validBatchId,
        harga_satuan: 15000,
      },
    });
    assert.equal(completeRes.status, 200);
    assert.equal(completeRes.json.success, true);

    const updated = completeRes.json.data.penjualan;
    assert.equal(updated.status, "selesai");
    assert.equal(updated.batch_produksi_id, validBatchId);
    assert.equal(Number(updated.harga_satuan), 15000);
    assert.equal(Number(updated.total_penjualan), 30000);
    assert.equal(Number(updated.hpp_per_unit), 4500);
    assert.equal(Number(updated.total_hpp_bahan), 9000);

    // 9. Summary total_penjualan increases by 30000 after completion
    const afterList = await reqApi("/penjualan?limit=100", {
      cookie: cookieHeader,
    });
    assert.equal(afterList.status, 200);
    const afterTotal = Number(
      afterList.json.data.ringkasan.total_penjualan_aktif
    );
    assert.equal(afterTotal, beforeTotal + 30000);

    // 10. Appears under status=selesai and no longer under menunggu_konfirmasi
    const doneList = await reqApi("/penjualan?status=selesai&limit=100", {
      cookie: cookieHeader,
    });
    assert.ok(doneList.json.data.items.some((it) => it.id === order.id));

    const pendingList = await reqApi(
      "/penjualan?status=menunggu_konfirmasi&limit=100",
      { cookie: cookieHeader }
    );
    assert.ok(!pendingList.json.data.items.some((it) => it.id === order.id));

    // 8. Cannot be processed twice
    const doubleRes = await reqApi(`/penjualan/${order.id}/status`, {
      method: "PATCH",
      cookie: cookieHeader,
      origin: frontendOrigin,
      body: {
        status: "selesai",
        batch_produksi_id: validBatchId,
        harga_satuan: 15000,
      },
    });
    assert.equal(doubleRes.status, 409);
  });

  it("1b. Admin dapat menyelesaikan pesanan online (public_web) tanpa batch selesai (batch_produksi_id: null) dan mencegah double submission", async () => {
    const order = await createPublicOrderFixture("TanpaBatch", "Depok", 2);

    const completeRes = await reqApi(`/penjualan/${order.id}/status`, {
      method: "PATCH",
      cookie: cookieHeader,
      origin: frontendOrigin,
      body: {
        status: "selesai",
        batch_produksi_id: null,
        harga_satuan: 15000,
      },
    });
    assert.equal(completeRes.status, 200);
    const updated = completeRes.json.data.penjualan;
    assert.equal(updated.status, "selesai");
    assert.equal(updated.batch_produksi_id, null);
    assert.equal(Number(updated.harga_satuan), 15000);
    assert.equal(Number(updated.total_penjualan), 30000);
    assert.equal(Number(updated.hpp_per_unit), 0);

    // Double submission ditolak (409)
    const doubleRes = await reqApi(`/penjualan/${order.id}/status`, {
      method: "PATCH",
      cookie: cookieHeader,
      origin: frontendOrigin,
      body: {
        status: "selesai",
        batch_produksi_id: null,
        harga_satuan: 15000,
      },
    });
    assert.equal(doubleRes.status, 409);
  });

  it("2. Request tanpa autentikasi ditolak dengan 401", async () => {
    const order = await createPublicOrderFixture("TanpaAuth", "Bekasi", 2);
    const res = await reqApi(`/penjualan/${order.id}/status`, {
      method: "PATCH",
      origin: frontendOrigin,
      body: {
        status: "selesai",
        batch_produksi_id: validBatchId,
        harga_satuan: 15000,
      },
    });
    assert.equal(res.status, 401);
  });

  it("3. ID pesanan tidak valid ditolak dengan 400", async () => {
    const res = await reqApi("/penjualan/bukan-uuid/status", {
      method: "PATCH",
      cookie: cookieHeader,
      origin: frontendOrigin,
      body: {
        status: "selesai",
        batch_produksi_id: validBatchId,
        harga_satuan: 15000,
      },
    });
    assert.equal(res.status, 400);
  });

  it("4 & 7. Batch tidak valid / belum selesai ditolak dan tidak mengubah status atau stok", async () => {
    const order = await createPublicOrderFixture("BatchInvalid", "Depok", 2);

    const notFoundBatch = await reqApi(`/penjualan/${order.id}/status`, {
      method: "PATCH",
      cookie: cookieHeader,
      origin: frontendOrigin,
      body: {
        status: "selesai",
        batch_produksi_id: "11111111-1111-4111-8111-111111111111",
        harga_satuan: 15000,
      },
    });
    assert.equal(notFoundBatch.status, 404);

    const plannedBatch = await reqApi(`/penjualan/${order.id}/status`, {
      method: "PATCH",
      cookie: cookieHeader,
      origin: frontendOrigin,
      body: {
        status: "selesai",
        batch_produksi_id: plannedBatchId,
        harga_satuan: 15000,
      },
    });
    assert.equal(plannedBatch.status, 409);

    const dbCheck = await pool.query(
      `SELECT status, batch_produksi_id FROM catatan_penjualan WHERE id = $1;`,
      [order.id]
    );
    assert.equal(dbCheck.rows[0].status, "menunggu_konfirmasi");
    assert.equal(dbCheck.rows[0].batch_produksi_id, null);
  });

  it("5 & 7. Stok tidak mencukupi ditolak (409) dan tidak mengubah status atau stok", async () => {
    const order = await createPublicOrderFixture("StokKurang", "Bogor", 5);

    const res = await reqApi(`/penjualan/${order.id}/status`, {
      method: "PATCH",
      cookie: cookieHeader,
      origin: frontendOrigin,
      body: {
        status: "selesai",
        batch_produksi_id: lowStockBatchId,
        harga_satuan: 15000,
      },
    });
    assert.equal(res.status, 409);

    const dbCheck = await pool.query(
      `SELECT status, batch_produksi_id, total_penjualan FROM catatan_penjualan WHERE id = $1;`,
      [order.id]
    );
    assert.equal(dbCheck.rows[0].status, "menunggu_konfirmasi");
    assert.equal(dbCheck.rows[0].batch_produksi_id, null);
    assert.equal(Number(dbCheck.rows[0].total_penjualan), 0);
  });

  it("6 & 7. Harga tidak valid ditolak (400) dan tidak mengubah status", async () => {
    const order = await createPublicOrderFixture("HargaInvalid", "Depok", 2);

    for (const badPrice of [0, -1000, "lima belas ribu"]) {
      const res = await reqApi(`/penjualan/${order.id}/status`, {
        method: "PATCH",
        cookie: cookieHeader,
        origin: frontendOrigin,
        body: {
          status: "selesai",
          batch_produksi_id: validBatchId,
          harga_satuan: badPrice,
        },
      });
      assert.equal(res.status, 400);
    }

    const dbCheck = await pool.query(
      `SELECT status FROM catatan_penjualan WHERE id = $1;`,
      [order.id]
    );
    assert.equal(dbCheck.rows[0].status, "menunggu_konfirmasi");
  });

  it("Dashboard summary: 3 pesanan menunggu_konfirmasi -> Belum diproses, selesai -> Selesai, dibatalkan -> Dibatalkan, tidak menambah Total Penjualan", async () => {
    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

    const baselineRes = await reqApi(`/dashboard/summary?bulan=${currentMonth}`, {
      cookie: cookieHeader,
    });
    assert.equal(baselineRes.status, 200);
    const baseTx = baselineRes.json.data.transaksi;
    const baseTotalPenjualan = Number(baselineRes.json.data.keuangan.total_penjualan);

    // 1. 3 pesanan menunggu_konfirmasi
    const o1 = await createPublicOrderFixture("Dash1", "Depok", 2);
    const o2 = await createPublicOrderFixture("Dash2", "Jakarta", 2);
    const o3 = await createPublicOrderFixture("Dash3", "Bogor", 2);

    const after3Pending = await reqApi(`/dashboard/summary?bulan=${currentMonth}`, {
      cookie: cookieHeader,
    });
    assert.equal(after3Pending.status, 200);
    assert.equal(
      after3Pending.json.data.transaksi.jumlah_transaksi_penjualan_menunggu_konfirmasi,
      baseTx.jumlah_transaksi_penjualan_menunggu_konfirmasi + 3
    );
    assert.equal(
      Number(after3Pending.json.data.keuangan.total_penjualan),
      baseTotalPenjualan
    );

    // 2. Ubah 1 pesanan menjadi selesai -> Belum diproses berkurang 1, Selesai bertambah 1
    const compRes = await reqApi(`/penjualan/${o1.id}/status`, {
      method: "PATCH",
      cookie: cookieHeader,
      origin: frontendOrigin,
      body: {
        status: "selesai",
        batch_produksi_id: validBatchId,
        harga_satuan: 15000,
      },
    });
    assert.equal(compRes.status, 200);

    const afterOneDone = await reqApi(`/dashboard/summary?bulan=${currentMonth}`, {
      cookie: cookieHeader,
    });
    assert.equal(afterOneDone.status, 200);
    assert.equal(
      afterOneDone.json.data.transaksi.jumlah_transaksi_penjualan_menunggu_konfirmasi,
      baseTx.jumlah_transaksi_penjualan_menunggu_konfirmasi + 2
    );
    assert.equal(
      afterOneDone.json.data.transaksi.jumlah_transaksi_penjualan,
      baseTx.jumlah_transaksi_penjualan + 1
    );

    // 3. Ubah 1 pesanan menjadi dibatalkan -> Belum diproses berkurang 1, Dibatalkan bertambah 1
    const cancelRes = await reqApi(`/penjualan/${o2.id}/cancel`, {
      method: "PATCH",
      cookie: cookieHeader,
      origin: frontendOrigin,
      body: { alasan_pembatalan: "Uji dashboard" },
    });
    assert.equal(cancelRes.status, 200);

    const afterTransitions = await reqApi(
      `/dashboard/summary?bulan=${currentMonth}`,
      { cookie: cookieHeader }
    );
    assert.equal(afterTransitions.status, 200);
    assert.equal(
      afterTransitions.json.data.transaksi.jumlah_transaksi_penjualan_menunggu_konfirmasi,
      baseTx.jumlah_transaksi_penjualan_menunggu_konfirmasi + 1
    );
    assert.equal(
      afterTransitions.json.data.transaksi.jumlah_transaksi_penjualan,
      baseTx.jumlah_transaksi_penjualan + 1
    );
    assert.equal(
      afterTransitions.json.data.transaksi.jumlah_transaksi_penjualan_dibatalkan,
      baseTx.jumlah_transaksi_penjualan_dibatalkan + 1
    );
    assert.equal(
      Number(afterTransitions.json.data.keuangan.total_penjualan),
      baseTotalPenjualan + 30000
    );

    // Pesanan o3 tetap tampil di recent-transactions dengan status menunggu_konfirmasi
    const recentRes = await reqApi(
      `/dashboard/recent-transactions?bulan=${currentMonth}&limit=10`,
      { cookie: cookieHeader }
    );
    assert.equal(recentRes.status, 200);
    assert.ok(
      recentRes.json.data.items.some(
        (it) => it.id === o3.id && it.status === "menunggu_konfirmasi"
      )
    );
  });

  it("Constraint 022: pending/dibatalkan nilai 0 diterima, nilai negatif ditolak, selesai wajib batch dan nilai positif", async () => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      // 1. Pending (menunggu_konfirmasi) dengan harga 0 dan total 0 diterima
      const pendingInsert = await client.query(
        `INSERT INTO catatan_penjualan
           (kode_transaksi, produk_id, batch_produksi_id, pengguna_admin_id, tanggal_penjualan, kanal_penjualan, nama_pelanggan, lokasi_pembeli, jumlah_terjual, harga_satuan, total_penjualan, status)
         VALUES ($1, $2, NULL, $3, CURRENT_DATE, 'public_web', $4, 'Depok', 2, 0, 0, 'menunggu_konfirmasi')
         RETURNING id;`,
        [`${PREFIX}-C1-${Date.now()}`, activeProdukId, admin.id, `${PREFIX} C1`]
      );
      const pendingId = pendingInsert.rows[0].id;

      // 2. Pending dengan harga negatif ditolak (SQLSTATE 23514)
      await client.query("SAVEPOINT sp_pend_neg_price;");
      await assert.rejects(
        () =>
          client.query(
            `INSERT INTO catatan_penjualan
               (kode_transaksi, produk_id, batch_produksi_id, pengguna_admin_id, tanggal_penjualan, kanal_penjualan, nama_pelanggan, jumlah_terjual, harga_satuan, total_penjualan, status)
             VALUES ($1, $2, NULL, $3, CURRENT_DATE, 'public_web', $4, 2, -100, 0, 'menunggu_konfirmasi');`,
            [`${PREFIX}-C1N1-${Date.now()}`, activeProdukId, admin.id, `${PREFIX} C1N1`]
          ),
        (err) => err?.code === "23514"
      );
      await client.query("ROLLBACK TO SAVEPOINT sp_pend_neg_price;");

      // 3. Pending dengan total negatif ditolak (SQLSTATE 23514)
      await client.query("SAVEPOINT sp_pend_neg_total;");
      await assert.rejects(
        () =>
          client.query(
            `INSERT INTO catatan_penjualan
               (kode_transaksi, produk_id, batch_produksi_id, pengguna_admin_id, tanggal_penjualan, kanal_penjualan, nama_pelanggan, jumlah_terjual, harga_satuan, total_penjualan, status)
             VALUES ($1, $2, NULL, $3, CURRENT_DATE, 'public_web', $4, 2, 0, -500, 'menunggu_konfirmasi');`,
            [`${PREFIX}-C1N2-${Date.now()}`, activeProdukId, admin.id, `${PREFIX} C1N2`]
          ),
        (err) => err?.code === "23514"
      );
      await client.query("ROLLBACK TO SAVEPOINT sp_pend_neg_total;");

      // 4. Pesanan publik dibatalkan dengan batch_produksi_id = NULL dan nilai 0 diterima
      await client.query(
        `UPDATE catatan_penjualan
         SET status = 'dibatalkan', dibatalkan_pada = CURRENT_TIMESTAMP
         WHERE id = $1;`,
        [pendingId]
      );

      // 5. Pesanan dibatalkan dengan nilai negatif ditolak (SQLSTATE 23514)
      await client.query("SAVEPOINT sp_neg_cancel_price;");
      await assert.rejects(
        () =>
          client.query(
            `INSERT INTO catatan_penjualan
               (kode_transaksi, produk_id, batch_produksi_id, pengguna_admin_id, tanggal_penjualan, kanal_penjualan, nama_pelanggan, jumlah_terjual, harga_satuan, total_penjualan, status, dibatalkan_pada)
             VALUES ($1, $2, NULL, $3, CURRENT_DATE, 'public_web', $4, 2, -100, 0, 'dibatalkan', CURRENT_TIMESTAMP);`,
            [`${PREFIX}-C2-${Date.now()}`, activeProdukId, admin.id, `${PREFIX} C2`]
          ),
        (err) => err?.code === "23514"
      );
      await client.query("ROLLBACK TO SAVEPOINT sp_neg_cancel_price;");

      await client.query("SAVEPOINT sp_neg_cancel_total;");
      await assert.rejects(
        () =>
          client.query(
            `INSERT INTO catatan_penjualan
               (kode_transaksi, produk_id, batch_produksi_id, pengguna_admin_id, tanggal_penjualan, kanal_penjualan, nama_pelanggan, jumlah_terjual, harga_satuan, total_penjualan, status, dibatalkan_pada)
             VALUES ($1, $2, NULL, $3, CURRENT_DATE, 'public_web', $4, 2, 0, -200, 'dibatalkan', CURRENT_TIMESTAMP);`,
            [`${PREFIX}-C2T-${Date.now()}`, activeProdukId, admin.id, `${PREFIX} C2T`]
          ),
        (err) => err?.code === "23514"
      );
      await client.query("ROLLBACK TO SAVEPOINT sp_neg_cancel_total;");

      // 6. Pesanan selesai non-publik tanpa batch produksi ditolak (SQLSTATE 23514)
      await client.query("SAVEPOINT sp_nobatch;");
      await assert.rejects(
        () =>
          client.query(
            `INSERT INTO catatan_penjualan
               (kode_transaksi, produk_id, batch_produksi_id, pengguna_admin_id, tanggal_penjualan, kanal_penjualan, nama_pelanggan, jumlah_terjual, harga_satuan, total_penjualan, status)
             VALUES ($1, $2, NULL, $3, CURRENT_DATE, 'whatsapp', $4, 2, 15000, 30000, 'selesai');`,
            [`${PREFIX}-C3-${Date.now()}`, activeProdukId, admin.id, `${PREFIX} C3`]
          ),
        (err) => err?.code === "23514"
      );
      await client.query("ROLLBACK TO SAVEPOINT sp_nobatch;");

      // 7. Pesanan selesai dengan batch produksi, harga, dan total positif diterima
      const doneInsert = await client.query(
        `INSERT INTO catatan_penjualan
           (kode_transaksi, produk_id, batch_produksi_id, pengguna_admin_id, tanggal_penjualan, kanal_penjualan, nama_pelanggan, jumlah_terjual, harga_satuan, total_penjualan, status)
         VALUES ($1, $2, $3, $4, CURRENT_DATE, 'whatsapp', $5, 2, 15000, 30000, 'selesai')
         RETURNING id;`,
        [`${PREFIX}-C4-${Date.now()}`, activeProdukId, validBatchId, admin.id, `${PREFIX} C4`]
      );
      assert.ok(doneInsert.rows[0].id);

      await client.query("ROLLBACK");
    } finally {
      client.release();
    }
  });
});
