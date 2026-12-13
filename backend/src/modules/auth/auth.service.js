import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import pool from "../../config/database.js";
import env from "../../config/env.js";

const JWT_ISSUER = "dapoer-cia-api";
const JWT_AUDIENCE = "dapoer-cia-admin";
const DEFAULT_MAX_AGE_MS = 24 * 60 * 60 * 1000;

// Precomputed at startup with the configured work factor to equalize timing when email does not exist.
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(
  "dapoer_cia_timing_equalization_guard",
  env.BCRYPT_SALT_ROUNDS
);

function parseDurationToMs(duration) {
  if (typeof duration === "number" && Number.isFinite(duration)) {
    return duration * 1000;
  }

  const normalized = String(duration).trim();
  if (/^\d+$/.test(normalized)) {
    return Number(normalized) * 1000;
  }

  const match = normalized.match(/^(\d+)\s*([smhdw])$/i);
  if (!match) {
    return DEFAULT_MAX_AGE_MS;
  }

  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
    w: 7 * 24 * 60 * 60 * 1000,
  };

  return amount * (multipliers[unit] || DEFAULT_MAX_AGE_MS);
}

export function toSafeAdmin(row) {
  return {
    id: row.id,
    nama: row.nama,
    email: row.email,
    aktif: row.aktif,
    dibuat_pada:
      row.dibuat_pada instanceof Date
        ? row.dibuat_pada.toISOString()
        : row.dibuat_pada,
    diperbarui_pada:
      row.diperbarui_pada instanceof Date
        ? row.diperbarui_pada.toISOString()
        : row.diperbarui_pada,
  };
}

export function getClearCookieOptions() {
  const isProduction =
    env.NODE_ENV === "production" || Boolean(process.env.VERCEL);
  const sameSite = env.COOKIE_SAME_SITE || (isProduction ? "none" : "lax");
  const secure = isProduction || sameSite === "none";

  return {
    httpOnly: true,
    secure,
    sameSite,
    path: "/",
  };
}

export function getAuthCookieOptions() {
  return {
    ...getClearCookieOptions(),
    maxAge: parseDurationToMs(env.JWT_EXPIRES_IN),
  };
}

export function signAdminToken(adminId) {
  return jwt.sign(
    {
      sub: adminId,
      type: "admin_access",
    },
    env.JWT_SECRET,
    {
      algorithm: "HS256",
      expiresIn: env.JWT_EXPIRES_IN,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    }
  );
}

export function verifyAdminToken(token) {
  return jwt.verify(token, env.JWT_SECRET, {
    algorithms: ["HS256"],
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });
}

export async function authenticateAdminCredentials(email, password) {
  const result = await pool.query(
    `SELECT id, nama, email, password_hash, aktif, dibuat_pada, diperbarui_pada
     FROM pengguna_admin
     WHERE LOWER(email) = LOWER($1)
     LIMIT 1;`,
    [email]
  );

  const admin = result.rows[0];

  if (!admin) {
    await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
    const invalidError = new Error("Authentication failed: unknown email");
    invalidError.statusCode = 401;
    invalidError.publicMessage = "Invalid email or password";
    throw invalidError;
  }

  const isPasswordValid = await bcrypt.compare(password, admin.password_hash);

  if (!isPasswordValid) {
    const invalidError = new Error("Authentication failed: invalid password");
    invalidError.statusCode = 401;
    invalidError.publicMessage = "Invalid email or password";
    throw invalidError;
  }

  if (!admin.aktif) {
    const inactiveError = new Error("Authentication blocked: admin inactive");
    inactiveError.statusCode = 403;
    inactiveError.publicMessage = "Admin account is inactive";
    throw inactiveError;
  }

  const safeAdmin = toSafeAdmin(admin);
  const token = signAdminToken(safeAdmin.id);

  return {
    admin: safeAdmin,
    token,
  };
}

export async function findAdminById(adminId) {
  const result = await pool.query(
    `SELECT id, nama, email, aktif, dibuat_pada, diperbarui_pada
     FROM pengguna_admin
     WHERE id = $1
     LIMIT 1;`,
    [adminId]
  );

  return result.rows[0] || null;
}
