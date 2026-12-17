import cors from "cors";
import express from "express";
import helmet from "helmet";
import env from "./config/env.js";
import "./modules/pembelian/services/aiProvider.js";
import apiRoutes from "./routes/index.js";

const app = express();

function buildAllowedOrigins() {
  const origins = new Set([new URL(env.FRONTEND_URL).origin]);
  if (env.CORS_ALLOWED_ORIGINS) {
    for (const rawEntry of env.CORS_ALLOWED_ORIGINS.split(",")) {
      const trimmed = rawEntry.trim();
      if (!trimmed) continue;
      try {
        origins.add(new URL(trimmed).origin);
      } catch {
        // Ignore malformed entries in optional CORS_ALLOWED_ORIGINS.
      }
    }
  }
  return origins;
}

const allowedOrigins = buildAllowedOrigins();
const allowTrustedCrossSiteOrigin =
  env.NODE_ENV === "production" ||
  Boolean(process.env.VERCEL) ||
  env.COOKIE_SAME_SITE === "none";
const DB_UNAVAILABLE_CODES = new Set([
  "ECONNREFUSED",
  "ETIMEDOUT",
  "ENOTFOUND",
  "ECONNRESET",
  "08001",
  "08006",
  "57P01",
  "57P02",
  "57P03",
  "53300",
]);

if (env.NODE_ENV === "production" || Boolean(process.env.VERCEL)) {
  app.set("trust proxy", 1);
}

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin) {
        return callback(null, true);
      }
      if (allowedOrigins.has(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  })
);

app.use((req, res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();

  const origin = req.get("origin");
  const secFetchSite = (req.get("sec-fetch-site") || "").toLowerCase();
  const hasCookie = Boolean(req.get("cookie"));
  const authorization = req.get("authorization") || "";
  const hasBearer = authorization.startsWith("Bearer ");
  const hasTelegramSecretHeader = Boolean(
    req.get("x-telegram-bot-api-secret-token")
  );
  const hasBotKeyHeader = req.get("x-bot-key") !== undefined;

  // Separate Vercel frontend/backend projects are cross-site (*.vercel.app is on the Public Suffix List).
  // In production/Vercel/SameSite=None mode, requests with an Origin strictly matching allowedOrigins are permitted.
  // In local dev/test same-site mode, Sec-Fetch-Site: cross-site is explicitly rejected.
  if (secFetchSite === "cross-site") {
    if (!(allowTrustedCrossSiteOrigin && origin && allowedOrigins.has(origin))) {
      return res.status(403).json({
        success: false,
        message: "Cross-site request is not allowed",
      });
    }
  }

  // If an Origin header is sent (browser request), it must strictly match an allowed frontend origin.
  if (origin) {
    if (!allowedOrigins.has(origin)) {
      return res.status(403).json({
        success: false,
        message: "Request origin is not allowed",
      });
    }
    return next();
  }

  // Non-browser service-to-service requests (Bearer token, Telegram webhook secret, or X-Bot-Key)
  // without cookies/browser Origin proceed to route-level authentication middleware.
  if (!hasCookie && (hasBearer || hasTelegramSecretHeader || hasBotKeyHeader)) {
    return next();
  }

  // Public unauthenticated order submission endpoint (protected by validation & rate limiting).
  if (!hasCookie && req.path === "/api/v1/penjualan/public") {
    return next();
  }

  // Reject mutating requests without a trusted browser Origin or non-browser service credential.
  return res.status(403).json({
    success: false,
    message: "Request origin is not allowed",
  });
});

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

app.use("/api/v1", apiRoutes);

app.use((_req, res) => {
  res.status(404).json({
    success: false,
    message: "Requested endpoint was not found",
  });
});

app.use((err, _req, res, _next) => {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({
      success: false,
      message: "Invalid JSON request payload",
    });
  }

  if (err.type === "entity.too.large") {
    return res.status(413).json({
      success: false,
      message: err.publicMessage || "Request payload exceeds the size limit",
    });
  }

  const diagnosticCode = err.cause?.code || err.code;
  const isDbUnavailable =
    !Number.isInteger(err.statusCode) &&
    typeof diagnosticCode === "string" &&
    DB_UNAVAILABLE_CODES.has(diagnosticCode);

  const statusCode = isDbUnavailable
    ? 503
    : Number.isInteger(err.statusCode) && err.statusCode >= 400
    ? err.statusCode
    : 500;
  const message = isDbUnavailable
    ? "Database service is currently unavailable"
    : err.publicMessage || "Internal server error";

  if (statusCode >= 500) {
    console.error(
      `[Error ${statusCode}] ${err.message}${
        diagnosticCode ? ` (${diagnosticCode})` : ""
      }`
    );
  }

  const responseBody = {
    success: false,
    message,
  };

  if (statusCode < 500 && Array.isArray(err.details)) {
    responseBody.errors = err.details;
  }

  return res.status(statusCode).json(responseBody);
});

export default app;
