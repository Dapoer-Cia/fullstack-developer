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
    DB_HOST: z.string().trim().min(1, "DB_HOST is required"),
    DB_PORT: portSchema(5432),
    DB_NAME: z.string().trim().min(1, "DB_NAME is required"),
    DB_USER: z.string().trim().min(1, "DB_USER is required"),
    DB_PASSWORD: z.string().min(1, "DB_PASSWORD is required"),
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
  });

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error("Invalid environment configuration:");
  for (const issue of parsedEnv.error.issues) {
    const field = issue.path.join(".") || "environment";
    console.error(`- ${field}: ${issue.message}`);
  }
  process.exit(1);
}

const env = Object.freeze(parsedEnv.data);

export default env;
