import type { components as Gw } from "./generated/gateway";
import type { components as Machine } from "./generated/machine";
import type { components as Monitoring } from "./generated/monitoring";
import type { components as Product } from "./generated/product";
import type { components as Inventory } from "./generated/inventory";
import type { components as Sales } from "./generated/sales";

const apiUrl = () => import.meta.env.VITE_API_URL ?? "";

export interface ApiError {
  code: string;
  message: string;
  traceId: string;
  details?: { field: string; issue: string }[];
}

export class GatewayError extends Error {
  constructor(
    public readonly status: number,
    public readonly body: ApiError,
    public readonly retryAfter?: number,
  ) {
    super(body.message);
    this.name = "GatewayError";
  }
}

let unauthorizedHandler = (_code: string) => {
  void _code;
};
export const setUnauthorizedHandler = (handler: (code: string) => void) => {
  unauthorizedHandler = handler;
};
let forbiddenHandler = (_code: string) => {
  void _code;
};
export const setForbiddenHandler = (handler: (code: string) => void) => {
  forbiddenHandler = handler;
};
export const clearSession = () => {
  sessionStorage.removeItem("accessToken");
  sessionStorage.removeItem("expiresAt");
};
const getToken = () => sessionStorage.getItem("accessToken");

const request = async <T>(
  method: string,
  path: string,
  body?: unknown,
  auth = true,
): Promise<T> => {
  if (auth) {
    const expiresAt = sessionStorage.getItem("expiresAt");
    if (expiresAt && Date.parse(expiresAt) <= Date.now()) {
      clearSession();
      unauthorizedHandler("TOKEN_EXPIRED");
      throw new GatewayError(401, {
        code: "TOKEN_EXPIRED",
        message: "Session expired",
        traceId: "",
      });
    }
  }
  const requestToken = auth ? getToken() : null;
  // Correlation ID generiran na odjemalcu; gateway ga sprejme ali ustvari svojega, nato posreduje naprej.
  const traceId = crypto.randomUUID();
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "x-trace-id": traceId,
  };
  if (auth) {
    const token = getToken();
    if (token) headers["authorization"] = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${apiUrl()}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new GatewayError(0, {
      code: "NETWORK_ERROR",
      message: "Network unavailable",
      traceId,
    });
  }
  if (res.status === 204) return undefined as T;

  const responseTrace = res.headers.get("X-Trace-Id") ?? traceId;
  const data = await res.json().catch(() => ({
    code: "INTERNAL_ERROR",
    message: res.statusText,
    traceId: responseTrace,
  }));
  if (!res.ok) {
    // Auto-logout on expired/revoked token
    if (res.status === 401 && auth && requestToken === getToken()) {
      clearSession();
      unauthorizedHandler(data.code ?? "UNAUTHENTICATED");
    }
    // Global toast on role rejection; pages still get the thrown error for their own state.
    if (res.status === 403 && auth && data.code === "ROLE_FORBIDDEN") {
      forbiddenHandler(data.code);
    }
    const retryAfter = Number(res.headers.get("Retry-After"));
    // Zagotovimo, da ima vsaka napaka traceId (iz telesa ali glave), za prikaz uporabniku.
    const body = { ...(data as ApiError), traceId: data.traceId || responseTrace };
    throw new GatewayError(
      res.status,
      body,
      Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined,
    );
  }
  return data as T;
};

// Auth
export type TokenOut = Gw["schemas"]["TokenOut"];
export type OperatorOut = Gw["schemas"]["OperatorOut"];

export const authApi = {
  login: (email: string, password: string) =>
    request<TokenOut>("POST", "/api/v1/auth/login", { email, password }, false),

  me: () => request<OperatorOut>("GET", "/api/v1/auth/me"),

  logout: () => request<void>("DELETE", "/api/v1/auth/session"),

  changePassword: (currentPassword: string, newPassword: string) =>
    request<TokenOut>("PUT", "/api/v1/auth/password", { currentPassword, newPassword }),
};

// Operators
export type OperatorIn = Gw["schemas"]["OperatorIn"];
export type OperatorUpdate = Gw["schemas"]["OperatorUpdate"];

export interface PageOut<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export const operatorsApi = {
  list: (status?: "ACTIVE" | "DEACTIVATED") =>
    request<PageOut<OperatorOut>>(
      "GET",
      `/api/v1/operators?limit=200${status ? `&status=${status}` : ""}`,
    ),
  get: (id: string) => request<OperatorOut>("GET", `/api/v1/operators/${id}`),
  create: (data: OperatorIn) => request<OperatorOut>("POST", "/api/v1/operators", data),
  update: (id: string, data: OperatorUpdate) =>
    request<OperatorOut>("PUT", `/api/v1/operators/${id}`, data),
  deactivate: (id: string) => request<void>("DELETE", `/api/v1/operators/${id}`),
  resetPassword: (id: string, newPassword: string) =>
    request<void>("PUT", `/api/v1/operators/${id}/password`, { newPassword }),
};

// Public
export type PublicMachine = Gw["schemas"]["PublicMachine"];
export type PublicSlot = Gw["schemas"]["PublicSlot"];
export type PublicAvailability = Gw["schemas"]["PublicAvailability"];

export const publicApi = {
  machines: () =>
    request<{ items: PublicMachine[]; total: number }>(
      "GET",
      "/api/v1/public/machines",
      undefined,
      false,
    ),
  availability: (id: string) =>
    request<PublicAvailability>(
      "GET",
      `/api/v1/public/machines/${id}/availability`,
      undefined,
      false,
    ),
};

// Operator views
export interface Section<T> {
  status: "OK" | "STALE" | "UNAVAILABLE";
  asOf: string;
  data: T | null;
}

export type AlertType = Monitoring["schemas"]["AlertType"];
export type AlertOut = Monitoring["schemas"]["AlertOut"];
export type MeasurementOut = Monitoring["schemas"]["MeasurementOut"];
export type MonitoringStatus = Monitoring["schemas"]["MachineMonitoringStatus"];
export type ThresholdsOut = Monitoring["schemas"]["ThresholdsOut"];
export type SlotStock = Inventory["schemas"]["SlotOut"];
export type Totals = Sales["schemas"]["Totals"];
export type SalesStatsOut = Sales["schemas"]["SalesStatsOut"];
export type MachineStatus = Machine["schemas"]["MachineStatus"];
export type MachineSlot = Machine["schemas"]["SlotOut"];
export type MachineOut = Machine["schemas"]["MachineOut"];
export type MachineCreate = Machine["schemas"]["MachineCreate"];
export type MachineUpdate = Machine["schemas"]["MachineUpdate"];
export type MachineCreated = Machine["schemas"]["MachineCreated"];
export type KeyOut = Machine["schemas"]["KeyOut"];
export type KeyCreated = Machine["schemas"]["KeyCreated"];

// Gateway shema Section ni generična (data je poljuben objekt), zato ostane
// Section<T> pomožni tip, vsebina odsekov pa je tipizirana iz specifikacij storitev.
export interface DashboardOut {
  machines: Section<PageOut<MachineOut>>;
  alarms: Section<PageOut<AlertOut>>;
  sales: Section<SalesStatsOut>;
}

export interface MachineOverviewOut {
  machine: Section<MachineOut>;
  monitoring: Section<MonitoringStatus>;
  measurements: Section<PageOut<MeasurementOut>>;
  thresholds: Section<ThresholdsOut>;
  alarms: Section<PageOut<AlertOut>>;
  inventory: Section<PageOut<SlotStock>>;
}

export const alertsApi = {
  acknowledge: (id: string) =>
    request<AlertOut>("PUT", `/api/v1/alerts/${encodeURIComponent(id)}/acknowledgement`),
  resolve: (id: string, note?: string) =>
    request<AlertOut>(
      "PUT",
      `/api/v1/alerts/${encodeURIComponent(id)}/resolution`,
      note ? { note } : {},
    ),
};

export const operatorViewsApi = {
  dashboard: () => request<DashboardOut>("GET", "/api/v1/operator/dashboard"),
  machineOverview: (id: string) =>
    request<MachineOverviewOut>("GET", `/api/v1/operator/machines/${id}/overview`),
};

// Measurement history of one machine (window max 7 days, oldest first; paged by 200).
const MEASUREMENT_PAGE = 200;
const MEASUREMENT_MAX_PAGES = 50;
export const measurementsApi = {
  range: async (machineId: string, from: string, to: string): Promise<MeasurementOut[]> => {
    const items: MeasurementOut[] = [];
    for (let k = 0; k < MEASUREMENT_MAX_PAGES; k++) {
      const q = new URLSearchParams({
        from,
        to,
        limit: String(MEASUREMENT_PAGE),
        offset: String(k * MEASUREMENT_PAGE),
      });
      const res = await request<PageOut<MeasurementOut>>(
        "GET",
        `/api/v1/measurements/${encodeURIComponent(machineId)}?${q}`,
      );
      items.push(...res.items);
      if (items.length >= res.total || res.items.length === 0) break;
    }
    return items;
  },
};

// Machines (proxy)
export const machinesApi = {
  list: (status?: "RETIRED") =>
    request<PageOut<MachineOut>>(
      "GET",
      `/api/v1/machines?limit=200${status ? `&status=${status}` : ""}`,
    ),
  get: (id: string) => request<MachineOut>("GET", `/api/v1/machines/${encodeURIComponent(id)}`),
  create: (data: MachineCreate) => request<MachineCreated>("POST", "/api/v1/machines", data),
  update: (id: string, data: MachineUpdate) =>
    request<MachineOut>("PUT", `/api/v1/machines/${encodeURIComponent(id)}`, data),
  retire: (id: string) => request<void>("DELETE", `/api/v1/machines/${id}`),
  setStatus: (
    id: string,
    body: { status: "ACTIVE" | "SERVICE"; reason?: string; serviceUntil?: string },
  ) => request<MachineOut>("PUT", `/api/v1/machines/${id}/status`, body),
  listKeys: (id: string) => request<{ items: KeyOut[] }>("GET", `/api/v1/machines/${id}/keys`),
  createKey: (id: string, label?: string) =>
    request<KeyCreated>("POST", `/api/v1/machines/${id}/keys`, label ? { label } : {}),
  deleteKey: (machineId: string, keyId: string) =>
    request<void>("DELETE", `/api/v1/machines/${machineId}/keys/${keyId}`),
};

// Categories and products (Product, docs/03 §6)
export type CategoryIn = Product["schemas"]["CategoryIn"];
export type CategoryOut = Product["schemas"]["CategoryOut"];
export type ProductIn = Product["schemas"]["ProductIn"];
export type ProductOut = Product["schemas"]["ProductOut"];

export const categoriesApi = {
  list: () => request<PageOut<CategoryOut>>("GET", "/api/v1/categories?limit=200"),
  create: (data: CategoryIn) => request<CategoryOut>("POST", "/api/v1/categories", data),
  update: (id: string, data: CategoryIn) =>
    request<CategoryOut>("PUT", `/api/v1/categories/${id}`, data),
  remove: (id: string) => request<void>("DELETE", `/api/v1/categories/${id}`),
};

export const productsApi = {
  list: (status: string, q = "") => {
    const params = new URLSearchParams({ status, limit: "200" });
    if (q) params.set("q", q);
    return request<PageOut<ProductOut>>("GET", `/api/v1/products?${params}`);
  },
  create: (data: ProductIn) => request<ProductOut>("POST", "/api/v1/products", data),
  update: (id: string, data: ProductIn) =>
    request<ProductOut>("PUT", `/api/v1/products/${id}`, data),
  get: (id: string) => request<ProductOut>("GET", `/api/v1/products/${encodeURIComponent(id)}`),
  archive: (id: string) => request<void>("DELETE", `/api/v1/products/${id}`),
};

// Inventory (docs/03 §7)
export type MachineWithSlots = MachineOut;
export type SlotOut = Inventory["schemas"]["SlotOut"];
export type SlotSet = Inventory["schemas"]["SlotSet"];
export type RefillIn = Inventory["schemas"]["RefillIn"];
export type MovementType = Inventory["schemas"]["MovementType"];
export type MovementOut = Inventory["schemas"]["MovementOut"];
export type RemovedOut = Inventory["schemas"]["RemovedOut"];

export const inventoryApi = {
  productSlots: (productId: string) =>
    request<PageOut<SlotOut>>("GET", `/api/v1/inventory/product/${productId}`),
  machine: (machineId: string) =>
    request<PageOut<SlotOut>>("GET", `/api/v1/inventory/${machineId}?limit=200`),
  setSlot: (machineId: string, slot: string, data: SlotSet) =>
    request<SlotOut>("PUT", `/api/v1/inventory/${machineId}/${slot}`, data),
  setThreshold: (machineId: string, slot: string, lowStockThreshold: number) =>
    request<SlotOut>("PUT", `/api/v1/inventory/${machineId}/${slot}/threshold`, {
      lowStockThreshold,
    }),
  empty: (machineId: string, slot: string) =>
    request<void>("DELETE", `/api/v1/inventory/${machineId}/${slot}`),
  refill: (data: RefillIn) => request<SlotOut>("POST", "/api/v1/inventory/refill", data),
  removeExpired: (machineId: string) =>
    request<{ removed: RemovedOut[] }>(
      "DELETE",
      `/api/v1/inventory/expired?machineId=${machineId}`,
    ),
  movements: (filters: Record<string, string>) => {
    const params = new URLSearchParams({ ...filters, limit: "200" });
    return request<PageOut<MovementOut>>("GET", `/api/v1/inventory/movements?${params}`);
  },
};

export type ThresholdsIn = Monitoring["schemas"]["ThresholdsIn"];
export const thresholdsApi = {
  get: (id: string) =>
    request<ThresholdsOut>("GET", `/api/v1/thresholds/${encodeURIComponent(id)}`),
  put: (id: string, body: ThresholdsIn) =>
    request<ThresholdsOut>("PUT", `/api/v1/thresholds/${encodeURIComponent(id)}`, body),
  reset: (id: string) => request<void>("DELETE", `/api/v1/thresholds/${encodeURIComponent(id)}`),
};

// Sales: reconciliations and daily closings (docs/03 §8)
export type ReconciliationState = Sales["schemas"]["ReconciliationState"];
export type SaleOut = Sales["schemas"]["SaleOut"];
export type ClosingOut = Sales["schemas"]["ClosingOut"];
export type DailyStatsOut = Sales["schemas"]["DailyStatsOut"];
export type DayTotals = Sales["schemas"]["DayTotals"];
export type DayProduct = Sales["schemas"]["DayProduct"];
export type RefillPlanOut = Inventory["schemas"]["RefillPlanOut"];
export type RefillPlanItem = Inventory["schemas"]["RefillPlanItem"];
export type RefillReason = Inventory["schemas"]["RefillReason"];
export type AuditEvent = Gw["schemas"]["AuditEvent"];
export type PublicProduct = Gw["schemas"]["PublicProduct"];
export type PublicProductMachines = Gw["schemas"]["PublicProductMachines"];

const qs = (p: Record<string, string | number | undefined>) => {
  const s = new URLSearchParams(
    Object.entries(p)
      .filter(([, v]) => v !== undefined && v !== "")
      .map(([k, v]) => [k, String(v)]),
  );
  return s.toString() ? `?${s}` : "";
};

export const salesApi = {
  list: (p: {
    reconciliation?: ReconciliationState;
    machineId?: string;
    limit?: number;
    offset?: number;
  }) => request<PageOut<SaleOut>>("GET", `/api/v1/sales${qs(p)}`),
  reconcile: (saleId: string, body: { resolution: "ADJUSTED" | "WRITTEN_OFF"; note: string }) =>
    request<SaleOut>("PUT", `/api/v1/sales/${encodeURIComponent(saleId)}/reconciliation`, body),
  listClosings: (p: {
    from?: string;
    to?: string;
    machineId?: string;
    status?: "DRAFT" | "CONFIRMED";
    limit?: number;
    offset?: number;
  }) => request<PageOut<ClosingOut>>("GET", `/api/v1/sales/closings${qs(p)}`),
  createClosing: (body: { date: string; machineId?: string; note?: string }) =>
    request<ClosingOut>("POST", "/api/v1/sales/closings", body),
  updateClosing: (id: string, body: { status: "DRAFT" | "CONFIRMED"; note?: string }) =>
    request<ClosingOut>("PUT", `/api/v1/sales/closings/${encodeURIComponent(id)}`, body),
  deleteClosing: (id: string) =>
    request<void>("DELETE", `/api/v1/sales/closings/${encodeURIComponent(id)}`),
  deleteDraftsOfDay: (date: string) =>
    request<{ deleted: number }>("DELETE", `/api/v1/sales/closings${qs({ date })}`),
  dailyStats: (p: { from: string; to: string; machineId?: string }) =>
    request<DailyStatsOut>("GET", `/api/v1/sales/stats/daily${qs(p)}`),
};

// Prenos CSV; preko fetch s žetonom (ne navigacija, ker potrebujemo Authorization).
export const exportSalesCsv = async (p: { from: string; to: string; machineId?: string }) => {
  const token = sessionStorage.getItem("accessToken");
  const res = await fetch(`${apiUrl()}/api/v1/sales/export${qs(p)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const body = await res
      .json()
      .catch(() => ({ code: "INTERNAL_ERROR", message: res.statusText }));
    throw new GatewayError(res.status, body as ApiError);
  }
  const blob = await res.blob();
  const disposition = res.headers.get("Content-Disposition") ?? "";
  const match = /filename="?([^";]+)"?/.exec(disposition);
  const filename = match?.[1] ?? `prodaja_${p.from}_${p.to}.csv`;
  return { blob, filename };
};

// Plan polnjenja (frontend-api @ gateway)
export const refillPlanApi = {
  get: (p: { machineId?: string; expiryWithinDays?: number }) =>
    request<RefillPlanOut>("GET", `/api/v1/inventory/refill-plan${qs(p)}`),
};

// Revizijska sled (ADMIN)
export const auditApi = {
  list: (p: { operatorId?: string; from?: string; to?: string; limit?: number; offset?: number }) =>
    request<PageOut<AuditEvent>>("GET", `/api/v1/audit${qs(p)}`),
};

// Dnevniki (log-service za ADMIN). Pogodba sledi #193; strukturo zapisa prepuščamo
// log-service, zato uporabljamo surov `Record<string, unknown>`. Filtri so propagirani
// kot query parametri na gateway, ki jih pošlje log-service.
export interface LogEvent {
  timestamp: string;
  level: "DEBUG" | "INFO" | "WARN" | "ERROR";
  service: string;
  logger?: string;
  method?: string | null;
  url?: string | null;
  correlationId?: string | null;
  message: string;
  // morebitna dodatna polja iz log-service
  [k: string]: unknown;
}
export interface LogImport {
  imported: number;
  duplicates: number;
  remaining: number;
}

export const logsApi = {
  importQueue: () => request<LogImport>("POST", "/api/v1/logs"),
  list: (p: {
    from: string;
    to: string;
    correlationId?: string;
    service?: string;
    level?: string;
    limit?: number;
    offset?: number;
  }) => {
    const { from, to, ...query } = p;
    return request<{ items: LogEvent[]; total: number; limit: number; offset: number }>(
      "GET",
      `/api/v1/logs/${encodeURIComponent(from)}/${encodeURIComponent(to)}${qs(query)}`,
    );
  },
  deleteAll: () => request<void>("DELETE", "/api/v1/logs"),
};

// Javni iskalnik + najbližji avtomati za izdelek
export const publicProductsApi = {
  search: (q: string) =>
    request<{ items: PublicProduct[]; total: number }>(
      "GET",
      `/api/v1/public/products${qs({ q })}`,
      undefined,
      false,
    ),
  machines: (productId: string) =>
    request<PublicProductMachines>(
      "GET",
      `/api/v1/public/products/${encodeURIComponent(productId)}/machines`,
      undefined,
      false,
    ),
};
