import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pool from "../config/database.js";

const DEFAULT_MIGRATIONS_DIR = fileURLToPath(
  new URL("./migrations", import.meta.url)
);

async function ensureMigrationsTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id SERIAL PRIMARY KEY,
      filename VARCHAR(255) NOT NULL UNIQUE,
      executed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
}

async function getAppliedMigrations(client) {
  const result = await client.query(
    "SELECT filename FROM schema_migrations ORDER BY filename ASC;"
  );
  return new Set(result.rows.map((row) => row.filename));
}

async function readMigrationFilenames(migrationsDir) {
  const entries = await fs.readdir(migrationsDir, { withFileTypes: true });

  return entries
    .filter(
      (entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".sql")
    )
    .map((entry) => entry.name)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

async function applyMigration(client, migrationsDir, filename) {
  const filePath = path.join(migrationsDir, filename);
  const sql = await fs.readFile(filePath, "utf8");

  if (!sql.trim()) {
    const emptyError = new Error(`Migration file is empty: ${filename}`);
    emptyError.migrationFile = filename;
    throw emptyError;
  }

  await client.query("BEGIN");
  try {
    await client.query(sql);
    await client.query(
      "INSERT INTO schema_migrations (filename) VALUES ($1);",
      [filename]
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    error.migrationFile = filename;
    throw error;
  }
}

export async function runMigrations(migrationsDir = DEFAULT_MIGRATIONS_DIR) {
  const migrationFiles = await readMigrationFilenames(migrationsDir);
  const client = await pool.connect();

  try {
    await ensureMigrationsTable(client);
    const appliedMigrations = await getAppliedMigrations(client);

    const pendingMigrations = migrationFiles.filter(
      (filename) => !appliedMigrations.has(filename)
    );

    const executed = [];

    for (const filename of pendingMigrations) {
      await applyMigration(client, migrationsDir, filename);
      executed.push(filename);
    }

    return {
      totalFiles: migrationFiles.length,
      alreadyApplied: appliedMigrations.size,
      executed,
    };
  } finally {
    client.release();
  }
}
