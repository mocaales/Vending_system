import { Router, Request, Response } from "express";
import { Pool } from "pg";
import { requireAdmin } from "../core/jwt";
import { asyncHandler } from "../core/asyncHandler";

interface AuditRow {
  id: string;
  occurred_at: Date;
  operator_id: string;
  operator_email: string;
  method: string;
  path: string;
  status_code: number;
  trace_id: string | null;
}

const toAuditEvent = (row: AuditRow) => ({
  id: row.id,
  occurredAt: row.occurred_at.toISOString(),
  operatorId: row.operator_id,
  operatorEmail: row.operator_email,
  method: row.method,
  path: row.path,
  statusCode: row.status_code,
  traceId: row.trace_id,
});

/** GET /api/v1/audit (#158): operator actions, newest first; ADMIN only. */
export const createAuditRouter = (db: Pool): Router => {
  const router = Router();

  router.get(
    "/api/v1/audit",
    requireAdmin(db),
    asyncHandler(async (req: Request, res: Response) => {
      // types and limits are checked by the OpenAPI validator
      const query = req.query as Record<string, string | undefined>;
      const limit = Number(query.limit ?? 50);
      const offset = Number(query.offset ?? 0);

      const conditions: string[] = [];
      const params: unknown[] = [];
      const where = (sql: string, value: unknown) => {
        params.push(value);
        conditions.push(sql.replace("?", `$${params.length}`));
      };
      if (query.operatorId) where("operator_id = ?", query.operatorId);
      if (query.from) where("occurred_at >= ?", query.from); // from is included
      if (query.to) where("occurred_at < ?", query.to); // to is not
      const filter = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

      const { rows } = await db.query<AuditRow>(
        `SELECT id, occurred_at, operator_id, operator_email, method, path, status_code, trace_id
         FROM audit_events ${filter} ORDER BY occurred_at DESC, id DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset],
      );
      const { rows: count } = await db.query(
        `SELECT COUNT(*)::int AS total FROM audit_events ${filter}`,
        params,
      );
      res.json({ items: rows.map(toAuditEvent), total: count[0].total, limit, offset });
    }),
  );

  return router;
};
