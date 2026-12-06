import bcrypt from "bcrypt";
import { z } from "zod";
import pool from "../../config/database.js";
import env from "../../config/env.js";

const seedAdminSchema = z.object({
  ADMIN_NAME: z.preprocess(
    (value) =>
      value === undefined || value === "" ? "Ibu Eka Rahayu" : value,
    z.string().trim().min(1, "ADMIN_NAME cannot be empty").max(150)
  ),
  ADMIN_EMAIL: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("ADMIN_EMAIL must be a valid email address"))
    .pipe(z.string().max(255)),
  ADMIN_INITIAL_PASSWORD: z
    .string()
    .min(8, "ADMIN_INITIAL_PASSWORD must contain at least 8 characters")
    .max(128, "ADMIN_INITIAL_PASSWORD must not exceed 128 characters"),
});

async function seedInitialAdmin() {
  const parsed = seedAdminSchema.safeParse(process.env);

  if (!parsed.success) {
    console.error("Invalid initial admin seed configuration:");
    for (const issue of parsed.error.issues) {
      const field = issue.path.join(".") || "environment";
      console.error(`- ${field}: ${issue.message}`);
    }
    process.exitCode = 1;
    return;
  }

  const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_INITIAL_PASSWORD } = parsed.data;
  const forceUpdate = process.argv.includes("--force-reset");

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const existingResult = await client.query(
      "SELECT id, nama, email, aktif FROM pengguna_admin WHERE singleton_key IS TRUE FOR UPDATE;"
    );

    if (existingResult.rowCount > 0 && !forceUpdate) {
      await client.query("ROLLBACK");
      const existing = existingResult.rows[0];
      console.log(
        `Admin account already provisioned (${existing.email}). Existing credentials preserved.`
      );
      return;
    }

    const passwordHash = await bcrypt.hash(
      ADMIN_INITIAL_PASSWORD,
      env.BCRYPT_SALT_ROUNDS
    );

    if (existingResult.rowCount > 0 && forceUpdate) {
      const updated = await client.query(
        `UPDATE pengguna_admin
         SET nama = $1,
             email = $2,
             password_hash = $3,
             aktif = TRUE,
             diperbarui_pada = CURRENT_TIMESTAMP
         WHERE singleton_key IS TRUE
         RETURNING id, nama, email, aktif;`,
        [ADMIN_NAME, ADMIN_EMAIL, passwordHash]
      );
      await client.query("COMMIT");
      console.log(
        `Admin account reset and activated: ${updated.rows[0].email} (${updated.rows[0].id})`
      );
      return;
    }

    const inserted = await client.query(
      `INSERT INTO pengguna_admin (nama, email, password_hash, aktif)
       VALUES ($1, $2, $3, TRUE)
       RETURNING id, nama, email, aktif;`,
      [ADMIN_NAME, ADMIN_EMAIL, passwordHash]
    );

    await client.query("COMMIT");
    console.log(
      `Initial admin provisioned successfully: ${inserted.rows[0].email} (${inserted.rows[0].id})`
    );
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    const code = error.code ? ` (${error.code})` : "";
    console.error(`Admin provisioning failed: ${error.message}${code}`);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end().catch(() => {});
  }
}

seedInitialAdmin();
