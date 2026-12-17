import crypto from "node:crypto";
import env from "../config/env.js";
import {
  findAdminById,
  getClearCookieOptions,
  toSafeAdmin,
  verifyAdminToken,
} from "../modules/auth/auth.service.js";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function parseCookies(cookieHeader) {
  const cookies = Object.create(null);
  if (!cookieHeader || typeof cookieHeader !== "string") {
    return cookies;
  }

  for (const part of cookieHeader.split(";")) {
    const separatorIndex = part.indexOf("=");
    if (separatorIndex <= 0) continue;

    const rawName = part.slice(0, separatorIndex).trim();
    const rawValue = part.slice(separatorIndex + 1).trim();
    if (!rawName) continue;

    try {
      cookies[rawName] = decodeURIComponent(rawValue);
    } catch {
      cookies[rawName] = rawValue;
    }
  }

  return cookies;
}

function extractAuthToken(req) {
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[env.JWT_COOKIE_NAME]) {
    return { token: cookies[env.JWT_COOKIE_NAME], fromCookie: true };
  }

  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    const bearerToken = authHeader.slice(7).trim();
    if (bearerToken) {
      return { token: bearerToken, fromCookie: false };
    }
  }

  return { token: null, fromCookie: false };
}

function timingSafeCompareStrings(expectedSecret, actualValue) {
  if (!expectedSecret || typeof actualValue !== "string" || !actualValue) {
    return false;
  }

  const expected = Buffer.from(expectedSecret, "utf8");
  const actual = Buffer.from(actualValue, "utf8");

  if (expected.length !== actual.length) {
    return false;
  }

  return crypto.timingSafeEqual(expected, actual);
}

export function verifyTelegramSecretToken(secretHeaderValue) {
  return timingSafeCompareStrings(
    env.TELEGRAM_WEBHOOK_SECRET,
    secretHeaderValue
  );
}

export function verifyTelegramBotApiKey(botKeyHeaderValue) {
  return timingSafeCompareStrings(
    env.TELEGRAM_BOT_API_KEY || process.env.TELEGRAM_BOT_API_KEY,
    botKeyHeaderValue
  );
}

export async function authenticateAdmin(req, res, next) {
  const { token, fromCookie } = extractAuthToken(req);

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  let decoded;
  try {
    decoded = verifyAdminToken(token);
  } catch {
    if (fromCookie) {
      res.clearCookie(env.JWT_COOKIE_NAME, getClearCookieOptions());
    }
    return res.status(401).json({
      success: false,
      message: "Invalid or expired authentication token",
    });
  }

  if (
    !decoded ||
    decoded.type !== "admin_access" ||
    typeof decoded.sub !== "string" ||
    !UUID_REGEX.test(decoded.sub)
  ) {
    if (fromCookie) {
      res.clearCookie(env.JWT_COOKIE_NAME, getClearCookieOptions());
    }
    return res.status(401).json({
      success: false,
      message: "Invalid authentication token",
    });
  }

  try {
    const admin = await findAdminById(decoded.sub);

    if (!admin) {
      if (fromCookie) {
        res.clearCookie(env.JWT_COOKIE_NAME, getClearCookieOptions());
      }
      return res.status(401).json({
        success: false,
        message: "Invalid authentication session",
      });
    }

    if (!admin.aktif) {
      if (fromCookie) {
        res.clearCookie(env.JWT_COOKIE_NAME, getClearCookieOptions());
      }
      return res.status(403).json({
        success: false,
        message: "Admin account is inactive",
      });
    }

    req.admin = toSafeAdmin(admin);
    req.authMethod = fromCookie ? "jwt_cookie" : "jwt_bearer";
    req.isTelegramService = false;
    return next();
  } catch (error) {
    const dbError = new Error("Failed to verify authenticated admin");
    dbError.statusCode = 503;
    dbError.publicMessage = "Authentication service is temporarily unavailable";
    dbError.cause = error;
    return next(dbError);
  }
}

async function attachVerifiedTelegramAdmin(req, res, next, authMethod) {
  const botAdminId =
    env.TELEGRAM_BOT_ADMIN_ID || process.env.TELEGRAM_BOT_ADMIN_ID;
  if (!botAdminId) {
    return res.status(503).json({
      success: false,
      message: "Telegram service admin identity is not configured",
    });
  }

  try {
    const admin = await findAdminById(botAdminId);

    if (!admin) {
      return res.status(401).json({
        success: false,
        message: "Configured Telegram admin account was not found",
      });
    }

    if (!admin.aktif) {
      return res.status(403).json({
        success: false,
        message: "Configured Telegram admin account is inactive",
      });
    }

    req.admin = toSafeAdmin(admin);
    req.authMethod = authMethod;
    req.isTelegramService = true;
    return next();
  } catch (error) {
    const dbError = new Error("Failed to verify Telegram service admin");
    dbError.statusCode = 503;
    dbError.publicMessage = "Authentication service is temporarily unavailable";
    dbError.cause = error;
    return next(dbError);
  }
}

export async function authenticateTelegramService(req, res, next) {
  const secretHeader = req.headers["x-telegram-bot-api-secret-token"];

  if (!verifyTelegramSecretToken(secretHeader)) {
    return res.status(401).json({
      success: false,
      message: "Invalid Telegram service credentials",
    });
  }

  return attachVerifiedTelegramAdmin(req, res, next, "telegram_service");
}

export async function authenticateTelegramBotKey(req, res, next) {
  const botKeyHeader = req.headers["x-bot-key"];

  if (!verifyTelegramBotApiKey(botKeyHeader)) {
    return res.status(401).json({
      success: false,
      message: "Invalid Telegram bot credentials",
    });
  }

  return attachVerifiedTelegramAdmin(req, res, next, "telegram_bot_key");
}

export async function authenticateAdminOrTelegramDraft(req, res, next) {
  const { token } = extractAuthToken(req);
  if (token) {
    return authenticateAdmin(req, res, next);
  }

  const secretHeader = req.headers["x-telegram-bot-api-secret-token"];
  if (typeof secretHeader === "string" && secretHeader.length > 0) {
    return authenticateTelegramService(req, res, next);
  }

  return res.status(401).json({
    success: false,
    message: "Authentication required",
  });
}

export async function authenticateAdminOrTelegramDraftCreate(req, res, next) {
  const { token } = extractAuthToken(req);
  if (token) {
    return authenticateAdmin(req, res, next);
  }

  if (req.headers["x-bot-key"] !== undefined) {
    return authenticateTelegramBotKey(req, res, next);
  }

  const secretHeader = req.headers["x-telegram-bot-api-secret-token"];
  if (typeof secretHeader === "string" && secretHeader.length > 0) {
    return authenticateTelegramService(req, res, next);
  }

  return res.status(401).json({
    success: false,
    message: "Authentication required",
  });
}
