import path from "path";
import migrate from "node-pg-migrate";
import { PostgreSqlContainer, StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { Pool } from "pg";
import express from "express";
import { createApp, AppDeps } from "../src/app";

export const TEST_KEY = "test-key-at-least-20-chars-long-xx";

export const DEFAULT_SERVICES = [
  "machine-service",
  "monitoring-service",
  "sales-service",
  "product-service",
  "inventory-service",
  "log-service",
  "gateway",
];

export const startContainer = async (): Promise<{
  container: StartedPostgreSqlContainer;
  db: Pool;
}> => {
  const container = await new PostgreSqlContainer("postgres:17-alpine").start();
  const url = container.getConnectionUri();
  await migrate({
    databaseUrl: url,
    migrationsTable: "pgmigrations",
    dir: path.join(__dirname, "..", "migrations"),
    direction: "up",
    log: () => undefined,
  });
  const db = new Pool({ connectionString: url, max: 5 });
  return { container, db };
};

export const buildApp = (overrides: Partial<AppDeps> & Pick<AppDeps, "db">): express.Application =>
  createApp({
    heartbeatApiKey: TEST_KEY,
    expectedServices: DEFAULT_SERVICES,
    downAfterSeconds: 90,
    corsOrigins: ["http://localhost:5173", "https://localhost:5443"],
    ...overrides,
  });
