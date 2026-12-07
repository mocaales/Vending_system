import { readFileSync } from "fs";
import path from "path";
import migrate from "node-pg-migrate";
import { Client } from "pg";

/**
 * Runs at startup as the schema owner (#163): applies migrations, then creates or updates the
 * runtime role from appUrl (rows only, no DDL or TRUNCATE). The gateway itself connects as that role.
 */
export const runMigrations = async (migrationUrl: string, appUrl: string): Promise<void> => {
  await migrate({
    databaseUrl: migrationUrl,
    migrationsTable: "pgmigrations",
    dir: path.join(__dirname, "..", "..", "migrations"),
    direction: "up",
    log: (msg) => console.log("[migrate]", msg),
  });

  const app = new URL(appUrl);
  const client = new Client({ connectionString: migrationUrl });
  await client.connect();
  try {
    await client.query("BEGIN");
    // The password is a query parameter, so it never appears in the SQL text.
    await client.query(
      "SELECT set_config('app_role.name', $1, true), set_config('app_role.password', $2, true)",
      [decodeURIComponent(app.username), decodeURIComponent(app.password)],
    );
    await client.query(
      readFileSync(path.join(__dirname, "..", "..", "db", "runtime-role.sql"), "utf8"),
    );
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    await client.end();
  }
};
