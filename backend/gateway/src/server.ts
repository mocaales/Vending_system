import { config } from "./core/config";
import { createPool } from "./core/db";
import { createApp } from "./app";
import { bootstrapOperator } from "./auth/service";
import { runMigrations } from "./core/migrate";

process.on("unhandledRejection", (r) =>
  console.error("[gateway] unhandled rejection:", r instanceof Error ? r.message : r),
);

const start = async (): Promise<void> => {
  const db = createPool(config.databaseUrl);

  await runMigrations(config.migrationDatabaseUrl, config.databaseUrl);

  await bootstrapOperator(db);

  const app = createApp(db);

  app.listen(config.port, () => {
    console.log(`[gateway] listening on port ${config.port}`);
  });
};

start().catch((err) => {
  console.error("[gateway] startup failed", err);
  process.exit(1);
});
