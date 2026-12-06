import bcrypt from "bcrypt";
import { Pool, PoolClient } from "pg";
import { ApiError } from "../core/errors";
import { withTransaction } from "../core/db";
import { OperatorRole } from "../core/jwt";
import { normalizeEmail } from "../core/email";
import { toOperatorOut } from "./mapper";

const BCRYPT_ROUNDS = 12;

interface Operator {
  id: string;
  email: string;
  name: string;
  status: string;
  role: OperatorRole;
  token_version: number;
  created_at: string;
  deactivated_at: string | null;
}

export const listOperators = async (
  db: Pool,
  status: string | undefined,
  limit: number,
  offset: number,
) => {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (status) {
    params.push(status);
    conditions.push(`status = $${params.length}::operator_status`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const { rows: items } = await db.query<Operator>(
    `SELECT id, email, name, status, role, token_version, created_at, deactivated_at
     FROM operators ${where} ORDER BY email ASC, id ASC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset],
  );
  const { rows: countRows } = await db.query(
    `SELECT COUNT(*)::int AS total FROM operators ${where}`,
    params,
  );
  return { items: items.map(toOperatorOut), total: countRows[0].total, limit, offset };
};

export const getOperator = async (db: Pool, id: string) => {
  const { rows } = await db.query<Operator>(
    "SELECT id, email, name, status, role, token_version, created_at, deactivated_at FROM operators WHERE id = $1",
    [id],
  );
  if (!rows[0]) throw new ApiError(404, "OPERATOR_NOT_FOUND", "Operator not found");
  return toOperatorOut(rows[0]);
};

const RETURNING =
  "RETURNING id, email, name, status, role, token_version, created_at, deactivated_at";

const emailTaken = (err: unknown) => (err as { code?: string }).code === "23505";

/**
 * Locks every ACTIVE operator row (in id order, so concurrent callers cannot deadlock) and
 * returns their current roles. Demotion and deactivation decide on this locked snapshot,
 * so two concurrent requests cannot both remove the last active ADMIN or operator.
 */
const lockActiveOperators = async (client: PoolClient) => {
  const { rows } = await client.query<{ id: string; role: OperatorRole }>(
    "SELECT id, role FROM operators WHERE status = 'ACTIVE' ORDER BY id FOR UPDATE",
  );
  return rows;
};

const countAdmins = (rows: { role: OperatorRole }[]) =>
  rows.filter((r) => r.role === "ADMIN").length;

const lastAdmin = () =>
  new ApiError(409, "OPERATOR_LAST_ADMIN", "At least one active ADMIN must remain");

export const createOperator = async (
  db: Pool,
  email: string,
  name: string,
  password: string,
  role: OperatorRole = "VIEWER",
) => {
  const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  try {
    const { rows } = await db.query<Operator>(
      `INSERT INTO operators (email, name, password_hash, role)
       VALUES ($1, $2, $3, $4) ${RETURNING}`,
      [normalizeEmail(email), name, hash, role],
    );
    return toOperatorOut(rows[0]);
  } catch (err) {
    if (emailTaken(err)) throw new ApiError(409, "OPERATOR_EMAIL_TAKEN", "Email already taken");
    throw err;
  }
};

/** role undefined keeps the current role. A role change revokes the operator's tokens. */
export const updateOperator = async (
  db: Pool,
  id: string,
  email: string,
  name: string,
  role?: OperatorRole,
) => {
  try {
    return await withTransaction(db, async (client) => {
      const active = role === undefined ? [] : await lockActiveOperators(client);
      const { rows } = await client.query<Operator>(
        "SELECT id, status, role FROM operators WHERE id = $1 FOR UPDATE",
        [id],
      );
      const current = rows[0];
      if (!current) throw new ApiError(404, "OPERATOR_NOT_FOUND", "Operator not found");

      const roleChanged = role !== undefined && role !== current.role;
      if (
        roleChanged &&
        current.role === "ADMIN" &&
        current.status === "ACTIVE" &&
        countAdmins(active) <= 1
      )
        throw lastAdmin();

      const { rows: updated } = await client.query<Operator>(
        `UPDATE operators SET email = $1, name = $2, role = $3,
         token_version = token_version + $4 WHERE id = $5 ${RETURNING}`,
        [normalizeEmail(email), name, role ?? current.role, roleChanged ? 1 : 0, id],
      );
      return toOperatorOut(updated[0]);
    });
  } catch (err) {
    if (emailTaken(err)) throw new ApiError(409, "OPERATOR_EMAIL_TAKEN", "Email already taken");
    throw err;
  }
};

export const deactivateOperator = async (db: Pool, id: string, callerId: string): Promise<void> => {
  if (id === callerId) throw new ApiError(409, "OPERATOR_IS_SELF", "Cannot deactivate yourself");

  await withTransaction(db, async (client) => {
    const active = await lockActiveOperators(client);
    const { rows } = await client.query<Operator>(
      "SELECT id, status, role FROM operators WHERE id = $1",
      [id],
    );
    const target = rows[0];
    if (!target) throw new ApiError(404, "OPERATOR_NOT_FOUND", "Operator not found");
    if (target.status === "DEACTIVATED") return;

    if (active.length <= 1)
      throw new ApiError(409, "OPERATOR_LAST_ACTIVE", "Cannot deactivate the last active operator");
    if (target.role === "ADMIN" && countAdmins(active) <= 1) throw lastAdmin();

    await client.query(
      `UPDATE operators SET status = 'DEACTIVATED', deactivated_at = now(),
       token_version = token_version + 1 WHERE id = $1`,
      [id],
    );
  });
};

export const resetOperatorPassword = async (
  db: Pool,
  id: string,
  callerId: string,
  newPassword: string,
): Promise<void> => {
  if (id === callerId)
    throw new ApiError(409, "OPERATOR_IS_SELF", "Use /auth/password to change your own password");

  const { rows } = await db.query<Operator>("SELECT id, status FROM operators WHERE id = $1", [id]);
  if (!rows[0]) throw new ApiError(404, "OPERATOR_NOT_FOUND", "Operator not found");
  if (rows[0].status !== "ACTIVE")
    throw new ApiError(409, "INVALID_STATE_TRANSITION", "Operator is not active");

  const hash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  await db.query(
    "UPDATE operators SET password_hash = $1, token_version = token_version + 1 WHERE id = $2",
    [hash, id],
  );
};
