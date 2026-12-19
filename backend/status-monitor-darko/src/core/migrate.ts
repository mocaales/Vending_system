import path from "path";
import migrate from "node-pg-migrate";

export const runMigrations = async (databaseUrl: string): Promise<void> => {
  await migrate({
    databaseUrl,
    migrationsTable: "pgmigrations",
    dir: path.join(__dirname, "..", "..", "migrations"),
    direction: "up",
    log: (msg) => console.log("[migrate]", msg),
  });
};
