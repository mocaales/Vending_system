import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import supertest from "supertest";
import express from "express";
import { createServer, Server } from "http";
import { Pool } from "pg";
import { createApp } from "../src/app";
import { _clear } from "../src/public/productNames";

let request: ReturnType<typeof supertest>;
let mockServer: Server;

const M_ID = "00000000-0000-4000-8000-0000000000aa";
const P_OK = "00000000-0000-4000-8000-000000000011";
const P_DOWN = "00000000-0000-4000-8000-000000000012";
let machineQueries: string[] = [];
let productCalls: { id: string; token: unknown }[] = [];

const machine = (i: number, status = "ACTIVE") => ({
  id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
  name: `M${i}`,
  address: "a",
  latitude: 1,
  longitude: 2,
  status,
});

beforeAll(async () => {
  const mock = express();
  mock.get("/v1/machines", (req, res) => {
    machineQueries.push(`limit=${req.query.limit}&offset=${req.query.offset}`);
    const limit = Number(req.query.limit ?? 50);
    const offset = Number(req.query.offset ?? 0);
    const all = Array.from({ length: 450 }, (_v, i) =>
      machine(i + 1, i % 10 === 0 ? "RETIRED" : "ACTIVE"),
    );
    res.json({ items: all.slice(offset, offset + limit), total: 450, limit, offset });
  });
  mock.get(`/v1/machines/${M_ID}`, (_req, res) => res.json(machine(1)));
  mock.get(`/v1/inventory/${M_ID}`, (_req, res) =>
    res.json({
      total: 2,
      items: [
        { slot: "A1", productId: P_OK, expiryDate: null, quantity: 2 },
        { slot: "A2", productId: P_DOWN, expiryDate: null, quantity: 2 },
      ],
    }),
  );
  mock.get("/v1/products/:id", (req, res) => {
    productCalls.push({ id: req.params.id, token: req.headers["x-service-token"] });
    if (req.params.id === P_DOWN) return res.status(500).json({});
    res.json({ id: req.params.id, name: "Mleko", priceEur: "1.00" });
  });
  mockServer = createServer(mock);
  await new Promise<void>((resolve) => mockServer.listen(0, resolve));
  const port = (mockServer.address() as { port: number }).port;
  for (const k of ["MACHINE", "PRODUCT", "INVENTORY"])
    process.env[`${k}_URL`] = `http://localhost:${port}`;
  request = supertest(createApp({} as unknown as Pool));
});

afterAll(async () => {
  await new Promise<void>((resolve) => mockServer.close(() => resolve()));
});

beforeEach(() => {
  _clear();
  machineQueries = [];
  productCalls = [];
});

describe("GET /api/v1/public/machines paging (#123)", () => {
  it("returns all pages without RETIRED machines", async () => {
    const res = await request.get("/api/v1/public/machines");
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(405);
    expect(res.body.total).toBe(405);
    expect(machineQueries).toEqual([
      "limit=200&offset=0",
      "limit=200&offset=200",
      "limit=200&offset=400",
    ]);
  });
});

describe("public availability productName (#123)", () => {
  it("adds productName from Product and null when Product fails; status stays OK", async () => {
    const res = await request.get(`/api/v1/public/machines/${M_ID}/availability`);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("OK");
    expect(res.body.slots).toEqual([
      { slotCode: "A1", productId: P_OK, productName: "Mleko" },
      { slotCode: "A2", productId: P_DOWN, productName: null },
    ]);
    expect(productCalls.every((c) => c.token === "test-gateway-token")).toBe(true);
  });

  it("serves a second request within five minutes from the cache", async () => {
    await request.get(`/api/v1/public/machines/${M_ID}/availability`);
    const before = productCalls.filter((c) => c.id === P_OK).length;
    await request.get(`/api/v1/public/machines/${M_ID}/availability`);
    expect(productCalls.filter((c) => c.id === P_OK).length).toBe(before);
  });
});
