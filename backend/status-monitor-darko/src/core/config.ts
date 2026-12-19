const required = (name: string): string => {
  const val = process.env[name];
  if (!val) throw new Error(`Missing required env var: ${name}`);
  return val;
};

const optional = (name: string, fallback: string): string => process.env[name] ?? fallback;

const DEFAULT_CORS_ORIGINS = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "https://localhost:5443",
];

export const parseOrigins = (raw: string | undefined): string[] => {
  const list = (raw ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (list.includes("*"))
    throw new Error("CORS_ORIGINS must list explicit origins, '*' is not allowed");
  for (const o of list) {
    let u: URL;
    try {
      u = new URL(o);
    } catch {
      throw new Error(`CORS_ORIGINS entry is not a valid URL: ${o}`);
    }
    if (u.origin !== o) throw new Error(`CORS_ORIGINS entry is not a bare origin: ${o}`);
  }
  return list.length ? list : DEFAULT_CORS_ORIGINS;
};

export const parseServices = (raw: string | undefined): string[] => {
  const DEFAULT = [
    "machine-service",
    "monitoring-service",
    "sales-service",
    "product-service",
    "inventory-service",
    "log-service",
    "gateway",
  ];
  const list = (raw ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return list.length ? list : DEFAULT;
};

const positiveInt = (name: string, raw: string): number => {
  const n = parseInt(raw, 10);
  if (!Number.isFinite(n) || n <= 0) throw new Error(`${name} must be a positive integer: ${raw}`);
  return n;
};

export const config = {
  port: positiveInt("PORT", optional("PORT", "8000")),
  nodeEnv: optional("NODE_ENV", "production"),
  databaseUrl: required("DATABASE_URL"),
  heartbeatApiKey: required("HEARTBEAT_API_KEY"),
  expectedServices: parseServices(process.env.EXPECTED_SERVICES),
  downAfterSeconds: positiveInt("DOWN_AFTER_SECONDS", optional("DOWN_AFTER_SECONDS", "90")),
  historyDays: positiveInt("HISTORY_DAYS", optional("HISTORY_DAYS", "7")),
  corsOrigins: parseOrigins(process.env.CORS_ORIGINS),
};
