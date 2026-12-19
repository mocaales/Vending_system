import { config } from "./core/config";
import { createPool } from "./core/db";
import { createApp } from "./app";
import { bootstrapOperator } from "./auth/service";
import { runMigrations } from "./core/migrate";
import { startHeartbeat } from "./core/heartbeat";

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
    // Po pogodbi §13.4: pošiljaj po `app.listen`, ne v `createApp`, da testi aplikacije ne pošiljajo.
    startHeartbeat(db, {
      serviceName: "gateway",
      apiKey: config.heartbeat.apiKey,
      intervalSeconds: config.heartbeat.intervalSeconds,
      urls: config.heartbeat.urls,
    });
  });
};

start().catch((err) => {
  console.error("[gateway] startup failed", err);
  process.exit(1);
});
