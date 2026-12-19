import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { Pool } from "pg";
import { StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { startContainer } from "./helpers";
import { pruneOlderThan } from "../src/heartbeat/repository";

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

describe("pruneOlderThan", () => {
  it("odstrani zapise, starejse od HISTORY_DAYS", async () => {
    await db.query(
      `INSERT INTO heartbeat (ime_storitve, status, odzivni_cas_ms, prejet_ob)
       VALUES ('gateway', 'UP', 1, now() - interval '10 days'),
              ('gateway', 'UP', 2, now() - interval '3 days'),
              ('gateway', 'UP', 3, now())`,
    );
    const deleted = await pruneOlderThan(db, 7);
    expect(deleted).toBe(1);
    const { rows } = await db.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM heartbeat`,
    );
    expect(Number(rows[0].count)).toBe(2);
  });
});
