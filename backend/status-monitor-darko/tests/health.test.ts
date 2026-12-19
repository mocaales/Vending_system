import { describe, it, expect, beforeAll, afterAll } from "vitest";
import supertest from "supertest";
import { Pool } from "pg";
import { StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { buildApp, startContainer } from "./helpers";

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

describe("health", () => {
  it("GET /health/live vrne 200 ok", async () => {
    const res = await request.get("/health/live");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });

  it("GET /health/ready vrne 200 ko baza dela", async () => {
    const res = await request.get("/health/ready");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });
});
