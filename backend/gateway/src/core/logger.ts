import pino from "pino";
import { getTraceId, traceStore } from "./traceStore";
import { publishLog } from "./logPublisher";

// Pogodba (docs/03 §12 / #193): JSON zapis + berljiva vrstica na stdout.
// `line` je ista vrstica, kot jo vidimo v konzoli (brez okrepitev).
export interface LogRecord {
  timestamp: string; // ISO 8601, UTC
  level: "DEBUG" | "INFO" | "WARN" | "ERROR";
  service: string; // "gateway"
  logger: string; // ime izvora (npr. "gateway.http")
  method: string | null;
  url: string | null;
  correlationId: string | null;
  message: string;
  line: string;
}

const SERVICE = "gateway";
// Omeji dolžino sporočila; nadomesti kontrolne znake za log-injection zaščito.
const sanitizeMessage = (raw: string): string => {
  let s = raw;
  if (s.length > 4000) s = s.slice(0, 4000);
  // eslint-disable-next-line no-control-regex -- namerno odstranjujemo kontrolne znake (log injection)
  return s.replace(/[\x00-\x1f\x7f]/g, " ").trim();
};

const pad = (n: number, width = 2) => String(n).padStart(width, "0");
const formatTime = (iso: string) => {
  const d = new Date(iso);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())},${pad(d.getUTCMilliseconds(), 3)}`;
};

const linesFor = (rec: LogRecord): string =>
  `${formatTime(rec.timestamp)} ${rec.level} ${rec.url ?? "-"} Correlation: ${rec.correlationId ?? "-"} [${rec.service} ${rec.logger}] - ${rec.message}`;

const LEVEL_NUM: Record<LogRecord["level"], number> = {
  DEBUG: 20,
  INFO: 30,
  WARN: 40,
  ERROR: 50,
};
const minLevel = (): number => {
  const name = (process.env.LOG_LEVEL ?? "INFO").toUpperCase();
  return LEVEL_NUM[name as LogRecord["level"]] ?? LEVEL_NUM.INFO;
};

// Enoten izvor za vse zapise: oblikuje sporočilo, piše na stdout in oddaja v AMQP.
export const emit = (
  level: LogRecord["level"],
  loggerName: string,
  message: string,
  extra?: { method?: string | null; url?: string | null },
): void => {
  if (LEVEL_NUM[level] < minLevel()) return;
  const store = traceStore.getStore();
  const rec: LogRecord = {
    timestamp: new Date().toISOString(),
    level,
    service: SERVICE,
    logger: loggerName,
    method: extra?.method ?? store?.method ?? null,
    url: extra?.url ?? store?.url ?? null,
    correlationId: getTraceId(),
    message: sanitizeMessage(message),
    line: "",
  };
  rec.line = linesFor(rec);
  if (process.env.NODE_ENV !== "test") {
    process.stdout.write(rec.line + "\n");
  }
  publishLog(rec);
};

// pino se uporablja samo za pino-http dostopni log; polje `req`/`res` berе http logger.
export const pinoLogger = pino({
  base: { service: SERVICE },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "req.headers['x-machine-key']",
      "req.headers['x-service-token']",
    ],
    censor: "[REDACTED]",
  },
  // pino lastno vrstico zavržemo: pišemo svoj format prek `emit`.
  enabled: false,
});

export const logger = {
  debug: (name: string, msg: string) => emit("DEBUG", name, msg),
  info: (name: string, msg: string) => emit("INFO", name, msg),
  warn: (name: string, msg: string) => emit("WARN", name, msg),
  error: (name: string, msg: string) => emit("ERROR", name, msg),
};

// za teste: dostop do internega formatiranja brez emitanja
export const _internals = { sanitizeMessage, linesFor };
