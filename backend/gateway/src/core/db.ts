import { Pool, PoolClient } from "pg";

export const createPool = (connectionString: string): Pool => {
  const pool = new Pool({ connectionString, max: 5, connectionTimeoutMillis: 5000 });
  pool.on("error", (err) => console.error("[db] idle client error:", err.message));
  return pool;
};

/** Runs fn in one transaction on one connection; rolls back on any error. */
export const withTransaction = async <T>(
  db: Pool,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> => {
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
};
