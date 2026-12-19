import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import supertest from "supertest";
import { Pool } from "pg";
import { StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { buildApp, DEFAULT_SERVICES, startContainer } from "./helpers";
import { createApp } from "../src/app";

let container: StartedPostgreSqlContainer;
let db: Pool;

beforeAll(async () => {
  const ctx = await startContainer();
  container = ctx.container;
  db = ctx.db;
});

afterAll(async () => {
  await db.end();
  await container.stop();
});

beforeEach(async () => {
  await db.query("TRUNCATE heartbeat RESTART IDENTITY");
});

const requestAt = (now: Date) =>
  supertest(
    createApp({
      db,
      heartbeatApiKey: "irrelevant",
      expectedServices: DEFAULT_SERVICES,
      downAfterSeconds: 90,
      corsOrigins: ["http://localhost:5173"],
      now: () => now,
    }),
  );

const insert = async (
  ime: string,
  status: "UP" | "DOWN",
  ms: number,
  prejetOb: Date,
): Promise<void> => {
  await db.query(
    `INSERT INTO heartbeat (ime_storitve, status, odzivni_cas_ms, prejet_ob)
     VALUES ($1, $2, $3, $4)`,
    [ime, status, ms, prejetOb],
  );
};

describe("GET /status", () => {
  it("brez javljanj: vseh 7 pricakovanih storitev, vse DOWN, zadnjiHeartbeat null", async () => {
    const now = new Date("2026-12-19T12:00:00Z");
    const res = await requestAt(now).get("/status");
    expect(res.status).toBe(200);
    expect(res.body.pragSekund).toBe(90);
    expect(res.body.storitve).toHaveLength(7);
    for (const s of res.body.storitve) {
      expect(s.status).toBe("DOWN");
      expect(s.zadnjiHeartbeat).toBeNull();
      expect(s.odzivniCasMs).toBeNull();
    }
    const imena = res.body.storitve.map((s: { imeStoritve: string }) => s.imeStoritve);
    expect(imena).toEqual([...imena].sort());
  });

  it("90 s po zadnjem UP: se vedno UP; po vec kot 90 s: DOWN", async () => {
    const now = new Date("2026-12-19T12:00:00Z");
    // tocno 90 s nazaj
    await insert("gateway", "UP", 10, new Date(now.getTime() - 90_000));
    let res = await requestAt(now).get("/status");
    let gw = res.body.storitve.find((s: { imeStoritve: string }) => s.imeStoritve === "gateway");
    expect(gw.status).toBe("UP");

    // 91 s nazaj
    await db.query("TRUNCATE heartbeat RESTART IDENTITY");
    await insert("gateway", "UP", 10, new Date(now.getTime() - 91_000));
    res = await requestAt(now).get("/status");
    gw = res.body.storitve.find((s: { imeStoritve: string }) => s.imeStoritve === "gateway");
    expect(gw.status).toBe("DOWN");
  });

  it("zadnji javljeni DOWN: takoj DOWN, tudi ce je svez", async () => {
    const now = new Date("2026-12-19T12:00:00Z");
    await insert("gateway", "DOWN", 5, new Date(now.getTime() - 1_000));
    const res = await requestAt(now).get("/status");
    const gw = res.body.storitve.find((s: { imeStoritve: string }) => s.imeStoritve === "gateway");
    expect(gw.status).toBe("DOWN");
  });

  it("nov UP heartbeat storitev spet oznaci kot UP", async () => {
    const now = new Date("2026-12-19T12:00:00Z");
    await insert("gateway", "DOWN", 5, new Date(now.getTime() - 5000));
    await insert("gateway", "UP", 15, new Date(now.getTime() - 1000));
    const res = await requestAt(now).get("/status");
    const gw = res.body.storitve.find((s: { imeStoritve: string }) => s.imeStoritve === "gateway");
    expect(gw.status).toBe("UP");
    expect(gw.odzivniCasMs).toBe(15);
  });

  it("vkljuci tudi storitev, ki ni med pricakovanimi", async () => {
    const now = new Date("2026-12-19T12:00:00Z");
    await insert("extra-service", "UP", 1, new Date(now.getTime() - 1000));
    const res = await requestAt(now).get("/status");
    const imena = res.body.storitve.map((s: { imeStoritve: string }) => s.imeStoritve);
    expect(imena).toContain("extra-service");
    expect(imena).toHaveLength(8);
  });
});

describe("GET /status/{imeStoritve}", () => {
  it("vrne podrobnosti za pricakovano storitev brez zapisov (DOWN, null)", async () => {
    const now = new Date("2026-12-19T12:00:00Z");
    const res = await requestAt(now).get("/status/gateway");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      imeStoritve: "gateway",
      status: "DOWN",
      zadnjiHeartbeat: null,
      odzivniCasMs: null,
      zadnjiJavljeniStatus: null,
      starostSekund: null,
      pragSekund: 90,
    });
  });

  it("404 SERVICE_NOT_FOUND za neznano ime brez javljanj", async () => {
    const now = new Date("2026-12-19T12:00:00Z");
    const res = await requestAt(now).get("/status/neznana-storitev");
    expect(res.status).toBe(404);
    expect(res.body.code).toBe("SERVICE_NOT_FOUND");
  });

  it("vrne starostSekund in zadnjiJavljeniStatus", async () => {
    const now = new Date("2026-12-19T12:00:10Z");
    await insert("gateway", "UP", 7, new Date("2026-12-19T12:00:00Z"));
    const res = await requestAt(now).get("/status/gateway");
    expect(res.body.status).toBe("UP");
    expect(res.body.zadnjiJavljeniStatus).toBe("UP");
    expect(res.body.starostSekund).toBe(10);
  });
});

describe("GET /heartbeats/{imeStoritve}", () => {
  it("prazen seznam za pricakovano storitev brez zapisov", async () => {
    const res = await supertest(buildApp({ db })).get("/heartbeats/gateway");
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([]);
    expect(res.body.total).toBe(0);
  });

  it("vrne zgodovino, najnovejsi najprej", async () => {
    await insert("gateway", "UP", 1, new Date("2026-12-19T10:00:00Z"));
    await insert("gateway", "UP", 2, new Date("2026-12-19T11:00:00Z"));
    await insert("gateway", "UP", 3, new Date("2026-12-19T12:00:00Z"));
    const res = await supertest(buildApp({ db })).get("/heartbeats/gateway");
    expect(res.status).toBe(200);
    expect(res.body.items.map((i: { odzivniCasMs: number }) => i.odzivniCasMs)).toEqual([3, 2, 1]);
    expect(res.body.total).toBe(3);
  });

  it("422 ko je limit 0", async () => {
    const res = await supertest(buildApp({ db })).get("/heartbeats/gateway?limit=0");
    expect(res.status).toBe(422);
  });

  it("422 ko je limit 1001", async () => {
    const res = await supertest(buildApp({ db })).get("/heartbeats/gateway?limit=1001");
    expect(res.status).toBe(422);
  });

  it("404 za neznano ime brez zapisov", async () => {
    const res = await supertest(buildApp({ db })).get("/heartbeats/neznana");
    expect(res.status).toBe(404);
    expect(res.body.code).toBe("SERVICE_NOT_FOUND");
  });

  it("offset dela", async () => {
    await insert("gateway", "UP", 1, new Date("2026-12-19T10:00:00Z"));
    await insert("gateway", "UP", 2, new Date("2026-12-19T11:00:00Z"));
    await insert("gateway", "UP", 3, new Date("2026-12-19T12:00:00Z"));
    const res = await supertest(buildApp({ db })).get("/heartbeats/gateway?limit=1&offset=1");
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].odzivniCasMs).toBe(2);
    expect(res.body.total).toBe(3);
  });
});
