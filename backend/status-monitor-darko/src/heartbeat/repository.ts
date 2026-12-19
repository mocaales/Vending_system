import { Pool } from "pg";

export interface HeartbeatRow {
  id: string;
  ime_storitve: string;
  status: "UP" | "DOWN";
  odzivni_cas_ms: number;
  prejet_ob: Date;
}

export interface HeartbeatOut {
  id: number;
  imeStoritve: string;
  status: "UP" | "DOWN";
  odzivniCasMs: number;
  prejetOb: string;
}

const toOut = (r: HeartbeatRow): HeartbeatOut => ({
  id: Number(r.id),
  imeStoritve: r.ime_storitve,
  status: r.status,
  odzivniCasMs: r.odzivni_cas_ms,
  prejetOb: r.prejet_ob.toISOString(),
});

export const insertHeartbeat = async (
  db: Pool,
  input: { imeStoritve: string; status: "UP" | "DOWN"; odzivniCasMs: number },
): Promise<HeartbeatOut> => {
  const { rows } = await db.query<HeartbeatRow>(
    `INSERT INTO heartbeat (ime_storitve, status, odzivni_cas_ms)
     VALUES ($1, $2, $3)
     RETURNING id, ime_storitve, status, odzivni_cas_ms, prejet_ob`,
    [input.imeStoritve, input.status, input.odzivniCasMs],
  );
  return toOut(rows[0]);
};

export interface LatestRow {
  ime_storitve: string;
  status: "UP" | "DOWN";
  odzivni_cas_ms: number;
  prejet_ob: Date;
}

/**
 * Trenutno stanje za vsako storitev, ki je kdaj poslala heartbeat.
 * Ena poizvedba (DISTINCT ON), razvrsceno po imenu.
 */
export const selectLatestPerService = async (db: Pool): Promise<LatestRow[]> => {
  const { rows } = await db.query<LatestRow>(
    `SELECT DISTINCT ON (ime_storitve)
            ime_storitve, status, odzivni_cas_ms, prejet_ob
       FROM heartbeat
      ORDER BY ime_storitve, prejet_ob DESC`,
  );
  return rows;
};

export const selectLatestForService = async (db: Pool, ime: string): Promise<LatestRow | null> => {
  const { rows } = await db.query<LatestRow>(
    `SELECT ime_storitve, status, odzivni_cas_ms, prejet_ob
       FROM heartbeat
      WHERE ime_storitve = $1
      ORDER BY prejet_ob DESC
      LIMIT 1`,
    [ime],
  );
  return rows[0] ?? null;
};

export const listHeartbeats = async (
  db: Pool,
  ime: string,
  limit: number,
  offset: number,
): Promise<{ items: HeartbeatOut[]; total: number }> => {
  const [items, total] = await Promise.all([
    db
      .query<HeartbeatRow>(
        `SELECT id, ime_storitve, status, odzivni_cas_ms, prejet_ob
           FROM heartbeat
          WHERE ime_storitve = $1
          ORDER BY prejet_ob DESC, id DESC
          LIMIT $2 OFFSET $3`,
        [ime, limit, offset],
      )
      .then((r) => r.rows.map(toOut)),
    db
      .query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM heartbeat WHERE ime_storitve = $1`,
        [ime],
      )
      .then((r) => Number(r.rows[0].count)),
  ]);
  return { items, total };
};

export const pruneOlderThan = async (db: Pool, days: number): Promise<number> => {
  const { rowCount } = await db.query(
    `DELETE FROM heartbeat WHERE prejet_ob < now() - ($1 || ' days')::interval`,
    [String(days)],
  );
  return rowCount ?? 0;
};
