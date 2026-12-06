import { describe, it, expect, beforeAll, afterAll } from "vitest";
import supertest from "supertest";
import express from "express";
import jwt from "jsonwebtoken";
import path from "path";
import { readFileSync } from "fs";
import { parse } from "yaml";
import { createServer, Server } from "http";
import { PostgreSqlContainer, StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { Pool } from "pg";
import { createPool } from "../src/core/db";
import { createApp } from "../src/app";
import { bootstrapOperator } from "../src/auth/service";
import { deactivateOperator } from "../src/operators/service";
import { migrateTestDb } from "./schema";

const MACHINE_ID = "00000000-0000-4000-8000-000000000001";
const PASSWORD = "viewer-password-123";
const ADMIN_EMAIL = "boot-admin@test.com";
const ADMIN_PASSWORD = "admin-password-123";

let container: StartedPostgreSqlContainer;
let db: Pool;
let request: ReturnType<typeof supertest>;
let mockServer: Server;
let upstreamWrites = 0;
let adminToken: string;
let adminId: string;
let viewerToken: string;
let viewerId: string;

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

const login = async (email: string, password = PASSWORD): Promise<string> => {
  const res = await request.post("/api/v1/auth/login").send({ email, password });
  expect(res.status).toBe(200);
  return res.body.accessToken;
};

const createOperator = async (email: string, role?: string) => {
  const res = await request
    .post("/api/v1/operators")
    .set(bearer(adminToken))
    .send({ email, name: email, password: PASSWORD, ...(role ? { role } : {}) });
  expect(res.status).toBe(201);
  return res.body as { id: string; role: string };
};

beforeAll(async () => {
  const mock = express();
  mock.use(express.json());
  mock.use((req, _res, next) => {
    if (req.method !== "GET") upstreamWrites++;
    next();
  });
  mock.get("/v1/machines", (_req, res) => res.json({ items: [], total: 0, limit: 50, offset: 0 }));
  mock.post("/v1/machines", (_req, res) => res.status(201).json({ id: MACHINE_ID }));
  mock.use((_req, res) => res.json({ items: [], total: 0 }));
  mockServer = createServer(mock);
  await new Promise<void>((resolve) => mockServer.listen(0, resolve));
  const url = `http://localhost:${(mockServer.address() as { port: number }).port}`;
  for (const name of ["MACHINE_URL", "PRODUCT_URL", "INVENTORY_URL", "MONITORING_URL", "SALES_URL"])
    process.env[name] = url;

  container = await new PostgreSqlContainer("postgres:17-alpine").start();
  await migrateTestDb(container.getConnectionUri());
  db = createPool(container.getConnectionUri());

  process.env.BOOTSTRAP_OPERATOR_EMAIL = ADMIN_EMAIL;
  process.env.BOOTSTRAP_OPERATOR_PASSWORD = ADMIN_PASSWORD;
  await bootstrapOperator(db);

  request = supertest(createApp(db));
  adminToken = await login(ADMIN_EMAIL, ADMIN_PASSWORD);
  adminId = (await request.get("/api/v1/auth/me").set(bearer(adminToken))).body.id;

  viewerId = (await createOperator("viewer@test.com")).id;
  viewerToken = await login("viewer@test.com");
});

afterAll(async () => {
  await db.end();
  await container.stop();
  await new Promise<void>((resolve) => mockServer.close(() => resolve()));
});

describe("role contract", () => {
  it("bootstrap operator is ADMIN and its token carries the role claim", async () => {
    const me = await request.get("/api/v1/auth/me").set(bearer(adminToken));
    expect(me.status).toBe(200);
    expect(me.body.role).toBe("ADMIN");
    expect((jwt.decode(adminToken) as { role?: string }).role).toBe("ADMIN");
  });

  it("POST /operators without role creates a VIEWER (least privilege)", async () => {
    const res = await request.get(`/api/v1/operators/${viewerId}`).set(bearer(adminToken));
    expect(res.body.role).toBe("VIEWER");
    expect((jwt.decode(viewerToken) as { role?: string }).role).toBe("VIEWER");
  });

  it("rejects an unknown role with 422", async () => {
    const res = await request
      .post("/api/v1/operators")
      .set(bearer(adminToken))
      .send({ email: "bad-role@test.com", name: "Bad", password: PASSWORD, role: "ROOT" });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe("VALIDATION_ERROR");
  });
});

describe("VIEWER is read-only", () => {
  it("reads proxy routes, views and /auth/me", async () => {
    expect((await request.get("/api/v1/machines").set(bearer(viewerToken))).status).toBe(200);
    expect((await request.get("/api/v1/operator/dashboard").set(bearer(viewerToken))).status).toBe(
      200,
    );
    const me = await request.get("/api/v1/auth/me").set(bearer(viewerToken));
    expect(me.status).toBe(200);
    expect(me.body.role).toBe("VIEWER");
  });

  it("gets 403 ROLE_FORBIDDEN for writes on the proxy, without reaching the service", async () => {
    const before = upstreamWrites;
    for (const res of [
      await request.post("/api/v1/machines").set(bearer(viewerToken)).send({ name: "x" }),
      await request.put(`/api/v1/machines/${MACHINE_ID}`).set(bearer(viewerToken)).send({}),
      await request.delete(`/api/v1/machines/${MACHINE_ID}`).set(bearer(viewerToken)),
    ]) {
      expect(res.status).toBe(403);
      expect(res.body.code).toBe("ROLE_FORBIDDEN");
    }
    expect(upstreamWrites).toBe(before);
  });

  it("gets 403 ROLE_FORBIDDEN on every operator management route", async () => {
    for (const res of [
      await request.get("/api/v1/operators").set(bearer(viewerToken)),
      await request.get(`/api/v1/operators/${viewerId}`).set(bearer(viewerToken)),
      await request
        .post("/api/v1/operators")
        .set(bearer(viewerToken))
        .send({ email: "v-made@test.com", name: "x", password: PASSWORD }),
      await request
        .put(`/api/v1/operators/${adminId}`)
        .set(bearer(viewerToken))
        .send({ email: ADMIN_EMAIL, name: "x", role: "VIEWER" }),
      await request.delete(`/api/v1/operators/${adminId}`).set(bearer(viewerToken)),
      await request
        .put(`/api/v1/operators/${adminId}/password`)
        .set(bearer(viewerToken))
        .send({ newPassword: "taken-over-password-1" }),
    ]) {
      expect(res.status).toBe(403);
      expect(res.body.code).toBe("ROLE_FORBIDDEN");
    }
  });

  it("may still change its own password and log out", async () => {
    await createOperator("viewer-self@test.com");
    const token = await login("viewer-self@test.com");
    const pwd = await request
      .put("/api/v1/auth/password")
      .set(bearer(token))
      .send({ currentPassword: PASSWORD, newPassword: "viewer-new-password-1" });
    expect(pwd.status).toBe(200);
    const logout = await request.delete("/api/v1/auth/session").set(bearer(pwd.body.accessToken));
    expect(logout.status).toBe(204);
  });

  it("ADMIN may write through the proxy", async () => {
    const res = await request.post("/api/v1/machines").set(bearer(adminToken)).send({ name: "x" });
    expect(res.status).toBe(201);
  });
});

describe("route-guard coverage (every bearerAuth operation in openapi.yaml)", () => {
  type Op = { security?: Record<string, unknown>[] };
  const spec = parse(readFileSync(path.join(__dirname, "..", "openapi.yaml"), "utf8")) as {
    paths: Record<string, Record<string, Op>>;
  };
  const ops = Object.entries(spec.paths).flatMap(([p, item]) =>
    Object.entries(item)
      .filter(([, op]) => op.security?.some((s) => "bearerAuth" in s))
      .map(([method, op]) => ({ method: method.toUpperCase(), path: p, op })),
  );
  // Valid bodies for gateway-validated routes, so the request reaches the guard.
  const BODIES: Record<string, object> = {
    "POST /api/v1/operators": { email: "coverage@test.com", name: "c", password: PASSWORD },
    "PUT /api/v1/operators/{id}": { email: "coverage@test.com", name: "c" },
    "PUT /api/v1/operators/{id}/password": { newPassword: "coverage-password-1" },
    "PUT /api/v1/auth/password": { currentPassword: PASSWORD, newPassword: "coverage-pass-12" },
  };
  const VIEWER_MAY_WRITE = new Set(["DELETE /api/v1/auth/session", "PUT /api/v1/auth/password"]);
  const send = (method: string, specPath: string, token?: string) => {
    const url = specPath.replace("{slot}", "A1").replace(/\{[^}]+\}/g, MACHINE_ID);
    const call = request[method.toLowerCase() as "get" | "post" | "put" | "delete"](url);
    if (token) call.set(bearer(token));
    return method === "GET" ? call : call.send(BODIES[`${method} ${specPath}`] ?? {});
  };

  it("covers operator management, views and proxy writes", () => {
    const keys = ops.map((o) => `${o.method} ${o.path}`);
    expect(keys).toContain("GET /api/v1/operators");
    expect(keys).toContain("GET /api/v1/operator/dashboard");
    expect(keys).toContain("POST /api/v1/machines");
  });

  it("rejects every operation without a token (401)", async () => {
    const open: string[] = [];
    for (const { method, path: p } of ops) {
      const res = await send(method, p);
      if (res.status !== 401) open.push(`${method} ${p} -> ${res.status}`);
    }
    expect(open).toEqual([]);
  });

  it("gives VIEWER 403 ROLE_FORBIDDEN on every write and every operator management route", async () => {
    const before = upstreamWrites;
    const leaks: string[] = [];
    for (const { method, path: p } of ops) {
      const key = `${method} ${p}`;
      const mustForbid =
        p.startsWith("/api/v1/operators") || (method !== "GET" && !VIEWER_MAY_WRITE.has(key));
      if (!mustForbid) continue;
      const res = await send(method, p, viewerToken);
      if (res.status !== 403 || res.body.code !== "ROLE_FORBIDDEN")
        leaks.push(`${key} -> ${res.status}`);
    }
    expect(leaks).toEqual([]);
    expect(upstreamWrites).toBe(before);
  });
});

describe("role claim is verified", () => {
  const forge = (claims: Record<string, unknown>) =>
    jwt.sign(
      {
        sub: viewerId,
        name: "viewer@test.com",
        email: "viewer@test.com",
        tokenVersion: 0,
        ...claims,
      },
      process.env.JWT_SECRET!,
      { algorithm: "HS256", expiresIn: 600 },
    );

  it.each([[{}], [{ role: "ROOT" }]])("token with role %j is 401 TOKEN_INVALID", async (claims) => {
    const res = await request.get("/api/v1/auth/me").set(bearer(forge(claims)));
    expect(res.status).toBe(401);
    expect(res.body.code).toBe("TOKEN_INVALID");
  });

  it("a role claim that differs from the database is 401 TOKEN_INVALID", async () => {
    const res = await request
      .post("/api/v1/machines")
      .set(bearer(forge({ role: "ADMIN" })))
      .send({ name: "x" });
    expect(res.status).toBe(401);
    expect(res.body.code).toBe("TOKEN_INVALID");
  });
});

describe("last ADMIN", () => {
  it("demoting the last active ADMIN is 409 OPERATOR_LAST_ADMIN", async () => {
    const res = await request
      .put(`/api/v1/operators/${adminId}`)
      .set(bearer(adminToken))
      .send({ email: ADMIN_EMAIL, name: "Admin", role: "VIEWER" });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe("OPERATOR_LAST_ADMIN");
  });

  it("deactivating the last active ADMIN is 409 OPERATOR_LAST_ADMIN", async () => {
    await expect(deactivateOperator(db, adminId, viewerId)).rejects.toMatchObject({
      status: 409,
      code: "OPERATOR_LAST_ADMIN",
    });
  });
});

describe("role change", () => {
  it("omitted role keeps the role and the session", async () => {
    const res = await request
      .put(`/api/v1/operators/${viewerId}`)
      .set(bearer(adminToken))
      .send({ email: "viewer@test.com", name: "Renamed viewer" });
    expect(res.status).toBe(200);
    expect(res.body.role).toBe("VIEWER");
    expect((await request.get("/api/v1/auth/me").set(bearer(viewerToken))).status).toBe(200);
  });

  it("revokes old tokens and grants the new role on next login", async () => {
    const res = await request
      .put(`/api/v1/operators/${viewerId}`)
      .set(bearer(adminToken))
      .send({ email: "viewer@test.com", name: "Promoted", role: "ADMIN" });
    expect(res.status).toBe(200);
    expect(res.body.role).toBe("ADMIN");
    const old = await request.get("/api/v1/auth/me").set(bearer(viewerToken));
    expect(old.status).toBe(401);
    expect(old.body.code).toBe("TOKEN_INVALID");
    const fresh = await login("viewer@test.com");
    expect(
      (await request.post("/api/v1/machines").set(bearer(fresh)).send({ name: "x" })).status,
    ).toBe(201);
  });

  it("two ADMINs demoting each other concurrently leave exactly one ADMIN", async () => {
    const other = await login("viewer@test.com");
    const results = await Promise.all([
      request
        .put(`/api/v1/operators/${viewerId}`)
        .set(bearer(adminToken))
        .send({ email: "viewer@test.com", name: "x", role: "VIEWER" }),
      request
        .put(`/api/v1/operators/${adminId}`)
        .set(bearer(other))
        .send({ email: ADMIN_EMAIL, name: "x", role: "VIEWER" }),
    ]);
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    const { rows } = await db.query(
      "SELECT count(*)::int AS n FROM operators WHERE role = 'ADMIN' AND status = 'ACTIVE'",
    );
    expect(rows[0].n).toBe(1);
  });
});
