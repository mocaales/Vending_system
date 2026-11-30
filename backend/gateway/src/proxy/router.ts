import { Router, Request, Response, NextFunction } from "express";
import { Pool } from "pg";
import { requireOperator } from "../core/jwt";
import { ApiError } from "../core/errors";
import { config } from "../core/config";
import { asyncHandler } from "../core/asyncHandler";
import { relayResponse } from "../core/relay";
import { isBlocked, matchRoute, serviceUrl } from "./allowlist";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

const proxyRequest = async (
  req: Request,
  res: Response,
  next: NextFunction,
  targetUrl: string,
): Promise<void> => {
  const sentBody =
    req.headers["transfer-encoding"] !== undefined ||
    (req.headers["content-length"] ?? "0") !== "0";
  const hasBody = !SAFE_METHODS.has(req.method) && sentBody;
  if (hasBody && !req.is("application/json")) {
    return next(new ApiError(400, "BAD_REQUEST", "Content-Type must be application/json"));
  }

  const headers: Record<string, string> = {
    "x-trace-id": res.getHeader("X-Trace-Id") as string,
    "x-service-token": config.gatewayServiceToken,
  };
  if (req.headers["x-operator-id"]) {
    headers["x-operator-id"] = req.headers["x-operator-id"] as string;
    // Forward original JWT so downstream services can verify it themselves
    if (req.headers["authorization"]) {
      headers["authorization"] = req.headers["authorization"] as string;
    }
  }

  if (hasBody) headers["content-type"] = "application/json";

  try {
    const timeoutMs = config.proxyTimeoutMs;
    const upstream = await fetch(targetUrl, {
      method: req.method,
      headers,
      body: hasBody ? JSON.stringify(req.body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });

    const traceId = upstream.headers.get("x-trace-id");
    if (traceId) res.setHeader("X-Trace-Id", traceId);

    await relayResponse(upstream, res);
  } catch (err) {
    const name = (err as Error).name;
    if (name === "TimeoutError" || name === "AbortError") {
      next(new ApiError(504, "UPSTREAM_TIMEOUT", "Upstream service timed out"));
    } else {
      next(new ApiError(503, "DEPENDENCY_UNAVAILABLE", "Upstream service unavailable"));
    }
  }
};

export const createProxyRouter = (db: Pool): Router => {
  const router = Router();

  router.use(
    "/api/v1",
    requireOperator(db),
    asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
      const upstreamPath = `/v1${req.path}`;

      if (isBlocked(req.method, upstreamPath)) {
        return next(new ApiError(404, "NOT_FOUND", "Route not found"));
      }

      const matched = matchRoute(req.method, upstreamPath);
      if (!matched) {
        return next(new ApiError(404, "NOT_FOUND", "Route not found"));
      }

      const query = req.originalUrl.includes("?")
        ? req.originalUrl.slice(req.originalUrl.indexOf("?"))
        : "";

      await proxyRequest(req, res, next, `${serviceUrl(matched.service)}${upstreamPath}${query}`);
    }),
  );

  return router;
};
