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
    return next();
  } catch (error) {
    const dbError = new Error("Failed to verify authenticated admin");
    dbError.statusCode = 503;
    dbError.publicMessage = "Authentication service is temporarily unavailable";
    dbError.cause = error;
    return next(dbError);
  }
}
