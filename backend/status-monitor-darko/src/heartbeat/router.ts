import { Router, Request, Response, NextFunction } from "express";
import { Pool } from "pg";
import { ApiError } from "../core/errors";
import {
  insertHeartbeat,
  listHeartbeats,
  selectLatestForService,
  selectLatestPerService,
} from "./repository";
import { buildStatusDetail, buildStatusList } from "./service";

interface Deps {
  db: Pool;
  expectedServices: string[];
  downAfterSeconds: number;
  now: () => Date;
}

const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction): void => {
    void fn(req, res, next).catch(next);
  };

export const createHeartbeatRouter = (deps: Deps): Router => {
  const { db, expectedServices, downAfterSeconds, now } = deps;
  const r = Router();

  r.post(
    "/heartbeats",
    asyncHandler(async (req, res) => {
      const { imeStoritve, status, odzivniCasMs } = req.body as {
        imeStoritve: string;
        status: "UP" | "DOWN";
        odzivniCasMs: number;
      };
      const row = await insertHeartbeat(db, { imeStoritve, status, odzivniCasMs });
      res.status(201).json(row);
    }),
  );

  r.get(
    "/status",
    asyncHandler(async (_req, res) => {
      const latest = await selectLatestPerService(db);
      const body = await buildStatusList(latest, expectedServices, now(), downAfterSeconds);
      res.json(body);
    }),
  );

  r.get(
    "/status/:imeStoritve",
    asyncHandler(async (req, res) => {
      const ime = req.params.imeStoritve;
      const latest = await selectLatestForService(db, ime);
      const isExpected = expectedServices.includes(ime);
      if (!latest && !isExpected) {
        throw new ApiError(404, "SERVICE_NOT_FOUND", `Unknown service: ${ime}`);
      }
      res.json(buildStatusDetail(ime, latest, now(), downAfterSeconds));
    }),
  );

  r.get(
    "/heartbeats/:imeStoritve",
    asyncHandler(async (req, res) => {
      const ime = req.params.imeStoritve;
      const limit = req.query.limit !== undefined ? Number(req.query.limit) : 100;
      const offset = req.query.offset !== undefined ? Number(req.query.offset) : 0;
      const hasAny = (await selectLatestForService(db, ime)) !== null;
      const isExpected = expectedServices.includes(ime);
      if (!hasAny && !isExpected) {
        throw new ApiError(404, "SERVICE_NOT_FOUND", `Unknown service: ${ime}`);
      }
      const page = await listHeartbeats(db, ime, limit, offset);
      res.json({ items: page.items, total: page.total, limit, offset });
    }),
  );

  return r;
};
