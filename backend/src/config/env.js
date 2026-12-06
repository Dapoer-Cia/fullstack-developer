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

const envSchema = z.object({
  PORT: portSchema(5000),
  NODE_ENV: z.preprocess(
    (value) => (value === undefined || value === "" ? "development" : value),
    z.enum(["development", "production", "test"])
  ),
  FRONTEND_URL: z.preprocess(
    (value) =>
      value === undefined || value === "" ? "http://localhost:3000" : value,
    z.url()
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
  TELEGRAM_WEBHOOK_SECRET: z.preprocess(
    (value) => (value === undefined || value === "" ? undefined : value),
    z.string().min(16).optional()
  ),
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
