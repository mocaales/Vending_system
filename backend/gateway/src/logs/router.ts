import { Router, Request, Response, NextFunction } from "express";
import { Pool } from "pg";
import { requireOperator } from "../core/jwt";
import { asyncHandler } from "../core/asyncHandler";
import { ApiError } from "../core/errors";
import { config } from "../core/config";
import { relayResponse } from "../core/relay";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const forward = async (
  method: string,
  path: string,
  req: Request,
  res: Response,
  next: NextFunction,
  timeoutMs: number,
): Promise<void> => {
  const traceId = res.getHeader("X-Trace-Id") as string;
  const headers: Record<string, string> = {
    "x-service-token": config.logServiceToken,
    "x-trace-id": traceId,
  };
  const hasBody = method !== "GET" && method !== "DELETE" && req.is("application/json");
  if (hasBody) headers["content-type"] = "application/json";

  // Preslikamo query string (potrebujejo ga GET in DELETE pri log-service).
  const qs = new URLSearchParams(req.query as Record<string, string>).toString();
  const url = `${config.logServiceUrl}${path}${qs ? `?${qs}` : ""}`;

  try {
    const upstream = await fetch(url, {
      method,
      headers,
      body: hasBody ? JSON.stringify(req.body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
    const incomingTrace = upstream.headers.get("x-trace-id");
    if (incomingTrace) res.setHeader("X-Trace-Id", incomingTrace);
    await relayResponse(upstream, res);
  } catch (err) {
    const name = (err as Error).name;
    if (name === "TimeoutError" || name === "AbortError") {
      next(new ApiError(504, "UPSTREAM_TIMEOUT", "Log service timed out"));
    } else {
      next(new ApiError(503, "DEPENDENCY_UNAVAILABLE", "Log service unavailable"));
    }
  }
};

export const createLogsRouter = (db: Pool): Router => {
  const router = Router();
  const admin = requireOperator(db, { adminOnly: true });

  router.post(
    "/api/v1/logs",
    admin,
    asyncHandler(async (req, res, next) => {
      await forward("POST", "/logs", req, res, next, 30_000);
    }),
  );

  router.get(
    "/api/v1/logs/:from/:to",
    admin,
    asyncHandler(async (req, res, next) => {
      const { from, to } = req.params;
      if (!ISO_DATE.test(from) || !ISO_DATE.test(to)) {
        return next(
          new ApiError(422, "VALIDATION_ERROR", "Date must be YYYY-MM-DD", [
            { field: !ISO_DATE.test(from) ? "from" : "to", issue: "format: YYYY-MM-DD" },
          ]),
        );
      }
      // Vzamemo ponovno iz validiranih parametrov, da izločimo kakršno koli obliko s potopnimi segmenti.
      await forward(
        "GET",
        `/logs/${encodeURIComponent(from)}/${encodeURIComponent(to)}`,
        req,
        res,
        next,
        5_000,
      );
    }),
  );

  router.delete(
    "/api/v1/logs",
    admin,
    asyncHandler(async (req, res, next) => {
      await forward("DELETE", "/logs", req, res, next, 5_000);
    }),
  );

  return router;
};
