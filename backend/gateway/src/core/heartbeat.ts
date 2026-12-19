import { Pool } from "pg";
import { logger as defaultLogger } from "./logger";

export interface HeartbeatConfig {
  serviceName: string;
  apiKey: string;
  intervalSeconds: number;
  urls: Record<string, string>;
  /** zgornja meja za posamezno zahtevo; privzeto 10 s (pogodba §13.4) */
  requestTimeoutMs?: number;
}

export interface Target {
  name: string;
  endpoint: string;
}

interface Logger {
  info: (name: string, msg: string) => void;
  warn: (name: string, msg: string) => void;
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "host.docker.internal"]);

/**
 * `http` je dovoljen samo za lokalnega gostitelja (brez pike v imenu ali ena izmed
 * znanih lokalnih vrednosti). Javni monitor mora imeti `https`, ker glava z ključem
 * ne sme čez internet v jasnem besedilu (docs/03 §13.4).
 */
export const isLocalHost = (host: string): boolean => {
  if (LOCAL_HOSTS.has(host)) return true;
  if (/^127(\.\d{1,3}){3}$/.test(host)) return true;
  // enobesedno ime brez pike in brez IPv6 dvopičja
  return !host.includes(".") && !host.includes(":");
};

/**
 * Pretvori konfiguracijo v seznam ciljev. Prazen naslov preskoči, pri nastavljenih
 * naslovih brez ključa odda eno opozorilo in nikogar ne pošlje. Zapiše samo ime cilja
 * in razlog preskoka; naslova in ključa nikoli ne beleži.
 */
export const resolveTargets = (
  apiKey: string,
  urls: Record<string, string>,
  log: Logger = defaultLogger,
): Target[] => {
  const configured = Object.entries(urls)
    .filter(([, u]) => typeof u === "string" && u.trim().length > 0)
    .map(([name, u]) => [name, u.trim()] as const)
    .sort(([a], [b]) => a.localeCompare(b));
  if (configured.length === 0) return [];
  if (!apiKey) {
    log.warn(
      "gateway.heartbeat",
      "sending is off: HEARTBEAT_URL_* set but HEARTBEAT_API_KEY empty",
    );
    return [];
  }
  const result: Target[] = [];
  for (const [name, url] of configured) {
    const base = url.replace(/\/+$/, "");
    let u: URL;
    try {
      u = new URL(base);
    } catch {
      log.warn("gateway.heartbeat", `target '${name}' skipped: invalid URL`);
      continue;
    }
    if (u.protocol !== "http:" && u.protocol !== "https:") {
      log.warn("gateway.heartbeat", `target '${name}' skipped: not http(s)`);
      continue;
    }
    if (u.protocol === "http:" && !isLocalHost(u.hostname)) {
      log.warn("gateway.heartbeat", `target '${name}' skipped: public monitor needs https`);
      continue;
    }
    result.push({ name, endpoint: `${base}/heartbeats` });
  }
  return result;
};

export interface HeartbeatHandle {
  stop: () => void;
  /**
   * Izvede eno iteracijo in se razreši, ko so vsi klici obravnavani. Če cikel že teče
   * (sprožil ga je časovnik), vrne obstoječi promise (brez prekrivanja).
   */
  runCycle: () => Promise<void>;
  targets: Target[];
}

/**
 * Zažene pošiljatelja heartbeatov. Vrne handle z `stop()` in `runCycle()`.
 * Timer uporablja `unref()`, cikli se ne prekrivajo (join obstoječega).
 * Pokliči iz `server.ts` po `app.listen`, ne v `createApp`, da testi ne pošiljajo.
 */
export const startHeartbeat = (
  db: Pool,
  cfg: HeartbeatConfig,
  log: Logger = defaultLogger,
): HeartbeatHandle => {
  const targets = resolveTargets(cfg.apiKey, cfg.urls, log);
  const timeoutMs = cfg.requestTimeoutMs ?? 10_000;
  const failing = new Map<string, boolean>();

  let stopped = false;
  let timer: NodeJS.Timeout | null = null;
  let current: Promise<void> | null = null;

  const cycleOnce = async (): Promise<void> => {
    const started = performance.now();
    let status: "UP" | "DOWN" = "UP";
    try {
      await db.query("SELECT 1");
    } catch {
      status = "DOWN";
    }
    const odzivniCasMs = Math.min(600_000, Math.max(0, Math.round(performance.now() - started)));
    const body = JSON.stringify({
      imeStoritve: cfg.serviceName,
      status,
      odzivniCasMs,
    });
    await Promise.allSettled(
      targets.map((t) => sendOne(t, body, cfg.apiKey, timeoutMs, failing, () => stopped, log)),
    );
  };

  const runCycle = (): Promise<void> => {
    if (stopped || targets.length === 0) return Promise.resolve();
    if (current) return current;
    current = cycleOnce().finally(() => {
      current = null;
    });
    return current;
  };

  if (targets.length > 0) {
    log.info("gateway.heartbeat", `started for ${targets.length} monitor(s)`);
    // Takoj po zagonu izvedi prvi cikel (docs/03 §13.4) brez čakanja na časovnik.
    void runCycle();
    timer = setInterval(() => void runCycle(), cfg.intervalSeconds * 1000);
    timer.unref();
  }

  return {
    stop: () => {
      stopped = true;
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    },
    runCycle,
    targets,
  };
};

const sendOne = async (
  t: Target,
  body: string,
  apiKey: string,
  timeoutMs: number,
  failing: Map<string, boolean>,
  isStopped: () => boolean,
  log: Logger,
): Promise<void> => {
  try {
    const res = await fetch(t.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Heartbeat-Key": apiKey,
      },
      body,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.body) {
      await res.body.cancel().catch(() => undefined);
    }
    const ok = res.status >= 200 && res.status < 300;
    record(t.name, ok, `HTTP ${res.status}`, failing, isStopped, log);
  } catch (err) {
    const name = (err as Error).name || "Error";
    record(t.name, false, name, failing, isStopped, log);
  }
};

const record = (
  target: string,
  ok: boolean,
  detail: string,
  failing: Map<string, boolean>,
  isStopped: () => boolean,
  log: Logger,
): void => {
  if (isStopped()) return;
  if (ok) {
    if (failing.has(target)) {
      failing.delete(target);
      log.info("gateway.heartbeat", `target '${target}' recovered`);
    }
    return;
  }
  if (!failing.has(target)) {
    failing.set(target, true);
    log.warn("gateway.heartbeat", `target '${target}' failed: ${detail}`);
  }
};
