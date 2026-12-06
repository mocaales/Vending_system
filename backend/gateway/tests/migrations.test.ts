import { describe, it, expect, beforeAll, afterAll } from "vitest";
import path from "path";
import migrate from "node-pg-migrate";
import { PostgreSqlContainer, StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { Pool } from "pg";

let container: StartedPostgreSqlContainer;
let db: Pool;

const run = (count?: number) =>
  migrate({
    databaseUrl: container.getConnectionUri(),
    migrationsTable: "pgmigrations",
    dir: path.join(__dirname, "..", "migrations"),
    direction: "up",
    count,
    log: () => undefined,
  });

beforeAll(async () => {
  container = await new PostgreSqlContainer("postgres:17-alpine").start();
  db = new Pool({ connectionString: container.getConnectionUri() });
});

afterAll(async () => {
  await db.end();
  await container.stop();
});

describe("migration 003_operator_status_deactivated", () => {
  it("converts an INACTIVE operator to DEACTIVATED", async () => {
    await run(2);
    await db.query(
      `INSERT INTO operators (email, name, password_hash, status, deactivated_at)
       VALUES ('old@test.com', 'Old', 'x', 'INACTIVE', now())`,
    );
    await run(1);
    const { rows } = await db.query("SELECT status FROM operators WHERE email = 'old@test.com'");
    expect(rows[0].status).toBe("DEACTIVATED");
  });
});

describe("migration 004_operator_role", () => {
  it("makes existing operators ADMIN and new operators VIEWER by default", async () => {
    await db.query(
      "INSERT INTO operators (email, name, password_hash) VALUES ('existing@test.com', 'E', 'x')",
    );
    await run();
    await db.query(
      "INSERT INTO operators (email, name, password_hash) VALUES ('later@test.com', 'L', 'x')",
    );
    const { rows } = await db.query("SELECT email, role FROM operators ORDER BY email");
    expect(rows).toEqual([
      { email: "existing@test.com", role: "ADMIN" },
      { email: "later@test.com", role: "VIEWER" },
      { email: "old@test.com", role: "ADMIN" },
    ]);
  });

  it("rejects an unknown role", async () => {
    await expect(
      db.query(
        "INSERT INTO operators (email, name, password_hash, role) VALUES ('r@test.com', 'R', 'x', 'ROOT')",
      ),
    ).rejects.toThrow();
  });
});
