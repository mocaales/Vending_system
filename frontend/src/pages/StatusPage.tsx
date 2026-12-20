import * as React from "react";
import { Link } from "react-router-dom";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fetchStatus, StatusEntry, StatusList } from "../api/monitors";
import { formatDateTime } from "../format";

const REFRESH_MS = 15_000;
const REQUEST_TIMEOUT_MS = 90_000;
const WAKEUP_HINT_MS = 5_000;

type SectionState =
  | { kind: "not-configured" }
  | { kind: "loading"; slow: boolean }
  | { kind: "data"; data: StatusList; stale: boolean }
  | { kind: "error"; message: string; lastData: StatusList | null };

interface MonitorSpec {
  id: "ales" | "nejc" | "darko";
  title: string;
  url: string;
}

const describeStatus = (s: StatusEntry): { label: string; className: string } => {
  // Besedilo in barva skupaj (ne samo barva), ker barva same ne nosi pomena.
  if (s.status === "UP") return { label: "Deluje", className: "badge badge-active" };
  if (s.zadnjiHeartbeat === null)
    return { label: "Še ni javila", className: "badge badge-inactive" };
  return { label: "Ne deluje", className: "badge badge-unavailable" };
};

const countUp = (list: StatusList): { up: number; total: number } => ({
  up: list.storitve.filter((s) => s.status === "UP").length,
  total: list.storitve.length,
});

const useVisible = (): boolean => {
  const [visible, setVisible] = useState(
    typeof document === "undefined" ? true : document.visibilityState !== "hidden",
  );
  useEffect(() => {
    if (typeof document === "undefined") return;
    const onChange = () => setVisible(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);
  return visible;
};

interface SectionProps {
  spec: MonitorSpec;
}

function MonitorSection({ spec }: SectionProps) {
  const [state, setState] = useState<SectionState>(() =>
    spec.url ? { kind: "loading", slow: false } : { kind: "not-configured" },
  );
  const lastDataRef = useRef<StatusList | null>(null);
  const inflightRef = useRef<AbortController | null>(null);
  const visible = useVisible();

  const load = useCallback(
    async (manual: boolean) => {
      if (!spec.url) return;
      if (inflightRef.current) return; // nikoli dve hkratni zahtevi
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      const slowTimer = setTimeout(() => {
        setState((prev) => (prev.kind === "loading" ? { kind: "loading", slow: true } : prev));
      }, WAKEUP_HINT_MS);
      inflightRef.current = controller;
      if (manual || !lastDataRef.current) {
        setState({ kind: "loading", slow: false });
      }
      try {
        const data = await fetchStatus(spec.url, controller.signal);
        lastDataRef.current = data;
        setState({ kind: "data", data, stale: false });
      } catch (err) {
        const message = (err as Error).message || "Monitor ni dosegljiv";
        setState({ kind: "error", message, lastData: lastDataRef.current });
      } finally {
        clearTimeout(timer);
        clearTimeout(slowTimer);
        inflightRef.current = null;
      }
    },
    [spec.url],
  );

  // `visible` beremo prek ref v intervalu, da sprememba zavihka ne ustvarja novega intervala.
  const visibleRef = useRef(visible);
  visibleRef.current = visible;

  useEffect(() => {
    if (!spec.url) return;
    void load(false);
    const iv = setInterval(() => {
      if (!visibleRef.current) return;
      if (inflightRef.current) return;
      void load(false);
    }, REFRESH_MS);
    return () => {
      clearInterval(iv);
      inflightRef.current?.abort();
    };
  }, [spec.url, load]);

  return (
    <section
      className="card"
      style={{ marginBottom: 16 }}
      aria-label={`Monitor ${spec.title}`}
      data-monitor={spec.id}
    >
      <h2 style={{ marginBottom: 12 }}>Monitor {spec.title}</h2>
      {renderBody(state, () => void load(true))}
    </section>
  );
}

function renderBody(state: SectionState, retry: () => void): React.ReactElement {
  if (state.kind === "not-configured") {
    return (
      <p role="status" style={{ color: "var(--text-secondary)" }}>
        Monitor ni nastavljen.
      </p>
    );
  }
  if (state.kind === "loading") {
    return (
      <p role="status" aria-live="polite" style={{ color: "var(--text-secondary)" }}>
        {state.slow ? "Monitor se prebuja, to lahko traja približno minuto…" : "Nalagam…"}
      </p>
    );
  }
  if (state.kind === "error") {
    return (
      <>
        <div role="alert" className="alert alert-error" style={{ marginBottom: 12 }}>
          Monitor ni dosegljiv.
        </div>
        {state.lastData ? (
          <>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.875rem" }}>
              Prikazani so zadnji znani podatki z {formatDateTime(state.lastData.cas)}.
            </p>
            {renderTable(state.lastData)}
          </>
        ) : null}
        <button className="ghost" onClick={retry} style={{ marginTop: 12 }}>
          Poskusi znova
        </button>
      </>
    );
  }
  const { up, total } = countUp(state.data);
  return (
    <>
      <p style={{ marginBottom: 12 }}>
        <strong>
          {up} od {total}
        </strong>{" "}
        storitev deluje.
        {state.stale ? " (zastareli podatki)" : null}
      </p>
      {renderTable(state.data)}
    </>
  );
}

function renderTable(list: StatusList): React.ReactElement {
  return (
    <table>
      <thead>
        <tr>
          <th>Storitev</th>
          <th>Stanje</th>
          <th>Zadnji heartbeat</th>
          <th>Odzivni čas</th>
        </tr>
      </thead>
      <tbody>
        {list.storitve.map((s) => {
          const d = describeStatus(s);
          return (
            <tr key={s.imeStoritve}>
              <td>{s.imeStoritve}</td>
              <td>
                <span className={d.className}>{d.label}</span>
              </td>
              <td>{s.zadnjiHeartbeat ? formatDateTime(s.zadnjiHeartbeat) : "—"}</td>
              <td>{s.odzivniCasMs !== null ? `${s.odzivniCasMs} ms` : "—"}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export default function StatusPage() {
  const monitors = useMemo<MonitorSpec[]>(
    () => [
      { id: "ales", title: "Aleš", url: (import.meta.env.VITE_HEARTBEAT_URL_ALES ?? "").trim() },
      { id: "nejc", title: "Nejc", url: (import.meta.env.VITE_HEARTBEAT_URL_NEJC ?? "").trim() },
      { id: "darko", title: "Darko", url: (import.meta.env.VITE_HEARTBEAT_URL_DARKO ?? "").trim() },
    ],
    [],
  );

  return (
    <div className="page">
      <div className="page-header">
        <h1>Stanje storitev</h1>
        <nav className="nav" aria-label="Javna navigacija">
          <Link to="/login">Prijava</Link>
          <Link to="/map">Zemljevid</Link>
        </nav>
      </div>
      <p style={{ color: "var(--text-secondary)", marginBottom: 16 }}>
        Ta stran je javna in neodvisna od prehoda (gateway). Vsaka sekcija bere svoj monitor
        neposredno; če monitor ni dosegljiv, to <strong>ne pomeni</strong>, da so storitve
        ustavljene.
      </p>
      {monitors.map((m) => (
        <MonitorSection key={m.id} spec={m} />
      ))}
    </div>
  );
}
