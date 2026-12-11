import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { GatewayError, LogEvent, LogImport, logsApi } from "../api/client";
import { getErrorMessage } from "../api/errors";
import { useAuth } from "../auth/AuthContext";
import NavBar from "../components/NavBar";
import { TraceHint } from "../components/TraceHint";
import { formatDateTime, shortId } from "../format";

const PAGE = 100;
const dayOffset = (days: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const errorText = (err: unknown) =>
  err instanceof GatewayError ? getErrorMessage(err.body.code) : "Napaka.";

const LEVEL_CLASS: Record<string, string> = {
  DEBUG: "badge badge-stale",
  INFO: "badge badge-active",
  WARN: "badge badge-expiring",
  ERROR: "badge badge-expired",
};

export default function LogsPage() {
  const { role } = useAuth();
  const [params, setParams] = useSearchParams();
  const [from, setFrom] = useState(params.get("from") ?? dayOffset(0));
  const [to, setTo] = useState(params.get("to") ?? dayOffset(0));
  const [correlationId, setCorrelationId] = useState(params.get("correlationId") ?? "");
  const [service, setService] = useState(params.get("service") ?? "");
  const [level, setLevel] = useState(params.get("level") ?? "");
  const [offset, setOffset] = useState(0);
  const [events, setEvents] = useState<LogEvent[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorTrace, setErrorTrace] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [lastImport, setLastImport] = useState<LogImport | null>(null);
  const seq = useRef(0);

  const load = useCallback(() => {
    const mine = ++seq.current;
    setLoading(true);
    setError(null);
    setErrorTrace(null);
    logsApi
      .list({
        from,
        to,
        correlationId: correlationId || undefined,
        service: service || undefined,
        level: level || undefined,
        limit: PAGE,
        offset,
      })
      .then((res) => {
        if (mine !== seq.current) return;
        setEvents(res.items ?? []);
        setTotal(res.total ?? 0);
      })
      .catch((err) => {
        if (mine !== seq.current) return;
        setError(errorText(err));
        if (err instanceof GatewayError) setErrorTrace(err.body.traceId);
      })
      .finally(() => mine === seq.current && setLoading(false));
  }, [from, to, correlationId, service, level, offset]);

  useEffect(() => {
    load();
  }, [load]);

  // Posodobimo URL, da se filter deli; samo ob spremembi filtrov (ne offset-a).
  useEffect(() => {
    const next = new URLSearchParams();
    if (from) next.set("from", from);
    if (to) next.set("to", to);
    if (correlationId) next.set("correlationId", correlationId);
    if (service) next.set("service", service);
    if (level) next.set("level", level);
    setParams(next, { replace: true });
  }, [from, to, correlationId, service, level, setParams]);

  const importQueue = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await logsApi.importQueue();
      setLastImport(res);
      toast.success(
        `Uvoz zaključen: ${res.imported} novih, ${res.duplicates} ponovitev, v vrsti še ${res.remaining}.`,
      );
      load();
    } catch (err) {
      setError(errorText(err));
      if (err instanceof GatewayError) setErrorTrace(err.body.traceId);
    } finally {
      setBusy(false);
    }
  };

  const deleteAll = async () => {
    if (!confirm("Res izbrišem vse dnevnike? Tega ni mogoče razveljaviti.")) return;
    setBusy(true);
    setError(null);
    try {
      await logsApi.deleteAll();
      toast.success("Dnevniki so izbrisani.");
      load();
    } catch (err) {
      setError(errorText(err));
      if (err instanceof GatewayError) setErrorTrace(err.body.traceId);
    } finally {
      setBusy(false);
    }
  };

  const filterByCorrelation = (id: string) => {
    setCorrelationId(id);
    setOffset(0);
  };

  const pages = Math.max(1, Math.ceil(total / PAGE));

  // VIEWER sploh ne sme biti tukaj; v NavBar je povezava skrita, direkten obisk pokaže sporočilo.
  if (role && role !== "ADMIN") {
    return (
      <div className="page">
        <NavBar title="Dnevniki" />
        <p role="alert" className="alert alert-error">
          Nimate pravic za ogled dnevnikov.
        </p>
      </div>
    );
  }

  return (
    <div className="page">
      <NavBar title="Dnevniki" />

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="filters">
          <div className="form-group">
            <label htmlFor="logs-from">Od</label>
            <input
              id="logs-from"
              type="date"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setOffset(0);
              }}
            />
          </div>
          <div className="form-group">
            <label htmlFor="logs-to">Do</label>
            <input
              id="logs-to"
              type="date"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                setOffset(0);
              }}
            />
          </div>
          <div className="form-group">
            <label htmlFor="logs-cid">Correlation ID</label>
            <input
              id="logs-cid"
              value={correlationId}
              onChange={(e) => {
                setCorrelationId(e.target.value);
                setOffset(0);
              }}
              placeholder="UUID"
            />
          </div>
          <div className="form-group">
            <label htmlFor="logs-svc">Storitev</label>
            <input
              id="logs-svc"
              value={service}
              onChange={(e) => {
                setService(e.target.value);
                setOffset(0);
              }}
              placeholder="npr. gateway"
            />
          </div>
          <div className="form-group">
            <label htmlFor="logs-level">Nivo</label>
            <select
              id="logs-level"
              value={level}
              onChange={(e) => {
                setLevel(e.target.value);
                setOffset(0);
              }}
            >
              <option value="">Vsi</option>
              <option value="DEBUG">DEBUG</option>
              <option value="INFO">INFO</option>
              <option value="WARN">WARN</option>
              <option value="ERROR">ERROR</option>
            </select>
          </div>
        </div>
        <div className="flex-row" style={{ marginTop: 8, gap: 8 }}>
          <button type="button" className="primary" disabled={busy} onClick={importQueue}>
            Uvozi iz vrste
          </button>
          <button type="button" className="danger" disabled={busy} onClick={deleteAll}>
            Izbriši vse
          </button>
          {lastImport && (
            <span style={{ color: "var(--text-secondary)" }}>
              Zadnji uvoz: {lastImport.imported} novih, {lastImport.duplicates} ponovitev, v vrsti
              še {lastImport.remaining}.
            </span>
          )}
        </div>
      </div>

      {error && (
        <div role="alert" className="alert alert-error">
          <p>{error}</p>
          {errorTrace && <TraceHint traceId={errorTrace} variant="block" />}
        </div>
      )}
      {loading && <p style={{ color: "var(--text-secondary)" }}>Nalagam ...</p>}
      {!loading && !error && events.length === 0 && <p>Za izbrane filtre ni zapisov.</p>}

      {events.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Čas</th>
                <th>Nivo</th>
                <th>Storitev</th>
                <th>URL</th>
                <th>Correlation</th>
                <th>Sporočilo</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e, i) => (
                <tr key={`${e.timestamp}-${i}`}>
                  <td>{formatDateTime(e.timestamp)}</td>
                  <td>
                    <span className={LEVEL_CLASS[e.level] ?? "badge"}>{e.level}</span>
                  </td>
                  <td>{e.service}</td>
                  <td style={{ fontFamily: "monospace", fontSize: "0.8rem" }}>{e.url ?? "—"}</td>
                  <td>
                    {e.correlationId ? (
                      <button
                        type="button"
                        onClick={() => filterByCorrelation(e.correlationId as string)}
                        title={e.correlationId}
                        style={{ fontFamily: "monospace", fontSize: "0.8rem" }}
                      >
                        {shortId(e.correlationId)}
                      </button>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td style={{ maxWidth: 480 }}>{e.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <div className="flex-row" style={{ marginTop: 12 }}>
          <button disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>
            Prejšnja
          </button>
          <span style={{ alignSelf: "center" }}>
            Stran {Math.floor(offset / PAGE) + 1} od {pages}
          </span>
          <button disabled={offset + PAGE >= total} onClick={() => setOffset(offset + PAGE)}>
            Naslednja
          </button>
        </div>
      )}
    </div>
  );
}
