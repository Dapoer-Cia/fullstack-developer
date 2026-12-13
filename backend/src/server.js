import app from "./app.js";
import pool from "./config/database.js";
import env from "./config/env.js";

let server;
let isShuttingDown = false;

async function shutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  console.log(`\n${signal} received. Closing server and database pool...`);

  try {
    if (server) {
      server.closeIdleConnections?.();
      await new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
    await pool.end();
    process.exit(0);
  } catch (error) {
    console.error("Error during graceful shutdown:", error.message);
    process.exit(1);
  }
}

async function startServer() {
  try {
    await pool.query("SELECT 1");
    console.log("PostgreSQL connected successfully\n");

    server = await new Promise((resolve, reject) => {
      const httpServer = app.listen(env.PORT, env.HOST, () =>
        resolve(httpServer)
      );
      httpServer.once("error", reject);
    });

    console.log("Dapoer Cia Backend");
    console.log(`Environment: ${env.NODE_ENV}`);
    console.log(`Bind: ${env.HOST}:${env.PORT}`);
    console.log(`Server: http://localhost:${env.PORT}`);
    console.log(`API: http://localhost:${env.PORT}/api/v1`);

    process.on("SIGINT", () => shutdown("SIGINT"));
    process.on("SIGTERM", () => shutdown("SIGTERM"));
  } catch (error) {
    const code = error.code ? ` (${error.code})` : "";
    console.error(`Backend startup failed: ${error.message}${code}`);
    await pool.end().catch(() => {});
    process.exit(1);
  }
}

startServer();
