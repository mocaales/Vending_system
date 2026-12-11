import { useEffect, useRef, useState } from "react";

// Pogodba (docs/03 §9, openapi `GET /api/v1/operator/events`): tok `text/event-stream`
// z Authorization: Bearer; EventSource ne podpira glav, zato uporabljamo fetch+ReadableStream.

export interface AlertEvent {
  alertId: string;
  machineId: string;
  type: string;
  status: "ACTIVE" | "RESOLVED";
  acknowledged: boolean;
}
export interface SaleEvent {
  saleId: string;
  machineId: string;
  occurredAt: string;
}
export interface DegradedEvent {
  service: "monitoring" | "sales";
}
export type OperatorEvent =
  | { kind: "alert"; data: AlertEvent }
  | { kind: "sale"; data: SaleEvent }
  | { kind: "degraded"; data: DegradedEvent }
  | { kind: "heartbeat"; data: { ts: string } };

// Backoff po prekinitvi; prvi poskus hiter, nato eksponentno z zgornjo mejo.
const RECONNECT_MS = [1_000, 2_000, 5_000, 10_000, 20_000];
const url = () => (import.meta.env.VITE_API_URL ?? "") + "/api/v1/operator/events";

interface SseLine {
  event?: string;
  data?: string;
}

// Vsak "event" blok je več vrstic: event: X, data: Y, prazna vrstica konča blok.
function parseFrame(block: string): SseLine {
  const out: SseLine = {};
  for (const raw of block.split("\n")) {
    const line = raw.trimEnd();
    if (!line || line.startsWith(":")) continue;
    const idx = line.indexOf(":");
    const field = idx === -1 ? line : line.slice(0, idx);
    const value = idx === -1 ? "" : line.slice(idx + 1).replace(/^ /, "");
    if (field === "event") out.event = value;
    else if (field === "data") out.data = (out.data ? out.data + "\n" : "") + value;
  }
  return out;
}

// Nizkonivojski izvajalec toka: odpre povezavo, razčleni dogodke, kliče `onEvent`,
// ob prekinitvi ponovno poskusi. Testi uporabljajo neposredno prek mock `fetch`.
export async function runEventStream(
  signal: AbortSignal,
  token: () => string | null,
  handlers: {
    onEvent: (ev: OperatorEvent) => void;
    onOpen: () => void;
    onClose: (reason: "unauthorized" | "retry") => void;
  },
): Promise<void> {
  let attempt = 0;
  while (!signal.aborted) {
    const t = token();
    if (!t) {
      handlers.onClose("unauthorized");
      return;
    }
    try {
      const res = await fetch(url(), {
        signal,
        headers: { Authorization: `Bearer ${t}`, Accept: "text/event-stream" },
      });
      if (res.status === 401) {
        handlers.onClose("unauthorized");
        return;
      }
      if (!res.ok || !res.body) throw new Error(`stream ${res.status}`);
      handlers.onOpen();
      attempt = 0;
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        // Splošen SSE separator: dvojni newline. Normaliziramo \r\n v \n.
        buffer = buffer.replace(/\r\n/g, "\n");
        let sep: number;
        while ((sep = buffer.indexOf("\n\n")) !== -1) {
          const block = buffer.slice(0, sep);
          buffer = buffer.slice(sep + 2);
          const frame = parseFrame(block);
          if (!frame.event || !frame.data) continue;
          try {
            const parsed = JSON.parse(frame.data) as unknown;
            const ev = { kind: frame.event, data: parsed } as OperatorEvent;
            if (
              ev.kind === "alert" ||
              ev.kind === "sale" ||
              ev.kind === "degraded" ||
              ev.kind === "heartbeat"
            )
              handlers.onEvent(ev);
          } catch {
            // nepravilen json: tiho ignoriramo en okvir, tok teče dalje
          }
        }
      }
    } catch {
      // omrežna napaka ali prekinjen tok
    }
    if (signal.aborted) return;
    handlers.onClose("retry");
    const delay = RECONNECT_MS[Math.min(attempt, RECONNECT_MS.length - 1)];
    attempt++;
    await new Promise((r) => setTimeout(r, delay));
  }
}

export interface UseEventsState {
  connected: boolean;
  degraded: Set<"monitoring" | "sales">;
}

/**
 * React hook, ki odpre `GET /api/v1/operator/events` in kliče `onEvent` za
 * vsak nov dogodek. Vrne `connected` indikator za prikaz »v živo« / »brez povezave«.
 */
export function useOperatorEvents(onEvent: (ev: OperatorEvent) => void): UseEventsState {
  const [connected, setConnected] = useState(false);
  const [degraded, setDegraded] = useState<Set<"monitoring" | "sales">>(new Set());
  const handlerRef = useRef(onEvent);
  handlerRef.current = onEvent;

  useEffect(() => {
    const controller = new AbortController();
    void runEventStream(controller.signal, () => sessionStorage.getItem("accessToken"), {
      onOpen: () => setConnected(true),
      onClose: (reason) => {
        setConnected(false);
        if (reason === "unauthorized") controller.abort();
      },
      onEvent: (ev) => {
        if (ev.kind === "degraded") {
          setDegraded((prev) => {
            const next = new Set(prev);
            next.add(ev.data.service);
            return next;
          });
        }
        handlerRef.current(ev);
      },
    });
    return () => controller.abort();
  }, []);

  return { connected, degraded };
}
