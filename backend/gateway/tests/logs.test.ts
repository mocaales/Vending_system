import { describe, it, expect, beforeAll, afterAll } from "vitest";
import supertest from "supertest";
import express from "express";
import { createServer, Server } from "http";
import { PostgreSqlContainer, StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { Pool } from "pg";
import bcrypt from "bcrypt";
import { migrateTestDb } from "./schema";

// Prehod /api/v1/logs do log-service (#201): filtri iz Web UI (stran Dnevniki) gredo naprej.
let container: StartedPostgreSqlContainer;
let db: Pool;
let request: ReturnType<typeof supertest>;
let mockServer: Server;
let token: string;
let received: { query: unknown; serviceToken: unknown } | null = null;

beforeAll(async () => {
  const mock = express();
  mock.get("/logs/:from/:to", (req, res) => {
    received = { query: req.query, serviceToken: req.headers["x-service-token"] };
    res.json({ items: [], total: 0, limit: 1000, offset: 0 });
  });
  mockServer = createServer(mock);
  await new Promise<void>((resolve) => mockServer.listen(0, resolve));
  const port = (mockServer.address() as { port: number }).port;

  // config prebere naslov ob uvozu, zato aplikacijo uvozimo šele po nastavitvi okolja
  process.env.LOG_SERVICE_URL = `http://localhost:${port}`;
  process.env.LOG_SERVICE_TOKEN = "test-log-token";
  const { createPool } = await import("../src/core/db");
  const { createApp } = await import("../src/app");

  container = await new PostgreSqlContainer("postgres:17-alpine").start();
  db = createPool(container.getConnectionUri());
  await migrateTestDb(container.getConnectionUri());

  const hash = await bcrypt.hash("password-123", 4);
  await db.query(
    "INSERT INTO operators (email, name, password_hash, role) VALUES ($1,$2,$3,'ADMIN')",
    ["logs@test.com", "Logs Admin", hash],
  );
  request = supertest(createApp(db));
  const login = await request
    .post("/api/v1/auth/login")
    .send({ email: "logs@test.com", password: "password-123" });
  token = login.body.accessToken;
});

afterAll(async () => {
  await db.end();
  await container.stop();
  await new Promise<void>((resolve) => mockServer.close(() => resolve()));
});

describe("GET /api/v1/logs/{from}/{to}", () => {
  it("forwards filters and paging to log-service", async () => {
    const res = await request
      .get(
        "/api/v1/logs/2026-12-15/2026-12-15" +
          "?correlationId=abc&service=gateway&level=INFO&limit=200&offset=0",
      )
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(received).toEqual({
      query: { correlationId: "abc", service: "gateway", level: "INFO", limit: "200", offset: "0" },
      serviceToken: "test-log-token",
    });
  });

  it("rejects an unknown query parameter", async () => {
    const res = await request
      .get("/api/v1/logs/2026-12-15/2026-12-15?foo=1")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(422);
    expect(res.body.code).toBe("VALIDATION_ERROR");
  });

  it("rejects limit above the log-service maximum", async () => {
    const res = await request
      .get("/api/v1/logs/2026-12-15/2026-12-15?limit=5001")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(422);
    expect(res.body.code).toBe("VALIDATION_ERROR");
  });
});
