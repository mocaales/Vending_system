import { Router, Request, Response as ExpressResponse, NextFunction } from "express";
import { config } from "../core/config";
import { ApiError } from "../core/errors";
import { asyncHandler } from "../core/asyncHandler";
import { uuidParam, isPage, isObject } from "../core/params";
import { checkPublicRateLimit } from "./rateLimit";
import { recallName, rememberName } from "./productNames";

const TIMEOUT_MS = () => parseInt(process.env.PROXY_TIMEOUT_MS ?? "10000", 10);
const MACHINE_URL = () => process.env.MACHINE_URL ?? config.machineUrl;
const PRODUCT_URL = () => process.env.PRODUCT_URL ?? config.productUrl;
const INVENTORY_URL = () => process.env.INVENTORY_URL ?? config.inventoryUrl;

const rateLimitMiddleware = (req: Request, res: ExpressResponse, next: NextFunction): void => {
  const ip = req.ip ?? "unknown";
  const { limited, retryAfter } = checkPublicRateLimit(ip);
  if (limited) {
    res.setHeader("Retry-After", String(retryAfter));
    next(new ApiError(429, "RATE_LIMITED", "Too many requests"));
    return;
  }
  next();
};

const isExpired = (expiryDate: string | null): boolean => {
  if (!expiryDate) return false;
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Ljubljana" }).format(
    new Date(),
  );
  return today > expiryDate;
};

const fetchUpstream = async (url: string, traceId: string): Promise<globalThis.Response | null> => {
  try {
    return await fetch(url, {
      headers: {
        "x-service-token": config.gatewayServiceToken,
        "x-trace-id": traceId,
      },
      signal: AbortSignal.timeout(TIMEOUT_MS()),
    });
  } catch {
    return null;
  }
};

const PAGE_SIZE = 200;
const MAX_PAGES = 10;

interface MachineRow {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  status: string;
  serviceUntil?: string | null;
}

interface ProductRow {
  id: string;
  name: string;
  categoryName: string;
}

interface StockRow {
  machineId: string;
  quantity: number;
  expiryDate: string | null;
}

const PRODUCT_SEARCH_LIMIT = 20;

/** Reads JSON of a successful upstream answer; null when the service is down or invalid. */
const readPage = async <T>(url: string, traceId: string): Promise<T[] | null> => {
  const upstream = await fetchUpstream(url, traceId);
  if (!upstream || !upstream.ok) return null;
  try {
    const data: unknown = await upstream.json();
    return isPage<T>(data) ? data.items : null;
  } catch {
    return null;
  }
};

/** All machines from Machine, page by page; null when Machine is down or invalid. */
const fetchAllMachines = async (traceId: string): Promise<MachineRow[] | null> => {
  const all: MachineRow[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const url = `${MACHINE_URL()}/v1/machines?limit=${PAGE_SIZE}&offset=${all.length}`;
    const upstream = await fetchUpstream(url, traceId);
    if (!upstream || !upstream.ok) return null;
    let data: unknown;
    try {
      data = await upstream.json();
    } catch {
      return null;
    }
    if (!isPage<MachineRow>(data)) return null;
    all.push(...data.items);
    if (data.items.length === 0 || all.length >= data.total) break;
  }
  return all;
};

const productName = async (productId: string, traceId: string): Promise<string | null> => {
  const cached = recallName(productId);
  if (cached !== null) return cached;
  const r = await fetchUpstream(
    `${PRODUCT_URL()}/v1/products/${encodeURIComponent(productId)}`,
    traceId,
  );
  if (!r || !r.ok) return null;
  try {
    const body: unknown = await r.json();
    const name = isObject(body) ? body.name : undefined;
    if (typeof name !== "string") return null;
    rememberName(productId, name);
    return name;
  } catch {
    return null;
  }
};

export const createPublicRouter = (): Router => {
  const router = Router();

  router.param("id", uuidParam);

  router.get(
    "/api/v1/public/machines",
    rateLimitMiddleware,
    asyncHandler(async (req: Request, res: ExpressResponse, next: NextFunction) => {
      const traceId = res.getHeader("X-Trace-Id") as string;
      const all = await fetchAllMachines(traceId);
      if (!all) {
        return next(
          new ApiError(503, "DEPENDENCY_UNAVAILABLE", "Machine service unavailable or invalid"),
        );
      }

      const items = all
        .filter((m) => m.status !== "RETIRED")
        .map((m) => ({
          id: m.id,
          name: m.name,
          address: m.address,
          latitude: m.latitude,
          longitude: m.longitude,
          available: m.status === "ACTIVE",
          // planned end of service, only for a machine in SERVICE (#159)
          ...(m.status === "SERVICE" && m.serviceUntil ? { serviceUntil: m.serviceUntil } : {}),
        }));

      res.json({ items, total: items.length });
    }),
  );

  router.get(
    "/api/v1/public/machines/:id/availability",
    rateLimitMiddleware,
    asyncHandler(async (req: Request, res: ExpressResponse, next: NextFunction) => {
      const traceId = res.getHeader("X-Trace-Id") as string;
      const machineId = req.params.id;
      const asOf = new Date().toISOString();

      const machineRes = await fetchUpstream(
        `${MACHINE_URL()}/v1/machines/${encodeURIComponent(machineId)}`,
        traceId,
      );
      if (!machineRes) {
        return next(new ApiError(503, "DEPENDENCY_UNAVAILABLE", "Machine service unavailable"));
      }
      if (machineRes.status === 404) {
        return next(new ApiError(404, "MACHINE_NOT_FOUND", "Machine not found"));
      }
      if (!machineRes.ok) {
        return next(new ApiError(503, "DEPENDENCY_UNAVAILABLE", "Machine service error"));
      }

      let machine: unknown;
      try {
        machine = await machineRes.json();
      } catch {
        return next(
          new ApiError(503, "DEPENDENCY_UNAVAILABLE", "Machine service returned invalid response"),
        );
      }
      if (!isObject(machine) || typeof (machine as Record<string, unknown>).status !== "string") {
        return next(
          new ApiError(503, "DEPENDENCY_UNAVAILABLE", "Machine service returned invalid response"),
        );
      }
      if ((machine as Record<string, unknown>).status === "RETIRED") {
        return next(new ApiError(404, "MACHINE_NOT_FOUND", "Machine not found"));
      }

      const invRes = await fetchUpstream(
        `${INVENTORY_URL()}/v1/inventory/${encodeURIComponent(machineId)}`,
        traceId,
      );

      if (!invRes || !invRes.ok) {
        return res.json({ machineId, status: "UNAVAILABLE", asOf, slots: null });
      }

      let inv: unknown;
      try {
        inv = await invRes.json();
      } catch {
        return res.json({ machineId, status: "UNAVAILABLE", asOf, slots: null });
      }
      if (!isPage(inv)) {
        return res.json({ machineId, status: "UNAVAILABLE", asOf, slots: null });
      }

      const slots = (
        inv.items as {
          slot: string;
          productId: string | null;
          expiryDate: string | null;
          quantity: number;
        }[]
      )
        .filter((s) => s.productId !== null && s.quantity > 0 && !isExpired(s.expiryDate))
        .map((s) => ({ slotCode: s.slot, productId: s.productId as string }));

      const ids = [...new Set(slots.map((s) => s.productId))];
      const names = new Map(
        await Promise.all(ids.map(async (id) => [id, await productName(id, traceId)] as const)),
      );
      const withNames = slots.map((s) => ({ ...s, productName: names.get(s.productId) ?? null }));

      res.json({ machineId, status: "OK", asOf, slots: withNames });
    }),
  );

  // Product search for the public map (#159): active products, public fields only.
  router.get(
    "/api/v1/public/products",
    rateLimitMiddleware,
    asyncHandler(async (req: Request, res: ExpressResponse, next: NextFunction) => {
      const traceId = res.getHeader("X-Trace-Id") as string;
      const query = new URLSearchParams({ status: "ACTIVE", limit: String(PRODUCT_SEARCH_LIMIT) });
      if (typeof req.query.q === "string" && req.query.q.trim()) query.set("q", req.query.q.trim());

      const products = await readPage<ProductRow>(`${PRODUCT_URL()}/v1/products?${query}`, traceId);
      if (!products) {
        return next(new ApiError(503, "DEPENDENCY_UNAVAILABLE", "Product service unavailable"));
      }
      const items = products.map((p) => ({
        productId: p.id,
        name: p.name,
        categoryName: p.categoryName,
      }));
      res.json({ items, total: items.length });
    }),
  );

  // Machines where a product is available (#159): in stock, not expired (B4), machine ACTIVE.
  router.get(
    "/api/v1/public/products/:id/machines",
    rateLimitMiddleware,
    asyncHandler(async (req: Request, res: ExpressResponse) => {
      const traceId = res.getHeader("X-Trace-Id") as string;
      const productId = req.params.id;
      const asOf = new Date().toISOString();
      const unavailable = () => res.json({ productId, status: "UNAVAILABLE", asOf, items: null });

      const stock = await readPage<StockRow>(
        `${INVENTORY_URL()}/v1/inventory/product/${encodeURIComponent(productId)}?limit=${PAGE_SIZE}`,
        traceId,
      );
      if (!stock) return unavailable();
      const inStock = new Set(
        stock.filter((s) => s.quantity > 0 && !isExpired(s.expiryDate)).map((s) => s.machineId),
      );
      if (inStock.size === 0) return res.json({ productId, status: "OK", asOf, items: [] });

      const machines = await fetchAllMachines(traceId);
      if (!machines) return unavailable();
      const items = machines
        .filter((m) => m.status === "ACTIVE" && inStock.has(m.id))
        .map((m) => ({
          machineId: m.id,
          name: m.name,
          address: m.address,
          latitude: m.latitude,
          longitude: m.longitude,
        }));
      res.json({ productId, status: "OK", asOf, items });
    }),
  );

  return router;
};
