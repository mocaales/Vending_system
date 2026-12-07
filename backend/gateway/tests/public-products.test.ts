// Public product search and "where is this product" (#159).
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import supertest from "supertest";
import express from "express";
import { createServer, Server } from "http";
import { PostgreSqlContainer, StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { Pool } from "pg";
import { createPool } from "../src/core/db";
import { createApp } from "../src/app";
import { migrateTestDb } from "./schema";

let container: StartedPostgreSqlContainer;
let db: Pool;
let request: ReturnType<typeof supertest>;
let mockServer: Server;
let productQuery: Record<string, unknown> = {};

const MILK = "00000000-0000-4000-8000-000000000011";
const INVENTORY_DOWN = "00000000-0000-4000-8000-000000000012";
const M_ACTIVE = "00000000-0000-4000-8000-000000000001";
const M_SERVICE = "00000000-0000-4000-8000-000000000002";
const M_RETIRED = "00000000-0000-4000-8000-000000000003";
const M_EXPIRED = "00000000-0000-4000-8000-000000000004";
const M_EMPTY = "00000000-0000-4000-8000-000000000005";

const machine = (id: string, name: string, status: string) => ({
  id,
  code: name,
  name,
  address: `Ulica ${name}`,
  latitude: 46.5,
  longitude: 15.6,
  status,
  statusReason: null,
  serviceUntil: null,
  slots: [],
});

const slot = (machineId: string, slotCode: string, quantity: number, expiryDate: string) => ({
  machineId,
  slot: slotCode,
  productId: MILK,
  batchCode: "L1",
  expiryDate,
  quantity,
  lowStockThreshold: 2,
});

beforeAll(async () => {
  const mock = express();
  mock.get("/v1/products", (req, res) => {
    productQuery = req.query;
    res.json({
      items: [
        {
          id: MILK,
          name: "Mleko 1 l",
          categoryId: "00000000-0000-4000-8000-000000000099",
          categoryName: "Mleko",
          referencePrice: "1.20",
          currency: "EUR",
          status: "ACTIVE",
        },
      ],
      total: 1,
      limit: 20,
      offset: 0,
    });
  });
  mock.get("/v1/machines", (_req, res) =>
    res.json({
      items: [
        machine(M_ACTIVE, "A", "ACTIVE"),
        machine(M_SERVICE, "B", "SERVICE"),
        machine(M_RETIRED, "C", "RETIRED"),
        machine(M_EXPIRED, "D", "ACTIVE"),
        machine(M_EMPTY, "E", "ACTIVE"),
      ],
      total: 5,
    }),
  );
  mock.get(`/v1/inventory/product/${MILK}`, (_req, res) => {
    const items = [
      slot(M_ACTIVE, "A1", 5, "2099-12-31"),
      slot(M_ACTIVE, "A2", 3, "2099-12-31"), // isti avtomat: v rezultatu enkrat
      slot(M_SERVICE, "A1", 5, "2099-12-31"),
      slot(M_RETIRED, "A1", 5, "2099-12-31"),
      slot(M_EXPIRED, "A1", 5, "2000-01-01"),
      slot(M_EMPTY, "A1", 0, "2099-12-31"),
    ];
    res.json({ items, total: items.length, limit: 200, offset: 0 });
  });
  mock.get(`/v1/inventory/product/${INVENTORY_DOWN}`, (_req, res) =>
    res.status(503).json({ code: "DEPENDENCY_UNAVAILABLE" }),
  );

  mockServer = createServer(mock);
  await new Promise<void>((resolve) => mockServer.listen(0, resolve));
  const url = `http://localhost:${(mockServer.address() as { port: number }).port}`;
  process.env.MACHINE_URL = url;
  process.env.PRODUCT_URL = url;
  process.env.INVENTORY_URL = url;

  container = await new PostgreSqlContainer("postgres:17-alpine").start();
  db = createPool(container.getConnectionUri());
  await migrateTestDb(container.getConnectionUri());
  request = supertest(createApp(db));
});

afterAll(async () => {
  await db.end();
  await container.stop();
  await new Promise((resolve) => mockServer.close(resolve));
});

describe("GET /api/v1/public/products", () => {
  it("returns active products with only public fields", async () => {
    const res = await request.get("/api/v1/public/products?q=mle");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      items: [{ productId: MILK, name: "Mleko 1 l", categoryName: "Mleko" }],
      total: 1,
    });
    expect(productQuery).toMatchObject({ q: "mle", status: "ACTIVE", limit: "20" });
  });

  it("requires no authentication", async () => {
    const res = await request.get("/api/v1/public/products");
    expect(res.status).toBe(200);
  });
});

describe("GET /api/v1/public/products/:id/machines", () => {
  it("lists active machines where the product is in stock and not expired", async () => {
    const res = await request.get(`/api/v1/public/products/${MILK}/machines`);

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("OK");
    expect(res.body.productId).toBe(MILK);
    expect(typeof res.body.asOf).toBe("string");
    // SERVICE, umaknjen, samo potekla serija in prazen predal niso v rezultatu
    expect(res.body.items).toEqual([
      { machineId: M_ACTIVE, name: "A", address: "Ulica A", latitude: 46.5, longitude: 15.6 },
    ]);
  });

  it("does not expose quantities, batches or sales", async () => {
    const res = await request.get(`/api/v1/public/products/${MILK}/machines`);
    const text = JSON.stringify(res.body);

    expect(text).not.toMatch(/quantity|batchCode|expiryDate|sales/);
  });

  it("returns UNAVAILABLE, not an empty list, when Inventory is down", async () => {
    const res = await request.get(`/api/v1/public/products/${INVENTORY_DOWN}/machines`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      productId: INVENTORY_DOWN,
      status: "UNAVAILABLE",
      items: null,
    });
  });

  it("returns 400 for a non-UUID product id", async () => {
    const res = await request.get("/api/v1/public/products/not-a-uuid/machines");
    expect(res.status).toBe(400);
  });
});

describe("rate limit", () => {
  it("applies the public limit (429) to the new routes", async () => {
    let last = 0;
    for (let i = 0; i < 61; i++) last = (await request.get("/api/v1/public/products")).status;

    expect(last).toBe(429);
  });
});
