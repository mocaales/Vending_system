// Audit trail of operator actions (#158): every non-GET operator request is recorded.
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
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
let mockServer: Server;
let request: ReturnType<typeof supertest>;
let admin: { id: string; token: string };
let viewer: { id: string; token: string };

const MACHINE_ID = "00000000-0000-4000-8000-000000000001";

const AUDIT_KEYS = [
  "id",
  "method",
  "occurredAt",
  "operatorEmail",
  "operatorId",
  "path",
  "statusCode",
  "traceId",
];

const login = async (email: string, role: string) => {
  const hash = await bcrypt.hash("password-123456", 4);
  const { rows } = await db.query(
    "INSERT INTO operators (email, name, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id",
    [email, role, hash, role],
  );
  const res = await request.post("/api/v1/auth/login").send({ email, password: "password-123456" });
  return { id: rows[0].id as string, token: res.body.accessToken as string };
};

/** Audit rows are written after the response; wait until `count` of them exist. */
const auditRows = async (count: number) => {
  for (let i = 0; i < 50; i++) {
    const { rows } = await db.query("SELECT * FROM audit_events ORDER BY occurred_at, id");
    if (rows.length >= count) return rows;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error(`expected ${count} audit row(s)`);
};

const as = (who: { token: string }) => ({ Authorization: `Bearer ${who.token}` });

beforeAll(async () => {
  const mock = express();
  mock.use(express.json());
  mock.get("/v1/products", (_req, res) => res.json({ items: [], total: 0 }));
  mock.post("/v1/products", (req, res) =>
    req.body.name === "Podvojen"
      ? res.status(409).json({ code: "PRODUCT_NAME_TAKEN", message: "taken" })
      : res.status(201).json({ id: "p1", ...req.body }),
  );
  mock.delete(`/v1/machines/${MACHINE_ID}`, (_req, res) => res.status(204).end());
  mockServer = createServer(mock);
  await new Promise<void>((resolve) => mockServer.listen(0, resolve));
  const url = `http://localhost:${(mockServer.address() as { port: number }).port}`;
  process.env.PRODUCT_URL = url;
  process.env.MACHINE_URL = url;

  container = await new PostgreSqlContainer("postgres:17-alpine").start();
  db = createPool(container.getConnectionUri());
  await migrateTestDb(container.getConnectionUri());
  request = supertest(createApp(db));
  admin = await login("admin@test.com", "ADMIN");
  viewer = await login("viewer@test.com", "VIEWER");
});

afterAll(async () => {
  await db.end();
  await container.stop();
  await new Promise((resolve) => mockServer.close(resolve));
});

beforeEach(async () => {
  await db.query("DELETE FROM audit_events");
});

describe("recording operator actions", () => {
  it("records POST /api/v1/products with operator, path, status and trace id", async () => {
    const res = await request
      .post("/api/v1/products")
      .set(as(admin))
      .send({ name: "Mleko", password: "not-stored" });
    expect(res.status).toBe(201);

    const [row] = await auditRows(1);
    expect(row).toMatchObject({
      operator_id: admin.id,
      operator_email: "admin@test.com",
      method: "POST",
      path: "/api/v1/products",
      status_code: 201,
      trace_id: res.headers["x-trace-id"],
    });
    // nikoli telesa, gesla ali žetoni
    expect(JSON.stringify(row)).not.toMatch(/Mleko|not-stored|Bearer/);
  });

  it("records DELETE /api/v1/machines/{id}", async () => {
    await request.delete(`/api/v1/machines/${MACHINE_ID}`).set(as(admin)).expect(204);

    const [row] = await auditRows(1);
    expect(row).toMatchObject({
      method: "DELETE",
      path: `/api/v1/machines/${MACHINE_ID}`,
      status_code: 204,
    });
  });

  it("does not record GET requests", async () => {
    await request.get("/api/v1/products").set(as(admin)).expect(200);
    await request.post("/api/v1/products").set(as(admin)).send({ name: "Sok" }).expect(201);

    const rows = await auditRows(1);
    expect(rows.map((r) => r.method)).toEqual(["POST"]);
  });

  it("records a rejected request with its status", async () => {
    await request.post("/api/v1/products").set(as(admin)).send({ name: "Podvojen" }).expect(409);

    const [row] = await auditRows(1);
    expect(row.status_code).toBe(409);
  });

  it("records a VIEWER write that the role forbids", async () => {
    await request.post("/api/v1/products").set(as(viewer)).send({ name: "Sok" }).expect(403);

    const [row] = await auditRows(1);
    expect(row).toMatchObject({ operator_id: viewer.id, status_code: 403 });
  });

  it("does not break the request when the audit write fails", async () => {
    await db.query("ALTER TABLE audit_events RENAME TO audit_events_off");
    try {
      await request.post("/api/v1/products").set(as(admin)).send({ name: "Sok" }).expect(201);
    } finally {
      await new Promise((r) => setTimeout(r, 100)); // zapis po odgovoru se izteče
      await db.query("ALTER TABLE audit_events_off RENAME TO audit_events");
    }
  });
});

describe("GET /api/v1/audit", () => {
  const post = (who: { token: string }, name: string) =>
    request.post("/api/v1/products").set(as(who)).send({ name });

  it("returns events newest first with public fields only", async () => {
    await post(admin, "Prvi").expect(201);
    await post(admin, "Drugi").expect(201);
    await auditRows(2);

    const res = await request.get("/api/v1/audit").set(as(admin));

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ total: 2, limit: 50, offset: 0 });
    const [newest, oldest] = res.body.items;
    expect(Object.keys(newest).sort()).toEqual(AUDIT_KEYS);
    expect(newest.occurredAt >= oldest.occurredAt).toBe(true);
  });

  it("filters by operator and time and pages with limit/offset", async () => {
    await post(admin, "A").expect(201);
    await post(viewer, "B").expect(403);
    await post(admin, "C").expect(201);
    const rows = await auditRows(3);

    const byViewer = await request.get(`/api/v1/audit?operatorId=${viewer.id}`).set(as(admin));
    expect(byViewer.body.items.map((e: { operatorId: string }) => e.operatorId)).toEqual([
      viewer.id,
    ]);

    const page = await request.get("/api/v1/audit?limit=1&offset=1").set(as(admin));
    expect(page.body).toMatchObject({ total: 3, limit: 1, offset: 1 });
    expect(page.body.items[0].operatorId).toBe(viewer.id); // srednji po času

    const from = encodeURIComponent(rows[1].occurred_at.toISOString());
    const since = await request.get(`/api/v1/audit?from=${from}`).set(as(admin));
    expect(since.body.total).toBe(2); // from je vključen
    const until = await request.get(`/api/v1/audit?to=${from}`).set(as(admin));
    expect(until.body.total).toBe(1); // to ni vključen
  });

  it("is for ADMIN only", async () => {
    expect((await request.get("/api/v1/audit").set(as(viewer))).status).toBe(403);
    expect((await request.get("/api/v1/audit")).status).toBe(401);
  });

  it("rejects an invalid limit", async () => {
    const res = await request.get("/api/v1/audit?limit=500").set(as(admin));
    expect(res.status).toBe(422);
    expect(res.body.code).toBe("VALIDATION_ERROR");
  });
});
