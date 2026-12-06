import path from "path";
import migrate from "node-pg-migrate";

/** Applies the real gateway migrations, so tests run against the production schema. */
export const migrateTestDb = async (databaseUrl: string): Promise<void> => {
  await migrate({
    databaseUrl,
    migrationsTable: "pgmigrations",
    dir: path.join(__dirname, "..", "migrations"),
    direction: "up",
    log: () => undefined,
  });
};
