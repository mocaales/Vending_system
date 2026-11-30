import { describe, it, expect, beforeAll, afterAll } from "vitest";
import supertest from "supertest";
import express from "express";
import { createServer, Server } from "http";
import { PostgreSqlContainer, StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { Pool } from "pg";
import bcrypt from "bcrypt";
import { createPool } from "../src/core/db";
import { createApp } from "../src/app";

let container: StartedPostgreSqlContainer;
let db: Pool;
let request: ReturnType<typeof supertest>;
let mockServer: Server;
let token: string;

const ID = "00000000-0000-4000-8000-000000000001";
const SALE = {
  saleId: "6b1f0c2e-5a34-4d7e-9a10-2f6c1b7d8e01",
  machineId: "aabbccdd-1234-5678-9abc-aabbccddeeff",
  slotId: "A1",
  productId: "c3a8f7d4-12ab-4e55-b6c9-5d0e8a1f2b73",
  quantity: 1,
  unitPricePaid: "2.50",
  currency: "EUR",
  paymentMethod: "CARD",
  occurredAt: "2026-11-17T08:30:00Z",
};
const MACHINE_ID = "aabbccdd-1234-5678-9abc-aabbccddeeff";
let calls: { method: string; path: string; headers: Record<string, unknown>; body: unknown }[] = [];

beforeAll(async () => {
  const mock = express();
  mock.use(
    express.json({
      verify: (req, _res, buf) => {
        (req as unknown as { raw: string }).raw = buf.toString();
      },
    }),
  );
  mock.use((req, _res, next) => {
    calls.push({
      method: req.method,
      path: req.path,
      headers: req.headers,
      body: (req as unknown as { raw?: string }).raw,
    });
    next();
  });
  mock.post("/v1/internal/machine-keys/verify", (_req, res) =>
    res.json({ machineId: MACHINE_ID, status: "ACTIVE" }),
  );
  mock.put(`/v1/thresholds/${ID}`, (_req, res) => res.json({ ok: true }));
  mock.get(`/v1/thresholds/${ID}`, (_req, res) => res.json({ ok: true }));
  mock.post("/v1/products", (_req, res) => res.status(201).json({ ok: true }));
  mock.get("/v1/alerts", (_req, res) => {
    res.setHeader("Retry-After", "5");
    res.status(503).json({ code: "UNAVAILABLE" });
  });
  mock.post("/v1/sales", (_req, res) => {
    res.setHeader("Retry-After", "5");
    res.status(503).json({ code: "UNAVAILABLE" });
  });
  mock.post("/v1/machines", (_req, res) => {
    res.setHeader("Location", `http://machine-service:8000/v1/machines/${ID}`);
    res.status(201).json({ id: ID });
  });
  mock.post("/v1/categories", (_req, res) => {
    res.setHeader("Location", "http://x/foo");
    res.status(201).json({ id: ID });
  });

  mockServer = createServer(mock);
  await new Promise<void>((resolve) => mockServer.listen(0, resolve));
  const port = (mockServer.address() as { port: number }).port;
  for (const k of ["MACHINE", "PRODUCT", "INVENTORY", "MONITORING", "SALES"])
    process.env[`${k}_URL`] = `http://localhost:${port}`;

  container = await new PostgreSqlContainer("postgres:17-alpine").start();
  db = createPool(container.getConnectionUri());
  await db.query(`
    CREATE TYPE operator_status AS ENUM ('ACTIVE', 'DEACTIVATED');
    CREATE TABLE operators (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      status operator_status NOT NULL DEFAULT 'ACTIVE',
      token_version INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      deactivated_at TIMESTAMPTZ
    );
  `);
  const hash = await bcrypt.hash("password-123", 4);
  await db.query("INSERT INTO operators (email, name, password_hash) VALUES ($1,$2,$3)", [
    "relay@test.com",
    "Relay",
    hash,
  ]);
  const app = createApp(db);
  request = supertest(app);
  const login = await supertest(app)
    .post("/api/v1/auth/login")
    .send({ email: "relay@test.com", password: "password-123" });
  token = login.body.accessToken;
});

afterAll(async () => {
  await db.end();
  await container.stop();
  await new Promise<void>((resolve) => mockServer.close(() => resolve()));
});

const auth = (chain: ReturnType<ReturnType<typeof supertest>["get"]>) =>
  chain.set("Authorization", `Bearer ${token}`);

describe("proxy request body (#123)", () => {
  it("forwards an empty JSON object body with content-type", async () => {
    calls = [];
    const res = await auth(request.put(`/api/v1/thresholds/${ID}`)).send({});
    expect(res.status).toBe(200);
    expect(calls[0].body).toBe("{}");
    expect(calls[0].headers["content-type"]).toBe("application/json");
    expect(calls[0].headers["authorization"]).toBe(`Bearer ${token}`);
  });

  it("sends no content-type and no body on GET", async () => {
    calls = [];
    await auth(request.get(`/api/v1/thresholds/${ID}`));
    expect(calls[0].headers["content-type"]).toBeUndefined();
    expect(calls[0].body).toBeUndefined();
  });

  it("rejects a non-JSON body with 400 BAD_REQUEST without calling upstream", async () => {
    calls = [];
    const res = await auth(request.post("/api/v1/products"))
      .set("Content-Type", "text/plain")
      .send("hello");
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("BAD_REQUEST");
    expect(calls).toHaveLength(0);
  });
});

describe("response relay (#123)", () => {
  it("relays Retry-After on proxy routes", async () => {
    const res = await auth(request.get("/api/v1/alerts"));
    expect(res.status).toBe(503);
    expect(res.headers["retry-after"]).toBe("5");
  });

  it("relays Retry-After on device routes", async () => {
    const res = await request.post("/api/v1/device/sales").set("X-Machine-Key", "k").send(SALE);
    expect(res.status).toBe(503);
    expect(res.headers["retry-after"]).toBe("5");
  });

  it("rewrites an internal Location to /api/v1/...", async () => {
    const res = await auth(request.post("/api/v1/machines")).send({ name: "x" });
    expect(res.status).toBe(201);
    expect(res.headers["location"]).toBe(`/api/v1/machines/${ID}`);
  });

  it("drops a Location that is not a /v1/ path", async () => {
    const res = await auth(request.post("/api/v1/categories")).send({ name: "x" });
    expect(res.status).toBe(201);
    expect(res.headers["location"]).toBeUndefined();
  });
});
