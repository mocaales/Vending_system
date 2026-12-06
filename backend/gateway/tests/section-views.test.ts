import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import supertest from "supertest";
import { Pool } from "pg";
import { createOperatorRouter } from "../src/operator/router";
import { signToken } from "../src/core/jwt";
import { cacheKey, remember, recall, _clear } from "../src/operator/sectionCache";
import { errorHandler } from "../src/core/errors";

const id = "00000000-0000-4000-8000-000000000001";
const token = signToken({
  sub: id,
  name: "Op",
  email: "op@test.com",
  role: "ADMIN",
  tokenVersion: 0,
});
const db = {
  query: vi.fn(async () => ({ rows: [{ id, status: "ACTIVE", token_version: 0, role: "ADMIN" }] })),
} as unknown as Pool;
const app = express();
app.use(createOperatorRouter(db));
app.use(errorHandler);
const overview = () =>
  supertest(app)
    .get(`/api/v1/operator/machines/${id}/overview`)
    .set("Authorization", `Bearer ${token}`);
const dashboard = (bearer = token) =>
  supertest(app).get("/api/v1/operator/dashboard").set("Authorization", `Bearer ${bearer}`);
let fail = false;
let missing = false;
let calls: { url: string; headers: Headers }[];
beforeEach(() => {
  _clear();
  calls = [];
  fail = false;
  missing = false;
  process.env.VIEW_STALE_MAX_SECONDS = "300";
  // A distinct service origin isolates these tests and prevents accidental real calls.
  process.env.MACHINE_URL = `http://machine-${Math.random()}.test`;
  process.env.MONITORING_URL = `http://monitoring-${Math.random()}.test`;
  process.env.INVENTORY_URL = `http://inventory-${Math.random()}.test`;
  process.env.SALES_URL = `http://sales-${Math.random()}.test`;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, headers: new Headers(init.headers) });
      if (missing && new URL(url).pathname === `/v1/machines/${id}`)
        return new Response("{}", { status: 404 });
      if (fail) throw new Error("offline");
      return Response.json({ items: [], total: 0 });
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("composed view contract", () => {
  it("forwards operator identity and unchanged bearer on all nine upstream calls", async () => {
    const res = await overview();
    await dashboard();
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(
      ["machine", "monitoring", "measurements", "thresholds", "alarms", "inventory"].sort(),
    );
    expect(calls).toHaveLength(9);
    for (const call of calls) {
      expect(call.headers.get("x-operator-id")).toBe(id);
      expect(call.headers.get("authorization")).toBe(`Bearer ${token}`);
      expect(call.headers.get("x-service-token")).toBeTruthy();
    }
    const measurements = new URL(calls.find((c) => c.url.includes("/measurements/"))!.url);
    expect(measurements.searchParams.get("limit")).toBe("200");
    expect(
      Date.parse(measurements.searchParams.get("to")!) -
        Date.parse(measurements.searchParams.get("from")!),
    ).toBe(3600000);
  });
  it("returns partial 200 on machine network failure and genuine 404 on missing machine", async () => {
    fail = true;
    const res = await overview();
    expect(res.status).toBe(200);
    expect(res.body.machine).toMatchObject({ status: "UNAVAILABLE", data: null });
    fail = false;
    await overview();
    missing = true;
    expect((await overview()).status).toBe(404);
  });
  it("uses the original data and timestamp during outage then expires", async () => {
    const first = await overview();
    fail = true;
    const second = await overview();
    expect(second.body.inventory).toEqual({ ...first.body.inventory, status: "STALE" });
    expect(second.body.measurements).toEqual({ ...first.body.measurements, status: "STALE" });
    process.env.VIEW_STALE_MAX_SECONDS = "0";
    expect((await overview()).body.inventory).toMatchObject({ status: "UNAVAILABLE", data: null });
  });
  it("falls back only to successful objects when upstream returns errors or malformed data", async () => {
    const first = await overview();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { status: 403 })),
    );
    expect((await overview()).body.thresholds).toEqual({
      ...first.body.thresholds,
      status: "STALE",
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json([1, 2])),
    );
    expect((await overview()).body.inventory).toEqual({ ...first.body.inventory, status: "STALE" });
    process.env.VIEW_STALE_MAX_SECONDS = "0";
    expect((await overview()).body.inventory).toMatchObject({ status: "UNAVAILABLE", data: null });
  });
  it("does not share cache between authenticated operators", async () => {
    await overview();
    fail = true;
    const other = "00000000-0000-4000-8000-000000000002";
    const otherToken = signToken({
      sub: other,
      name: "Other",
      email: "other@test.com",
      role: "ADMIN",
      tokenVersion: 0,
    });
    const res = await supertest(app)
      .get(`/api/v1/operator/machines/${id}/overview`)
      .set("Authorization", `Bearer ${otherToken}`);
    expect(res.body.inventory).toMatchObject({ status: "UNAVAILABLE", data: null });
  });
  it("retains dashboard alarms only within the same UTC sales day", async () => {
    const now = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(now);
    const first = await dashboard();
    fail = true;
    expect((await dashboard()).body.alarms).toEqual({ ...first.body.alarms, status: "STALE" });
    process.env.VIEW_STALE_MAX_SECONDS = "172800";
    vi.mocked(Date.now).mockReturnValue(now + 86400000);
    expect(
      (
        await dashboard(
          signToken({ sub: id, name: "Op", email: "op@test.com", role: "ADMIN", tokenVersion: 0 }),
        )
      ).body.sales,
    ).toMatchObject({ status: "UNAVAILABLE", data: null });
  });
});

describe("section cache scope and bound", () => {
  it("retains semantic filters, upstream, machine, user and sales dates", () => {
    const base = "http://monitoring.test/v1/measurements/a?limit=200&from=old&to=old";
    expect(cacheKey(id, base)).toBe(cacheKey(id, base.replaceAll("old", "new")));
    for (const changed of [
      base.replace("200", "100"),
      base.replace("/a?", "/b?"),
      base.replace("monitoring.test", "other.test"),
      base + "&type=TEMP",
    ]) {
      expect(cacheKey(id, changed)).not.toBe(cacheKey(id, base));
    }
    expect(cacheKey("other", base)).not.toBe(cacheKey(id, base));
    expect(cacheKey(id, "http://sales.test/v1/sales/stats?from=day1&to=day2")).not.toBe(
      cacheKey(id, "http://sales.test/v1/sales/stats?from=day2&to=day3"),
    );
  });
  it("evicts the oldest of at most 500 entries and expires by configured age", () => {
    for (let i = 0; i < 501; i++) remember(String(i), { i }, "timestamp");
    expect(recall("0")).toBeNull();
    expect(recall("500")?.data).toEqual({ i: 500 });
    const now = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(now + 300000);
    expect(recall("500")).toBeNull();
  });
});
