import { describe, it, expect, beforeAll, afterAll } from "vitest";
import supertest from "supertest";
import express from "express";
import { createServer, Server } from "http";
import { PostgreSqlContainer, StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { Pool } from "pg";
import bcrypt from "bcrypt";
import { createPool } from "../src/core/db";
import { createApp } from "../src/app";
import { migrateTestDb } from "./schema";

let container: StartedPostgreSqlContainer;
let db: Pool;
let request: ReturnType<typeof supertest>;
let mockServer: Server;
let mockPort: number;
let token: string;

const ID = "00000000-0000-4000-8000-000000000001";
const ID_SLOW = "00000000-0000-4000-8000-000000000099";

beforeAll(async () => {
  const mock = express();
  mock.use(express.json());
  mock.get("/v1/machines", (_req, res) => res.json({ items: [], total: 0, limit: 50, offset: 0 }));
  mock.get(`/v1/machines/${ID_SLOW}`, (_req, res) => setTimeout(() => res.json({}), 60000)); // slow
  mock.get("/v1/machines/:id", (_req, res) => res.json({ id: ID, name: "Test" }));
  mock.post("/v1/machines", (_req, res) => res.status(201).json({ id: "new" }));
  mock.get("/v1/products", (_req, res) => res.json({ items: [] }));
  mock.get("/v1/sales", (_req, res) => res.json({ items: [] }));
  mock.get("/v1/inventory/refill-plan", (req, res) => res.json({ items: [], query: req.query }));

  mockServer = createServer(mock);
  await new Promise<void>((resolve) => mockServer.listen(0, resolve));
  mockPort = (mockServer.address() as { port: number }).port;

  process.env.MACHINE_URL = `http://localhost:${mockPort}`;
  process.env.PRODUCT_URL = `http://localhost:${mockPort}`;
  process.env.INVENTORY_URL = `http://localhost:${mockPort}`;
  process.env.MONITORING_URL = `http://localhost:${mockPort}`;
  process.env.SALES_URL = `http://localhost:${mockPort}`;
  process.env.PROXY_TIMEOUT_MS = "500";

  container = await new PostgreSqlContainer("postgres:17-alpine").start();
  db = createPool(container.getConnectionUri());

  await migrateTestDb(container.getConnectionUri());

  const hash = await bcrypt.hash("password-123", 4);
  await db.query(
    "INSERT INTO operators (email, name, password_hash, role) VALUES ($1,$2,$3,'ADMIN')",
    ["proxy@test.com", "Proxy Tester", hash],
  );

  const app = createApp(db);
  request = supertest(app);

  const loginRes = await supertest(app)
    .post("/api/v1/auth/login")
    .send({ email: "proxy@test.com", password: "password-123" });
  token = loginRes.body.accessToken;
});

afterAll(async () => {
  await db.end();
  await container.stop();
  await new Promise<void>((resolve) => mockServer.close(() => resolve()));
});

const auth = (chain: ReturnType<ReturnType<typeof supertest>["get"]>) =>
  chain.set("Authorization", `Bearer ${token}`);

describe("Proxy routing", () => {
  it("forwards GET /api/v1/machines to machine-service", async () => {
    const res = await auth(request.get("/api/v1/machines"));
    expect(res.status).toBe(200);
    expect(res.body.items).toBeDefined();
  });

  it("forwards GET /api/v1/machines/:id", async () => {
    const res = await auth(request.get(`/api/v1/machines/${ID}`));
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(ID);
  });

  it("forwards POST /api/v1/machines", async () => {
    const res = await auth(request.post("/api/v1/machines")).send({ name: "New" });
    expect(res.status).toBe(201);
  });

  it("forwards GET /api/v1/products", async () => {
    const res = await auth(request.get("/api/v1/products"));
    expect(res.status).toBe(200);
  });

  it("forwards GET /api/v1/sales", async () => {
    const res = await auth(request.get("/api/v1/sales"));
    expect(res.status).toBe(200);
  });
});

describe("Inventory refill plan (#160)", () => {
  it("forwards GET /api/v1/inventory/refill-plan with its query", async () => {
    const res = await auth(
      request.get(`/api/v1/inventory/refill-plan?machineId=${ID}&expiryWithinDays=5`),
    );
    expect(res.status).toBe(200);
    expect(res.body.query).toEqual({ machineId: ID, expiryWithinDays: "5" });
  });
});

describe("Blocked internal routes", () => {
  it("blocks POST /api/v1/alerts (internal)", async () => {
    const res = await auth(request.post("/api/v1/alerts")).send({});
    expect(res.status).toBe(404);
    expect(res.body.code).toBe("NOT_FOUND");
  });

  it("blocks POST /api/v1/inventory/:id/A1/decrease (internal)", async () => {
    const res = await auth(request.post(`/api/v1/inventory/${ID}/A1/decrease`)).send({});
    expect(res.status).toBe(404);
  });

  it("returns 404 for completely unknown route", async () => {
    const res = await auth(request.get("/api/v1/unknown-service-xyz"));
    expect(res.status).toBe(404);
    expect(res.body.code).toBe("NOT_FOUND");
  });
});

describe("Auth on proxy routes", () => {
  it("returns 401 without token", async () => {
    const res = await request.get("/api/v1/machines");
    expect(res.status).toBe(401);
  });
});

describe("Timeout", () => {
  it("returns 504 when upstream is slow", async () => {
    const res = await auth(request.get(`/api/v1/machines/${ID_SLOW}`));
    expect(res.status).toBe(504);
    expect(res.body.code).toBe("UPSTREAM_TIMEOUT");
  });
});
