import { config } from "./core/config";
import { createPool } from "./core/db";
import { runMigrations } from "./core/migrate";
import { createApp } from "./app";
import { logger } from "./core/logger";
import { pruneOlderThan } from "./heartbeat/repository";

const HOUR_MS = 60 * 60 * 1000;

const start = async (): Promise<void> => {
  await runMigrations(config.databaseUrl);
  const db = createPool(config.databaseUrl);

  // Pocisti stare zapise ob zagonu in nato enkrat na uro.
  const prune = async () => {
    try {
      const deleted = await pruneOlderThan(db, config.historyDays);
      if (deleted > 0) logger.info("monitor.prune", `removed ${deleted} old heartbeats`);
    } catch (err) {
      logger.warn("monitor.prune", (err as Error).message);
    }
  };
  await prune();
  const pruneTimer = setInterval(() => void prune(), HOUR_MS);
  pruneTimer.unref();

  const app = createApp({
    db,
    heartbeatApiKey: config.heartbeatApiKey,
    expectedServices: config.expectedServices,
    downAfterSeconds: config.downAfterSeconds,
    corsOrigins: config.corsOrigins,
  });

  app.listen(config.port, "0.0.0.0", () => {
    logger.info("monitor.server", `status-monitor-darko listening on :${config.port}`);
  });
};

start().catch((err) => {
  logger.error("monitor.server", `startup failed: ${(err as Error).message}`);
  console.error(err);
  process.exit(1);
});
