import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { z } from "zod";

const envFilePath = fileURLToPath(new URL("../../.env", import.meta.url));
dotenv.config({ path: envFilePath, quiet: true });

const portSchema = (defaultPort) =>
  z.preprocess(
    (value) =>
      value === undefined || value === "" ? defaultPort : Number(value),
    z.number().int().min(1).max(65535)
  );

const optionalNonEmptyString = (schema = z.string().trim().min(1)) =>
  z.preprocess(
    (value) =>
      value === undefined || value === null || String(value).trim() === ""
        ? undefined
        : String(value).trim(),
    schema.optional()
  );

const nonNegativeNumberSchema = (defaultValue) =>
  z.preprocess(
    (value) =>
      value === undefined || value === "" ? defaultValue : Number(value),
    z.number().min(0)
  );

const positiveIntSchema = (defaultValue, min = 1, max = 300000) =>
  z.preprocess(
    (value) =>
      value === undefined || value === "" ? defaultValue : Number(value),
    z.number().int().min(min).max(max)
  );

const optionalBooleanSchema = (defaultValue) =>
  z.preprocess((value) => {
    if (value === undefined || value === null || String(value).trim() === "") {
      return defaultValue;
    }
    const normalized = String(value).trim().toLowerCase();
    if (["true", "1", "yes"].includes(normalized)) return true;
    if (["false", "0", "no"].includes(normalized)) return false;
    return value;
  }, z.boolean());

const isVercelRuntime = Boolean(process.env.VERCEL);

const envSchema = z
  .object({
    HOST: z.preprocess(
      (value) => (value === undefined || value === "" ? "0.0.0.0" : value),
      z.string().trim().min(1)
    ),
    PORT: portSchema(5000),
    NODE_ENV: z.preprocess(
      (value) => (value === undefined || value === "" ? "development" : value),
      z.enum(["development", "production", "test"])
    ),
    FRONTEND_URL: z.preprocess(
      (value) => {
        if (value !== undefined && String(value).trim() !== "") {
          return String(value).trim();
        }
        return process.env.NODE_ENV === "production"
          ? undefined
          : "http://localhost:3000";
      },
      z.url("FRONTEND_URL must be a valid URL")
    ),
    CORS_ALLOWED_ORIGINS: optionalNonEmptyString(z.string().trim().min(1)),
    COOKIE_SAME_SITE: optionalNonEmptyString(
      z.preprocess(
        (value) => String(value).trim().toLowerCase(),
        z.enum(["none", "lax", "strict"])
      )
    ),
    DATABASE_URL: optionalNonEmptyString(
      z
        .string()
        .trim()
        .refine(
          (val) => /^postgres(ql)?:\/\//i.test(val),
          "DATABASE_URL must be a valid PostgreSQL connection string (postgresql://...)"
        )
    ),
    DB_HOST: optionalNonEmptyString(z.string().trim().min(1)),
    DB_PORT: portSchema(5432),
    DB_NAME: optionalNonEmptyString(z.string().trim().min(1)),
    DB_USER: optionalNonEmptyString(z.string().trim().min(1)),
    DB_PASSWORD: optionalNonEmptyString(z.string().min(1)),
    DB_SSL: optionalNonEmptyString(
      z.preprocess(
        (value) => String(value).trim().toLowerCase(),
        z.enum(["true", "false", "require", "no-verify"])
      )
    ),
    DB_SSL_REJECT_UNAUTHORIZED: optionalBooleanSchema(true),
    DB_POOL_MAX: positiveIntSchema(isVercelRuntime ? 3 : 10, 1, 50),
    DB_IDLE_TIMEOUT_MS: positiveIntSchema(
      isVercelRuntime ? 10000 : 30000,
      1000,
      300000
    ),
    DB_CONNECTION_TIMEOUT_MS: positiveIntSchema(
      isVercelRuntime || process.env.NODE_ENV === "production" ? 10000 : 5000,
      1000,
      60000
    ),
    JWT_SECRET: z
      .string()
      .min(32, "JWT_SECRET must contain at least 32 characters"),
    JWT_EXPIRES_IN: z.preprocess(
      (value) => (value === undefined || value === "" ? "1d" : value),
      z.string().trim().min(1)
    ),
    JWT_COOKIE_NAME: z.preprocess(
      (value) =>
        value === undefined || value === "" ? "dc_admin_token" : value,
      z.string().trim().min(1)
    ),
    BCRYPT_SALT_ROUNDS: z.preprocess(
      (value) => (value === undefined || value === "" ? 12 : Number(value)),
      z.number().int().min(10).max(15)
    ),
    PRICE_WARNING_THRESHOLD_PCT: z.preprocess(
      (value) => (value === undefined || value === "" ? 15 : Number(value)),
      z.number().min(0).max(500)
    ),
    PURCHASE_DRAFT_TTL_MINUTES: z.preprocess(
      (value) => (value === undefined || value === "" ? 60 : Number(value)),
      z.number().int().min(1).max(10080)
    ),
    TELEGRAM_WEBHOOK_SECRET: optionalNonEmptyString(
      z.string().min(16, "TELEGRAM_WEBHOOK_SECRET must be at least 16 characters")
    ),
    TELEGRAM_BOT_API_KEY: optionalNonEmptyString(
      z.string().min(16, "TELEGRAM_BOT_API_KEY must be at least 16 characters")
    ),
    TELEGRAM_BOT_ADMIN_ID: optionalNonEmptyString(
      z.uuid("TELEGRAM_BOT_ADMIN_ID must be a valid UUID")
    ),
    AI_SERVICE_URL: optionalNonEmptyString(
      z.url("AI_SERVICE_URL must be a valid URL")
    ),
    AI_SERVICE_API_KEY: optionalNonEmptyString(z.string().min(1)),
    AI_SERVICE_TIMEOUT_MS: z.preprocess(
      (value) => (value === undefined || value === "" ? 30000 : Number(value)),
      z.number().int().min(1000).max(120000)
    ),
    PRODUCTION_FIXED_LABOR_COST: nonNegativeNumberSchema(0),
    PRODUCTION_FIXED_TRANSPORT_COST: nonNegativeNumberSchema(0),
  })
  .superRefine((data, ctx) => {
    if (
      data.NODE_ENV === "production" &&
      /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(data.FRONTEND_URL)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["FRONTEND_URL"],
        message:
          "FRONTEND_URL cannot point to localhost when NODE_ENV is production",
      });
    }

    if (!data.DATABASE_URL) {
      const requiredDbFields = [
        ["DB_HOST", data.DB_HOST],
        ["DB_NAME", data.DB_NAME],
        ["DB_USER", data.DB_USER],
        ["DB_PASSWORD", data.DB_PASSWORD],
      ];
      for (const [field, value] of requiredDbFields) {
        if (!value) {
          ctx.addIssue({
            code: "custom",
            path: [field],
            message: `${field} is required when DATABASE_URL is not provided`,
          });
        }
      }
    }
  });

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  const details = parsedEnv.error.issues.map((issue) => {
    const field = issue.path.join(".") || "environment";
    return `- ${field}: ${issue.message}`;
  });
  console.error("Invalid environment configuration:\n" + details.join("\n"));

  if (isVercelRuntime) {
    throw new Error(
      `Invalid environment configuration:\n${details.join("\n")}`
    );
  }
  process.exit(1);
}

const env = Object.freeze(parsedEnv.data);

export default env;
