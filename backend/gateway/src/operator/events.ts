import { randomUUID } from "crypto";
import { Router, Request, Response } from "express";
import { Pool } from "pg";
import { requireOperator, isOperatorCurrent, operatorPayload, OperatorPayload } from "../core/jwt";
import { ApiError } from "../core/errors";
import { asyncHandler } from "../core/asyncHandler";
import { config } from "../core/config";

const DEFAULT_POLL_MS = 5000;
const DEFAULT_HEARTBEAT_MS = 25000;
const MAX_CONNECTIONS = 3;
const MAX_REMEMBERED = 5000;
const PAGE_LIMIT = 200;

const intEnv = (name: string, fallback: number): number => {
  const n = parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

/** Read at use time, so a change of the environment applies to the next connection or poller. */
export const eventsConfig = () => ({
  pollMs: intEnv("EVENTS_POLL_MS", DEFAULT_POLL_MS),
  heartbeatMs: intEnv("EVENTS_HEARTBEAT_MS", DEFAULT_HEARTBEAT_MS),
  maxConnections: MAX_CONNECTIONS,
});

interface Connection {
  res: Response;
  operatorId: string;
  heartbeat: NodeJS.Timeout;
  expiry: NodeJS.Timeout;
}

const connections = new Set<Connection>();
const perOperator = new Map<string, number>();

let pollTimer: NodeJS.Timeout | undefined;
let polling = false;
let startedAt = Date.now();
let alertBaseline = false;
const alertState = new Map<string, string>();
const seenSales = new Set<string>();

const trim = <K>(collection: Map<K, unknown> | Set<K>): void => {
  while (collection.size > MAX_REMEMBERED) {
    const oldest = collection.keys().next();
    if (oldest.done) return;
    collection.delete(oldest.value);
  }
};

const send = (res: Response, event: string, data: unknown): void => {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
};

const broadcast = (event: string, data: unknown): void => {
  for (const c of connections) send(c.res, event, data);
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** One page of items from a service, or null when the service did not answer properly. */
const fetchItems = async (url: string): Promise<Record<string, unknown>[] | null> => {
  try {
    const res = await fetch(url, {
      headers: { "x-service-token": config.gatewayServiceToken, "x-trace-id": randomUUID() },
      signal: AbortSignal.timeout(config.proxyTimeoutMs),
    });
    if (!res.ok) return null;
    const body: unknown = await res.json();
    if (!isRecord(body) || !Array.isArray(body.items)) return null;
    return body.items.filter(isRecord);
  } catch {
    return null;
  }
};

const pollAlerts = async (): Promise<void> => {
  const base = process.env.MONITORING_URL ?? config.monitoringUrl;
  const items = await fetchItems(`${base}/v1/alerts?limit=${PAGE_LIMIT}`);
  if (!items) {
    broadcast("degraded", { service: "monitoring" });
    return;
  }
  const baseline = !alertBaseline;
  alertBaseline = true;
  // Newest first from the service; emit oldest first.
  for (const a of [...items].reverse()) {
    const alertId = a.id;
    if (typeof alertId !== "string") continue;
    const acknowledged = a.acknowledgedAt != null;
    const fingerprint = `${String(a.status)}|${acknowledged}`;
    const changed = alertState.get(alertId) !== fingerprint;
    alertState.set(alertId, fingerprint);
    if (changed && !baseline) {
      broadcast("alert", {
        alertId,
        machineId: a.machineId,
        type: a.type,
        status: a.status,
        acknowledged,
      });
    }
  }
  trim(alertState);
};

const pollSales = async (): Promise<void> => {
  const base = process.env.SALES_URL ?? config.salesUrl;
  const items = await fetchItems(`${base}/v1/sales?limit=${PAGE_LIMIT}`);
  if (!items) {
    broadcast("degraded", { service: "sales" });
    return;
  }
  for (const s of [...items].reverse()) {
    const saleId = s.saleId;
    // A buffered sale can arrive after the stream opens with an earlier occurrence timestamp.
    const receivedAt = typeof s.receivedAt === "string" ? Date.parse(s.receivedAt) : NaN;
    if (typeof saleId !== "string" || seenSales.has(saleId) || !(receivedAt >= startedAt)) continue;
    seenSales.add(saleId);
    broadcast("sale", { saleId, machineId: s.machineId, occurredAt: s.occurredAt });
  }
  trim(seenSales);
};

const pollOnce = async (): Promise<void> => {
  if (polling) return;
  polling = true;
  try {
    await Promise.all([pollAlerts(), pollSales()]);
  } catch (err) {
    console.error("[events] poll failed", err);
  } finally {
    polling = false;
  }
};

const startPoller = (): void => {
  if (pollTimer) return;
  startedAt = Date.now();
  alertBaseline = false;
  alertState.clear();
  seenSales.clear();
  pollTimer = setInterval(() => void pollOnce(), eventsConfig().pollMs);
  void pollOnce();
};

const stopPoller = (): void => {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = undefined;
};

const release = (c: Connection): void => {
  if (!connections.delete(c)) return;
  clearInterval(c.heartbeat);
  clearTimeout(c.expiry);
  const left = (perOperator.get(c.operatorId) ?? 1) - 1;
  if (left > 0) perOperator.set(c.operatorId, left);
  else perOperator.delete(c.operatorId);
  if (connections.size === 0) stopPoller();
};

/** Ends all streams and clears shared state (shutdown and tests). */
export const _reset = (): void => {
  for (const c of [...connections]) {
    release(c);
    c.res.end();
  }
  stopPoller();
  polling = false;
  alertBaseline = false;
  alertState.clear();
  seenSales.clear();
  perOperator.clear();
};

const attach = (db: Pool, res: Response, payload: OperatorPayload): void => {
  const operatorId = payload.sub;
  const close = () => {
    release(conn);
    res.end();
  };
  const conn: Connection = {
    res,
    operatorId,
    expiry: setTimeout(close, (payload.exp ?? 0) * 1000 - Date.now()),
    heartbeat: setInterval(() => {
      isOperatorCurrent(db, payload)
        .then((current) => {
          if (!current) close();
          else if (connections.has(conn)) send(res, "heartbeat", { ts: new Date().toISOString() });
        })
        .catch(close);
    }, eventsConfig().heartbeatMs),
  };
  connections.add(conn);
  perOperator.set(operatorId, (perOperator.get(operatorId) ?? 0) + 1);
  res.on("close", () => release(conn));
  startPoller();
};

export const createEventsRouter = (db: Pool): Router => {
  const router = Router();

  router.get(
    "/api/v1/operator/events",
    requireOperator(db),
    asyncHandler(async (_req: Request, res: Response) => {
      const payload = operatorPayload(res);
      if (!payload) throw new ApiError(401, "TOKEN_INVALID", "Invalid token.");
      if ((perOperator.get(payload.sub) ?? 0) >= eventsConfig().maxConnections)
        throw new ApiError(
          429,
          "TOO_MANY_CONNECTIONS",
          "Too many open event streams for this operator.",
        );
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      });
      res.flushHeaders();
      res.write(`retry: ${eventsConfig().pollMs}\n\n`);
      attach(db, res, payload);
    }),
  );

  return router;
};
