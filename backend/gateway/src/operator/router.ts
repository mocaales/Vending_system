import { Router, Request, Response as ExpressResponse } from "express";
import { Pool } from "pg";
import { requireOperator } from "../core/jwt";
import { ApiError } from "../core/errors";
import { asyncHandler } from "../core/asyncHandler";
import { uuidParam, isObject } from "../core/params";
import { remember, recall, cacheKey } from "./sectionCache";
import { config } from "../core/config";
import { createEventsRouter } from "./events";

interface Section<T> {
  status: "OK" | "STALE" | "UNAVAILABLE";
  asOf: string;
  data: T | null;
}

const timeoutMs = () => parseInt(process.env.PROXY_TIMEOUT_MS ?? "10000", 10);
const svcUrl = (name: string, fallback: string) => process.env[name] ?? fallback;

const fetchSection = async <T>(
  url: string,
  req: Request,
  traceId: string,
  machine = false,
): Promise<Section<T>> => {
  const key = cacheKey(req.headers["x-operator-id"] as string, url);
  try {
    const res = await fetch(url, {
      headers: {
        "x-service-token": config.gatewayServiceToken,
        "x-operator-id": req.headers["x-operator-id"] as string,
        authorization: req.headers.authorization as string,
        "x-trace-id": traceId,
      },
      signal: AbortSignal.timeout(timeoutMs()),
    });
    if (machine && res.status === 404)
      throw new ApiError(404, "MACHINE_NOT_FOUND", "Machine not found");
    if (res.ok) {
      const data: unknown = await res.json();
      if (isObject(data)) {
        const asOf = new Date().toISOString();
        remember(key, data, asOf);
        return { status: "OK", asOf, data: data as T };
      }
    }
  } catch (err) {
    if (err instanceof ApiError) throw err;
  }
  const cached = recall(key);
  return cached
    ? { status: "STALE", asOf: cached.asOf, data: cached.data as T }
    : { status: "UNAVAILABLE", asOf: new Date().toISOString(), data: null };
};

const todayUtcRange = () => {
  const now = new Date(Date.now());
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const to = new Date(from.getTime() + 86400000);
  return { from: from.toISOString(), to: to.toISOString() };
};

export const createOperatorRouter = (db: Pool): Router => {
  const router = Router();
  const auth = requireOperator(db);

  router.use(createEventsRouter(db));
  router.param("id", uuidParam);

  router.get(
    "/api/v1/operator/dashboard",
    auth,
    asyncHandler(async (req: Request, res: ExpressResponse) => {
      const traceId = res.getHeader("X-Trace-Id") as string;
      const machineUrl = svcUrl("MACHINE_URL", config.machineUrl);
      const monitoringUrl = svcUrl("MONITORING_URL", config.monitoringUrl);
      const salesUrl = svcUrl("SALES_URL", config.salesUrl);
      const { from, to } = todayUtcRange();

      const [machines, alarms, sales] = await Promise.all([
        fetchSection(`${machineUrl}/v1/machines?limit=200`, req, traceId),
        fetchSection(`${monitoringUrl}/v1/alerts?status=ACTIVE&limit=200`, req, traceId),
        fetchSection(`${salesUrl}/v1/sales/stats?from=${from}&to=${to}`, req, traceId),
      ]);

      res.json({ machines, alarms, sales });
    }),
  );

  router.get(
    "/api/v1/operator/machines/:id/overview",
    auth,
    asyncHandler(async (req: Request, res: ExpressResponse) => {
      const traceId = res.getHeader("X-Trace-Id") as string;
      const machineId = req.params.id;
      const machineUrl = svcUrl("MACHINE_URL", config.machineUrl);
      const monitoringUrl = svcUrl("MONITORING_URL", config.monitoringUrl);
      const inventoryUrl = svcUrl("INVENTORY_URL", config.inventoryUrl);

      const encodedId = encodeURIComponent(machineId);
      const now = Date.now();
      const to = new Date(now).toISOString();
      const from = new Date(now - 3600_000).toISOString();
      const [machine, monitoring, measurements, thresholds, alarms, inventory] = await Promise.all([
        fetchSection(`${machineUrl}/v1/machines/${encodedId}`, req, traceId, true),
        fetchSection(`${monitoringUrl}/v1/monitoring/${encodedId}/status`, req, traceId),
        fetchSection(
          `${monitoringUrl}/v1/measurements/${encodedId}?from=${from}&to=${to}&limit=200`,
          req,
          traceId,
        ),
        fetchSection(`${monitoringUrl}/v1/thresholds/${encodedId}`, req, traceId),
        fetchSection(`${monitoringUrl}/v1/alerts?machineId=${encodedId}&limit=200`, req, traceId),
        fetchSection(`${inventoryUrl}/v1/inventory/${encodedId}?limit=200`, req, traceId),
      ]);

      res.json({ machine, monitoring, measurements, thresholds, alarms, inventory });
    }),
  );

  return router;
};
