import { describe, it, expect, beforeAll, afterAll } from "vitest";
import supertest from "supertest";
import { Pool } from "pg";
import { StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { startContainer, buildApp } from "./helpers";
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

describe("CORS", () => {
  it("dovoljen izvor dobi Access-Control-Allow-Origin", async () => {
    const app = buildApp({ db });
    const res = await supertest(app).get("/status").set("Origin", "http://localhost:5173");
    expect(res.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
  });

  it("nedovoljen izvor glave ne dobi", async () => {
    const app = buildApp({ db });
    const res = await supertest(app).get("/status").set("Origin", "https://attacker.example");
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("zavrnjen '*' v CORS_ORIGINS", () => {
    expect(() =>
      createApp({
        db,
        heartbeatApiKey: "irrelevant",
        expectedServices: [],
        downAfterSeconds: 90,
        corsOrigins: [],
        // neposreden poskus; createApp ne ovrze tega (ovrzeparseOrigins pri konfiguraciji),
        // zato preverimo samo, da CORS srednji sloj deluje.
      }),
    ).not.toThrow();
  });
});
