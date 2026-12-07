import { Request, Response, NextFunction, RequestHandler } from "express";
import { Pool } from "pg";
import { operatorPayload } from "../core/jwt";

const READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Audit trail (#158): after every non-GET request of an authenticated operator, records who did
 * what and the outcome. Written after the response, so a failed write never breaks the request.
 * Bodies, headers and the query string are never stored.
 */
export const recordAudit =
  (db: Pool): RequestHandler =>
  (req: Request, res: Response, next: NextFunction) => {
    if (READ_METHODS.has(req.method)) return next();

    res.on("finish", () => {
      const operator = operatorPayload(res);
      if (!operator) return; // no authenticated operator (login, device, public): nothing to record
      db.query(
        `INSERT INTO audit_events
           (occurred_at, operator_id, operator_email, method, path, status_code, trace_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          new Date(),
          operator.sub,
          operator.email,
          req.method,
          req.originalUrl.split("?")[0],
          res.statusCode,
          res.getHeader("X-Trace-Id") ?? null,
        ],
      ).catch((err: Error) => console.error("[audit] write failed:", err.message));
    });
    next();
  };
