import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import supertest from "supertest";
import { Pool } from "pg";
import { StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { buildApp, startContainer, TEST_KEY } from "./helpers";

let container: StartedPostgreSqlContainer;
let db: Pool;
let request: ReturnType<typeof supertest>;

beforeAll(async () => {
  const ctx = await startContainer();
  container = ctx.container;
  db = ctx.db;
  request = supertest(buildApp({ db }));
});

afterAll(async () => {
  await db.end();
  await container.stop();
});

beforeEach(async () => {
  await db.query("TRUNCATE heartbeat RESTART IDENTITY");
});

const good = { imeStoritve: "gateway", status: "UP", odzivniCasMs: 42 };

describe("POST /heartbeats", () => {
  it("201 in vrne HeartbeatOut s prejetOb iz monitorja", async () => {
    const res = await request
      .post("/heartbeats")
      .set("X-Heartbeat-Key", TEST_KEY)
      .set("Content-Type", "application/json")
      .send(good);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      imeStoritve: "gateway",
      status: "UP",
      odzivniCasMs: 42,
    });
    expect(typeof res.body.id).toBe("number");
    expect(typeof res.body.prejetOb).toBe("string");
    expect(res.body.prejetOb).toMatch(/Z$/);
  });

  it("401 brez kljuca", async () => {
    const res = await request.post("/heartbeats").send(good);
    expect(res.status).toBe(401);
    expect(res.body.code).toBe("UNAUTHENTICATED");
  });

  it("401 z napacnim kljucem", async () => {
    const res = await request
      .post("/heartbeats")
      .set("X-Heartbeat-Key", "wrong-key-value-with-matching-len")
      .send(good);
    expect(res.status).toBe(401);
    expect(res.body.code).toBe("UNAUTHENTICATED");
  });

  it("422 ko manjka polje", async () => {
    const res = await request
      .post("/heartbeats")
      .set("X-Heartbeat-Key", TEST_KEY)
      .send({ imeStoritve: "gateway", status: "UP" });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe("VALIDATION_ERROR");
  });

  it("422 ko je status izven enum", async () => {
    const res = await request
      .post("/heartbeats")
      .set("X-Heartbeat-Key", TEST_KEY)
      .send({ imeStoritve: "gateway", status: "WARN", odzivniCasMs: 1 });
    expect(res.status).toBe(422);
  });

  it("422 ko je imeStoritve z napacnim vzorcem", async () => {
    const res = await request
      .post("/heartbeats")
      .set("X-Heartbeat-Key", TEST_KEY)
      .send({ imeStoritve: "BIG_NAME", status: "UP", odzivniCasMs: 1 });
    expect(res.status).toBe(422);
  });

  it("422 ko je odzivniCasMs predvisok", async () => {
    const res = await request
      .post("/heartbeats")
      .set("X-Heartbeat-Key", TEST_KEY)
      .send({ imeStoritve: "gateway", status: "UP", odzivniCasMs: 600001 });
    expect(res.status).toBe(422);
  });
});
