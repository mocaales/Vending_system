import { Router } from "express";
import { Pool } from "pg";
import { ApiError } from "./errors";

export const createHealthRouter = (db: Pool): Router => {
  const r = Router();

  r.get("/health/live", (_req, res) => {
    res.json({ status: "ok" });
  });

  r.get("/health/ready", (_req, res, next) => {
    void (async () => {
      try {
        await db.query("SELECT 1");
        res.json({ status: "ok" });
      } catch (err) {
        next(
          err instanceof Error
            ? new ApiError(503, "DEPENDENCY_UNAVAILABLE", "Monitor database unavailable")
            : err,
        );
      }
    })();
  });

  return r;
};
