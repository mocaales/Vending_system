type Level = "DEBUG" | "INFO" | "WARN" | "ERROR";

const LEVEL_NUM: Record<Level, number> = { DEBUG: 20, INFO: 30, WARN: 40, ERROR: 50 };
const minLevel = (): number => {
  const name = (process.env.LOG_LEVEL ?? "INFO").toUpperCase();
  return LEVEL_NUM[name as Level] ?? LEVEL_NUM.INFO;
};

const SERVICE = "status-monitor-darko";

const pad = (n: number, w = 2) => String(n).padStart(w, "0");
const fmtTime = (iso: string) => {
  const d = new Date(iso);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())},${pad(d.getUTCMilliseconds(), 3)}`;
};

const sanitize = (raw: string): string => {
  let s = raw;
  if (s.length > 4000) s = s.slice(0, 4000);
  // eslint-disable-next-line no-control-regex -- namerno odstranjujemo kontrolne znake
  return s.replace(/[\x00-\x1f\x7f]/g, " ").trim();
};

const emit = (level: Level, name: string, msg: string): void => {
  if (LEVEL_NUM[level] < minLevel()) return;
  const ts = new Date().toISOString();
  const line = `${fmtTime(ts)} ${level} - Correlation: - [${SERVICE} ${name}] - ${sanitize(msg)}`;
  if (process.env.NODE_ENV !== "test") {
    process.stdout.write(line + "\n");
  }
};

export const logger = {
  debug: (name: string, msg: string) => emit("DEBUG", name, msg),
  info: (name: string, msg: string) => emit("INFO", name, msg),
  warn: (name: string, msg: string) => emit("WARN", name, msg),
  error: (name: string, msg: string) => emit("ERROR", name, msg),
};
