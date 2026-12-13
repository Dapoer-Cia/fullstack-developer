import pg from "pg";
import env from "./env.js";

const { Pool } = pg;

function isLocalHost(host) {
  if (!host) return false;
  const normalized = String(host).trim().toLowerCase();
  return (
    normalized === "localhost" ||
    normalized === "127.0.0.1" ||
    normalized === "::1"
  );
}

function resolveSslConfig() {
  if (env.DB_SSL === "false") {
    return false;
  }
  if (env.DB_SSL === "no-verify") {
    return { rejectUnauthorized: false };
  }
  if (env.DB_SSL === "true" || env.DB_SSL === "require") {
    return { rejectUnauthorized: env.DB_SSL_REJECT_UNAUTHORIZED };
  }

  if (env.DATABASE_URL) {
    try {
      const parsed = new URL(env.DATABASE_URL);
      const sslMode = (parsed.searchParams.get("sslmode") || "").toLowerCase();
      if (sslMode === "disable") {
        return false;
      }
      if (sslMode || !isLocalHost(parsed.hostname)) {
        return { rejectUnauthorized: env.DB_SSL_REJECT_UNAUTHORIZED };
      }
    } catch {
      // Fallback to NODE_ENV check below.
    }
  }

  if (
    (env.NODE_ENV === "production" || Boolean(process.env.VERCEL)) &&
    !isLocalHost(env.DB_HOST)
  ) {
    return { rejectUnauthorized: env.DB_SSL_REJECT_UNAUTHORIZED };
  }

  return false;
}

export function getDatabaseDisplayName() {
  if (env.DATABASE_URL) {
    try {
      const parsed = new URL(env.DATABASE_URL);
      const dbName = parsed.pathname.replace(/^\/+/, "");
      return dbName || parsed.hostname || "DATABASE_URL";
    } catch {
      return "DATABASE_URL";
    }
  }
  return env.DB_NAME || "postgres";
}

function buildPoolConfig() {
  const baseConfig = {
    max: env.DB_POOL_MAX,
    idleTimeoutMillis: env.DB_IDLE_TIMEOUT_MS,
    connectionTimeoutMillis: env.DB_CONNECTION_TIMEOUT_MS,
    allowExitOnIdle: Boolean(process.env.VERCEL),
    ssl: resolveSslConfig(),
  };

  if (env.DATABASE_URL) {
    return {
      ...baseConfig,
      connectionString: env.DATABASE_URL,
    };
  }

  return {
    ...baseConfig,
    host: env.DB_HOST,
    port: env.DB_PORT,
    database: env.DB_NAME,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
  };
}

const globalForPg = globalThis;

const pool =
  globalForPg.__dapoerCiaPgPool && !globalForPg.__dapoerCiaPgPool.ended
    ? globalForPg.__dapoerCiaPgPool
    : new Pool(buildPoolConfig());

if (!globalForPg.__dapoerCiaPgPool || globalForPg.__dapoerCiaPgPool.ended) {
  pool.on("error", (error) => {
    console.error(
      "Unexpected error on idle PostgreSQL client:",
      error.code || error.message
    );
  });
  globalForPg.__dapoerCiaPgPool = pool;
}

export default pool;
