import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "http";
import jwt from "jsonwebtoken";
import { AddressInfo } from "net";
import { Pool } from "pg";
import { createEventsRouter, eventsConfig, _reset } from "../src/operator/events";
import { config } from "../src/core/config";
import { signToken } from "../src/core/jwt";
import { errorHandler } from "../src/core/errors";
import { traceIdMiddleware } from "../src/core/trace";

const id = "00000000-0000-4000-8000-000000000001";
const MACHINE = "00000000-0000-4000-8000-0000000000aa";
const claims = (role: "ADMIN" | "VIEWER") => ({
  sub: id,
  name: "Op",
  email: "o@t.com",
  role,
  tokenVersion: 0,
});
const mkToken = (role: "ADMIN" | "VIEWER" = "ADMIN") => signToken(claims(role));
const foreignToken = () =>
  jwt.sign(claims("ADMIN"), "another-secret-another-secret-123456", {
    algorithm: "HS256",
    expiresIn: 600,
  });

let dbRow: { status: string; token_version: number; role: string };
const db = {
  query: vi.fn(async () => ({ rows: [{ id, ...dbRow }] })),
} as unknown as Pool;

let server: http.Server;
let port: number;
let alerts: Record<string, unknown>[];
let sales: Record<string, unknown>[];
let monitoringDown: boolean;
let salesDown: boolean;
let calls: { url: string; headers: Headers }[];

const alert = (alertId: string, status = "ACTIVE", ack = false) => ({
  id: alertId,
  machineId: MACHINE,
  type: "OFFLINE",
  status,
  openedAt: "2026-12-06T10:00:00Z",
  acknowledgedAt: ack ? "2026-12-06T10:01:00Z" : null,
});

interface Frame {
  event: string;
  data: unknown;
}
interface Stream {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: string;
  frames: Frame[];
  ended: boolean;
  close: () => void;
}

const open = (token?: string): Promise<Stream> =>
  new Promise((resolve, reject) => {
    const req = http.get(
      {
        port,
        host: "127.0.0.1",
        path: "/api/v1/operator/events",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      },
      (res) => {
        const s: Stream = {
          status: res.statusCode ?? 0,
          headers: res.headers,
          body: "",
          frames: [],
          ended: false,
          close: () => req.destroy(),
        };
        res.setEncoding("utf8");
        res.on("data", (chunk: string) => {
          s.body += chunk;
          s.frames = s.body
            .split("\n\n")
            .map((block) => {
              const ev = /^event: (.*)$/m.exec(block)?.[1];
              const data = /^data: (.*)$/m.exec(block)?.[1];
              return ev && data ? { event: ev, data: JSON.parse(data) } : null;
            })
            .filter((f): f is Frame => f !== null);
        });
        res.on("end", () => (s.ended = true));
        res.on("close", () => (s.ended = true));
        res.on("error", () => (s.ended = true));
        resolve(s);
      },
    );
    req.on("error", reject);
  });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async (cond: () => boolean, ms = 3000) => {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > ms) throw new Error("timeout waiting for condition");
    await sleep(10);
  }
};
const of = (s: Stream, event: string) => s.frames.filter((f) => f.event === event);
const upstream = (name: string) => calls.filter((c) => c.url.includes(`${name}-`));
const opened: Stream[] = [];
const connect = async (token = mkToken()) => {
  const s = await open(token);
  opened.push(s);
  return s;
};

beforeEach(async () => {
  _reset();
  process.env.EVENTS_POLL_MS = "40";
  process.env.EVENTS_HEARTBEAT_MS = "60";
  process.env.MONITORING_URL = `http://monitoring-${Math.random()}.test`;
  process.env.SALES_URL = `http://sales-${Math.random()}.test`;
  dbRow = { status: "ACTIVE", token_version: 0, role: "ADMIN" };
  alerts = [];
  sales = [];
  monitoringDown = false;
  salesDown = false;
  calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, headers: new Headers(init.headers) });
      if (url.includes("monitoring-")) {
        if (monitoringDown) throw new Error("offline");
        return Response.json({ items: alerts, total: alerts.length, limit: 200, offset: 0 });
      }
      if (salesDown) return new Response("{}", { status: 503 });
      const from = new URL(url).searchParams.get("from");
      const items = from ? sales.filter((sale) => String(sale.occurredAt) >= from) : sales;
      return Response.json({ items, total: items.length, limit: 200, offset: 0 });
    }),
  );
  const app = express();
  app.use(traceIdMiddleware);
  app.use(createEventsRouter(db));
  app.use(errorHandler);
  server = http.createServer(app);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  port = (server.address() as AddressInfo).port;
});

afterEach(async () => {
  opened.splice(0).forEach((s) => s.close());
  server.closeAllConnections();
  await new Promise<void>((r) => server.close(() => r()));
  _reset();
  vi.unstubAllGlobals();
  delete process.env.EVENTS_POLL_MS;
  delete process.env.EVENTS_HEARTBEAT_MS;
});

describe("operator events (SSE)", () => {
  it("defaults: poll 5 s, heartbeat 25 s, max 3 connections", () => {
    delete process.env.EVENTS_POLL_MS;
    delete process.env.EVENTS_HEARTBEAT_MS;
    expect(eventsConfig()).toEqual({ pollMs: 5000, heartbeatMs: 25000, maxConnections: 3 });
  });

  it("opens a text/event-stream with streaming headers", async () => {
    const s = await connect();
    expect(s.status).toBe(200);
    expect(s.headers["content-type"]).toMatch(/^text\/event-stream/);
    expect(s.headers["cache-control"]).toBe("no-cache");
    expect(s.headers["x-accel-buffering"]).toBe("no");
  });

  it("emits alert events only for new or changed alerts (baseline is not flooded)", async () => {
    const A = "10000000-0000-4000-8000-000000000001";
    const B = "10000000-0000-4000-8000-000000000002";
    alerts = [alert(A)];
    const s = await connect();
    await until(() => upstream("monitoring").length >= 2);
    expect(of(s, "alert")).toHaveLength(0);

    alerts = [alert(B), alert(A)];
    await until(() => of(s, "alert").length >= 1);
    expect(of(s, "alert")[0].data).toEqual({
      alertId: B,
      machineId: MACHINE,
      type: "OFFLINE",
      status: "ACTIVE",
      acknowledged: false,
    });
    await sleep(150);
    expect(of(s, "alert")).toHaveLength(1);

    alerts = [alert(B), alert(A, "ACTIVE", true)];
    await until(() => of(s, "alert").length >= 2);
    expect(of(s, "alert")[1].data).toMatchObject({ alertId: A, acknowledged: true });

    alerts = [alert(B), alert(A, "RESOLVED", true)];
    await until(() => of(s, "alert").length >= 3);
    expect(of(s, "alert")[2].data).toMatchObject({ alertId: A, status: "RESOLVED" });
  });

  it("emits each new sale once and calls services with the gateway token only", async () => {
    const S = "20000000-0000-4000-8000-000000000001";
    const s = await connect();
    await until(() => upstream("sales").length >= 1);
    sales = [
      {
        saleId: S,
        machineId: MACHINE,
        slotId: "A1",
        occurredAt: "2999-01-01T00:00:00Z",
        receivedAt: new Date().toISOString(),
        quantity: 1,
      },
    ];
    await until(() => of(s, "sale").length >= 1);
    await sleep(150);
    expect(of(s, "sale")).toEqual([
      {
        event: "sale",
        data: { saleId: S, machineId: MACHINE, occurredAt: "2999-01-01T00:00:00Z" },
      },
    ]);
    for (const c of calls) {
      expect(c.headers.get("x-service-token")).toBe("test-gateway-token");
      expect(c.headers.get("x-trace-id")).toBeTruthy();
      expect(c.headers.get("x-operator-id")).toBeNull();
      expect(c.headers.get("authorization")).toBeNull();
    }
    expect(upstream("monitoring")[0].url).toContain("/v1/alerts?limit=200");
    expect(upstream("sales")[0].url).toContain("/v1/sales?limit=200");
  });

  it("emits newly received sales whose occurrence precedes the stream", async () => {
    const s = await connect();
    await until(() => upstream("sales").length >= 1);
    const saleId = "20000000-0000-4000-8000-000000000002";
    const occurredAt = "2026-01-01T00:00:00Z";
    sales = [{ saleId, machineId: MACHINE, occurredAt, receivedAt: new Date().toISOString() }];
    await until(() => of(s, "sale").length === 1);
    expect(of(s, "sale")[0].data).toEqual({ saleId, machineId: MACHINE, occurredAt });
  });

  it("sends heartbeat events", async () => {
    const s = await connect();
    await until(() => of(s, "heartbeat").length >= 2);
  });

  it("makes no upstream calls without clients, and stops after the last one leaves", async () => {
    await sleep(150);
    expect(calls).toHaveLength(0);
    const s = await connect();
    await until(() => calls.length >= 2);
    s.close();
    await sleep(100);
    const n = calls.length;
    await sleep(200);
    expect(calls.length).toBe(n);
  });

  it("limits an operator to 3 connections (429) and frees the slot on close", async () => {
    const a = await connect();
    await connect();
    await connect();
    const fourth = await open(mkToken());
    expect(fourth.status).toBe(429);
    expect(JSON.parse(fourth.body)).toMatchObject({ code: "TOO_MANY_CONNECTIONS" });
    expect(JSON.parse(fourth.body).traceId).toBeTruthy();
    a.close();
    let again: Stream | undefined;
    for (let i = 0; i < 50 && again?.status !== 200; i++) {
      await sleep(20);
      again = await open(mkToken());
      if (again.status === 200) opened.push(again);
    }
    expect(again?.status).toBe(200);
  });

  it("rejects a missing or wrongly signed token with 401 and no stream", async () => {
    const none = await open();
    expect(none.status).toBe(401);
    const bad = await open(foreignToken());
    expect(bad.status).toBe(401);
    expect(bad.headers["content-type"]).toMatch(/json/);
    await sleep(100);
    expect(calls).toHaveLength(0);
  });

  it("admits a VIEWER", async () => {
    dbRow.role = "VIEWER";
    const s = await connect(mkToken("VIEWER"));
    expect(s.status).toBe(200);
  });

  it("ends the stream when the token is revoked", async () => {
    const s = await connect();
    expect(s.ended).toBe(false);
    dbRow.token_version = 1;
    await until(() => s.ended);
  });

  it("ends the stream when the token expires", async () => {
    const token = jwt.sign(claims("ADMIN"), config.jwtSecret, {
      algorithm: "HS256",
      expiresIn: 2,
    });
    const stream = await connect(token);
    expect(stream.status).toBe(200);
    await until(() => stream.ended);
  });

  it("reports degraded services and keeps polling", async () => {
    monitoringDown = true;
    salesDown = true;
    const s = await connect();
    await until(() => of(s, "degraded").length >= 2);
    const services = of(s, "degraded").map((f) => (f.data as { service: string }).service);
    expect(services).toContain("monitoring");
    expect(services).toContain("sales");
    monitoringDown = false;
    salesDown = false;
    await until(() => upstream("monitoring").length >= 4);
    alerts = [alert("10000000-0000-4000-8000-000000000009")];
    await until(() => of(s, "alert").length >= 1);
  });
});
