import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import app from "../src/app.js";
import serverExport from "../src/server.js";
import pool from "../src/config/database.js";
import env from "../src/config/env.js";
import {
  getAuthCookieOptions,
  getClearCookieOptions,
  signAdminToken,
} from "../src/modules/auth/auth.service.js";
import {
  registerAiExtractionProvider,
  registerSpeechToTextProvider,
} from "../src/modules/pembelian/services/purchaseExtraction.interface.js";
import {
  aiExtractionProvider,
  speechToTextProvider,
} from "../src/modules/pembelian/services/aiProvider.js";

const trustedOrigin = new URL(env.FRONTEND_URL).origin;

let server;
let baseUrl;
let admin;
let validToken;

describe("Vercel Deployment Readiness — Startup, Routing, DB, Auth, CORS, Error Handling", () => {
  before(async () => {
    server = await new Promise((resolve) => {
      const httpServer = app.listen(0, "127.0.0.1", () => resolve(httpServer));
    });
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;

    const adminRes = await pool.query(
      `SELECT id, nama, email, aktif
       FROM pengguna_admin
       WHERE aktif = TRUE
       ORDER BY dibuat_pada ASC
       LIMIT 1;`
    );
    assert.ok(
      adminRes.rowCount > 0,
      "Test database must have at least one active pengguna_admin (run db:seed:admin on test DB)"
    );
    admin = adminRes.rows[0];
    validToken = signAdminToken(admin.id);
  });

  after(async () => {
    if (env.AI_SERVICE_URL) {
      registerAiExtractionProvider(aiExtractionProvider);
      registerSpeechToTextProvider(speechToTextProvider);
    }
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });

  it("exports Express app cleanly from both src/app.js and src/server.js without auto-listening", () => {
    assert.equal(typeof app, "function");
    assert.equal(serverExport, app);
  });

  it("responds 200 on GET /api/v1/health (liveness)", async () => {
    const res = await fetch(`${baseUrl}/api/v1/health`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.success, true);
    assert.ok(typeof body.timestamp === "string" && body.timestamp.length > 0);
  });

  it("responds 200 on GET /api/v1/health/db (PostgreSQL connectivity)", async () => {
    const res = await fetch(`${baseUrl}/api/v1/health/db`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.success, true);
    assert.equal(body.message, "PostgreSQL connection successful");
    assert.ok(typeof body.timestamp === "string" && body.timestamp.length > 0);
  });

  it("returns 404 JSON for unknown routes", async () => {
    const unknownRootRes = await fetch(`${baseUrl}/unknown-route`);
    const unknownRootBody = await unknownRootRes.json();

    assert.equal(unknownRootRes.status, 404);
    assert.equal(unknownRootBody.success, false);
    assert.equal(unknownRootBody.message, "Requested endpoint was not found");

    const authUnknownApiRes = await fetch(`${baseUrl}/api/v1/endpoint-tidak-ada`, {
      headers: {
        Cookie: `${env.JWT_COOKIE_NAME}=${validToken}`,
      },
    });
    const authUnknownApiBody = await authUnknownApiRes.json();
    assert.equal(authUnknownApiRes.status, 404);
    assert.equal(authUnknownApiBody.success, false);
  });

  it("enforces authentication on protected routes and accepts valid JWT cookie", async () => {
    const unauthMe = await fetch(`${baseUrl}/api/v1/auth/me`);
    assert.equal(unauthMe.status, 401);

    const unauthDashboard = await fetch(`${baseUrl}/api/v1/dashboard/summary`);
    assert.equal(unauthDashboard.status, 401);

    const invalidTokenRes = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: {
        Cookie: `${env.JWT_COOKIE_NAME}=invalid.jwt.token`,
      },
    });
    assert.equal(invalidTokenRes.status, 401);

    const validCookieRes = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: {
        Cookie: `${env.JWT_COOKIE_NAME}=${validToken}`,
      },
    });
    const body = await validCookieRes.json();
    assert.equal(validCookieRes.status, 200);
    assert.equal(body.success, true);
    assert.equal(body.data.admin.id, admin.id);
  });

  it("clears auth cookie on logout with matching cookie attributes", async () => {
    const authOpts = getAuthCookieOptions();
    const clearOpts = getClearCookieOptions();
    assert.equal(authOpts.httpOnly, true);
    assert.equal(clearOpts.httpOnly, true);
    assert.equal(authOpts.sameSite, clearOpts.sameSite);
    assert.equal(authOpts.secure, clearOpts.secure);
    assert.equal(authOpts.path, "/");

    const res = await fetch(`${baseUrl}/api/v1/auth/logout`, {
      method: "POST",
      headers: {
        Origin: trustedOrigin,
        Cookie: `${env.JWT_COOKIE_NAME}=${validToken}`,
      },
    });
    const body = await res.json();
    const setCookie = res.headers.get("set-cookie") || "";

    assert.equal(res.status, 200);
    assert.equal(body.success, true);
    assert.ok(setCookie.includes(`${env.JWT_COOKIE_NAME}=`));
    assert.ok(setCookie.toLowerCase().includes("httponly"));
  });

  it("allows configured FRONTEND_URL origin with credentials and permits cross-site Vercel frontend requests", async () => {
    const getRes = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { Origin: trustedOrigin },
    });
    assert.equal(getRes.status, 200);
    assert.equal(
      getRes.headers.get("access-control-allow-origin"),
      trustedOrigin
    );
    assert.equal(getRes.headers.get("access-control-allow-credentials"), "true");

    const preflightRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "OPTIONS",
      headers: {
        Origin: trustedOrigin,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type",
      },
    });
    assert.equal(preflightRes.status, 204);
    assert.equal(
      preflightRes.headers.get("access-control-allow-origin"),
      trustedOrigin
    );
    assert.equal(
      preflightRes.headers.get("access-control-allow-credentials"),
      "true"
    );

    // Mutating request from trusted FRONTEND_URL origin succeeds with valid cookie
    const trustedPostRes = await fetch(`${baseUrl}/api/v1/auth/logout`, {
      method: "POST",
      headers: {
        Origin: trustedOrigin,
        Cookie: `${env.JWT_COOKIE_NAME}=${validToken}`,
      },
    });
    assert.equal(trustedPostRes.status, 200);
  });

  it("rejects unknown origins and untrusted cross-site mutating requests", async () => {
    const unknownGet = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { Origin: "https://evil.example.com" },
    });
    assert.equal(unknownGet.headers.get("access-control-allow-origin"), null);

    const unknownPost = await fetch(`${baseUrl}/api/v1/auth/logout`, {
      method: "POST",
      headers: {
        Origin: "https://evil.example.com",
        "Sec-Fetch-Site": "cross-site",
      },
    });
    const unknownBody = await unknownPost.json();
    assert.equal(unknownPost.status, 403);
    assert.equal(unknownBody.success, false);

    const missingOriginCrossSite = await fetch(`${baseUrl}/api/v1/auth/logout`, {
      method: "POST",
      headers: {
        "Sec-Fetch-Site": "cross-site",
      },
    });
    assert.equal(missingOriginCrossSite.status, 403);
  });

  it("returns 400 on malformed JSON payloads", async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: {
        Origin: trustedOrigin,
        "Content-Type": "application/json",
      },
      body: "{bad json",
    });
    const body = await res.json();

    assert.equal(res.status, 400);
    assert.equal(body.success, false);
    assert.equal(body.message, "Invalid JSON request payload");
  });

  it("returns controlled 503 error for AI-dependent endpoints when AI_SERVICE_URL is unavailable", async () => {
    registerAiExtractionProvider(null);
    registerSpeechToTextProvider(null);

    try {
      const textDraftRes = await fetch(`${baseUrl}/api/v1/pembelian/draft`, {
        method: "POST",
        headers: {
          Origin: trustedOrigin,
          "Content-Type": "application/json",
          Cookie: `${env.JWT_COOKIE_NAME}=${validToken}`,
        },
        body: JSON.stringify({
          sumber_input: "web",
          metode_input: "teks",
          input_asli: "beli tepung 2 kg 24000",
        }),
      });
      const textDraftBody = await textDraftRes.json();
      assert.equal(textDraftRes.status, 503);
      assert.equal(textDraftBody.success, false);
      assert.match(textDraftBody.message, /AI_SERVICE_URL|ekstraksi AI/i);

      const voiceDraftRes = await fetch(
        `${baseUrl}/api/v1/pembelian/draft/voice`,
        {
          method: "POST",
          headers: {
            Origin: trustedOrigin,
            "Content-Type": "audio/ogg",
            Cookie: `${env.JWT_COOKIE_NAME}=${validToken}`,
          },
          body: Buffer.from("fake-ogg-audio-bytes"),
        }
      );
      const voiceDraftBody = await voiceDraftRes.json();
      assert.equal(voiceDraftRes.status, 503);
      assert.equal(voiceDraftBody.success, false);
      assert.match(voiceDraftBody.message, /speech-to-text/i);
    } finally {
      if (env.AI_SERVICE_URL) {
        registerAiExtractionProvider(aiExtractionProvider);
        registerSpeechToTextProvider(speechToTextProvider);
      }
    }
  });
});
