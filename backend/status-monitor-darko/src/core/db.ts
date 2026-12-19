import { Pool } from "pg";

export const createPool = (connectionString: string): Pool => {
  const pool = new Pool({ connectionString, max: 5, connectionTimeoutMillis: 5000 });
  // Oblak (Neon) ob mirovanju zaspi in prekine povezave. 'error' na Pool prestreze
  // napake na prostih povezavah, da proces ne pade (podobno #213 v gatewayu).
  pool.on("error", (err) => {
    console.error("[db] idle client error:", err.message);
  });
  return pool;
};
