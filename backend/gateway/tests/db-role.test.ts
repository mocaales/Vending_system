// Runtime database role (#163): the gateway reads and writes rows, but cannot change the schema.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import supertest from "supertest";
import { PostgreSqlContainer, StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { Pool } from "pg";
import bcrypt from "bcrypt";
import { createPool } from "../src/core/db";
import { createApp } from "../src/app";
import { runMigrations } from "../src/core/migrate";

let container: StartedPostgreSqlContainer;
let ownerUrl: string;
let appUrl: string;
let owner: Pool;
let db: Pool;

beforeAll(async () => {
  container = await new PostgreSqlContainer("postgres:17-alpine").start();
  ownerUrl = container.getConnectionUri();
  const url = new URL(ownerUrl);
  url.username = "gateway_app";
  url.password = "app-password";
  appUrl = url.toString();

  await runMigrations(ownerUrl, appUrl);
  owner = createPool(ownerUrl);
  db = createPool(appUrl);
});

afterAll(async () => {
  await db.end();
  await owner.end();
  await container.stop();
});

describe("runtime database role", () => {
  it("runs as gateway_app", async () => {
    const { rows } = await db.query("SELECT current_user");
    expect(rows[0].current_user).toBe("gateway_app");
  });

  it.each([
    "DROP TABLE operators",
    "ALTER TABLE operators ADD COLUMN x int",
    "TRUNCATE operators",
    "CREATE TABLE x (id int)",
    "DELETE FROM pgmigrations",
  ])("cannot run %s", async (sql) => {
    await expect(db.query(sql)).rejects.toThrow(/permission denied|must be owner/);
  });

  it("allows login and operator management", async () => {
    const hash = await bcrypt.hash("admin-password-123", 4);
    await owner.query(
      "INSERT INTO operators (email, name, password_hash, role) VALUES ($1, $2, $3, 'ADMIN')",
      ["admin@test.com", "Admin", hash],
    );
    const request = supertest(createApp(db));

    const login = await request
      .post("/api/v1/auth/login")
      .send({ email: "admin@test.com", password: "admin-password-123" });
    expect(login.status).toBe(200);

    const created = await request
      .post("/api/v1/operators")
      .set("Authorization", `Bearer ${login.body.accessToken}`)
      .send({ email: "viewer@test.com", name: "Viewer", password: "viewer-password-123" });
    expect(created.status).toBe(201);
  });

  it("runs again on an existing database", async () => {
    await runMigrations(ownerUrl, appUrl);

    const { rows } = await db.query("SELECT count(*)::int AS n FROM operators");
    expect(rows[0].n).toBe(2);
  });
});
