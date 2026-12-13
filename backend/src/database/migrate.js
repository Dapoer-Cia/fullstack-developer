import pool, { getDatabaseDisplayName } from "../config/database.js";
import { runMigrations } from "./migrationRunner.js";

async function executeMigrations() {
  try {
    console.log(
      `Running database migrations on "${getDatabaseDisplayName()}"...`
    );

    const result = await runMigrations();

    for (const filename of result.executed) {
      console.log(`Applied: ${filename}`);
    }

    if (result.totalFiles === 0) {
      console.log(
        "Tracking table schema_migrations verified. No migration files found in src/database/migrations."
      );
    } else if (result.executed.length === 0) {
      console.log(
        `No pending migrations. ${result.alreadyApplied} migration(s) already applied.`
      );
    } else {
      console.log(
        `Migrations completed: ${result.executed.length} applied, ${result.alreadyApplied} previously applied.`
      );
    }
  } catch (error) {
    if (error.migrationFile) {
      console.error(
        `Migration failed in "${error.migrationFile}" (transaction rolled back): ${error.message}`
      );
    } else {
      const code = error.code ? ` (${error.code})` : "";
      console.error(`Migration execution failed: ${error.message}${code}`);
    }
    process.exitCode = 1;
  } finally {
    await pool.end().catch(() => {});
  }
}

executeMigrations();
