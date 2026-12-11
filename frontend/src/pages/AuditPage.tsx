import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { AuditEvent, auditApi, GatewayError, operatorsApi, OperatorOut } from "../api/client";
import { getErrorMessage } from "../api/errors";
import NavBar from "../components/NavBar";
import { formatDateTime, shortId } from "../format";

const PAGE = 50;
const errorText = (err: unknown) =>
  err instanceof GatewayError ? getErrorMessage(err.body.code) : "Napaka.";

/** Preprost prevod metode in poti v berljivo akcijo; manjkajoče ostanejo surova. */
const actionLabel = (method: string, path: string): string => {
  const p = path.replace(/^\/api\/v1\//, "/");
  const RULES: Array<[RegExp, string, string]> = [
    [/^\/machines\/[\w-]+\/status$/, "PUT", "Sprememba stanja avtomata"],
    [/^\/machines\/[\w-]+\/keys$/, "POST", "Nov ključ avtomata"],
    [/^\/machines\/[\w-]+\/keys\/[\w-]+$/, "DELETE", "Preklic ključa"],
    [/^\/machines\/[\w-]+$/, "PUT", "Urejanje avtomata"],
    [/^\/machines\/[\w-]+$/, "DELETE", "Umik avtomata"],
    [/^\/machines$/, "POST", "Nov avtomat"],
    [/^\/operators\/[\w-]+\/password$/, "PUT", "Ponastavitev gesla operaterja"],
    [/^\/operators\/[\w-]+$/, "PUT", "Urejanje operaterja"],
    [/^\/operators\/[\w-]+$/, "DELETE", "Deaktivacija operaterja"],
    [/^\/operators$/, "POST", "Nov operater"],
    [/^\/thresholds\/[\w-]+$/, "PUT", "Spreminjanje pragov"],
    [/^\/thresholds\/[\w-]+$/, "DELETE", "Ponastavitev pragov"],
    [/^\/products\/[\w-]+$/, "PUT", "Urejanje izdelka"],
    [/^\/products\/[\w-]+$/, "DELETE", "Arhiviranje izdelka"],
    [/^\/products$/, "POST", "Nov izdelek"],
    [/^\/categories\/[\w-]+$/, "PUT", "Urejanje kategorije"],
    [/^\/categories\/[\w-]+$/, "DELETE", "Brisanje kategorije"],
    [/^\/categories$/, "POST", "Nova kategorija"],
    [/^\/inventory\/[\w-]+\/[\w-]+$/, "PUT", "Nastavitev predala"],
    [/^\/inventory\/[\w-]+\/[\w-]+$/, "DELETE", "Izpraznitev predala"],
    [/^\/inventory\/[\w-]+\/[\w-]+\/threshold$/, "PUT", "Prag predala"],
    [/^\/inventory\/refill$/, "POST", "Polnitev predala"],
    [/^\/inventory\/expired$/, "DELETE", "Odpis poteklega"],
    [/^\/sales\/[\w-]+\/reconciliation$/, "PUT", "Zaprtje neskladja"],
    [/^\/sales\/closings$/, "POST", "Nov dnevni zaključek"],
    [/^\/sales\/closings\/[\w-]+$/, "PUT", "Urejanje zaključka"],
    [/^\/sales\/closings\/[\w-]+$/, "DELETE", "Brisanje zaključka"],
    [/^\/auth\/login$/, "POST", "Prijava"],
    [/^\/auth\/session$/, "DELETE", "Odjava"],
    [/^\/auth\/password$/, "PUT", "Sprememba lastnega gesla"],
  ];
  for (const [rx, m, label] of RULES) if (rx.test(p) && method === m) return label;
  return `${method} ${p}`;
};

const statusBadge = (code: number) => {
  if (code >= 200 && code < 300) return "badge-active";
  if (code >= 400 && code < 500) return "badge-stale";
  return "badge-inactive";
};

export default function AuditPage() {
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [operators, setOperators] = useState<OperatorOut[]>([]);
  const [operatorId, setOperatorId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [offset, setOffset] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    operatorsApi
      .list()
      .then((res) => setOperators(res.items))
      .catch(() => setOperators([]));
  }, []);

  const load = useCallback(() => {
    const mine = ++seq.current;
    setLoading(true);
    setError(null);
    auditApi
      .list({
        operatorId: operatorId || undefined,
        from: from ? new Date(`${from}T00:00:00`).toISOString() : undefined,
        to: to ? new Date(`${to}T23:59:59`).toISOString() : undefined,
        limit: PAGE,
        offset,
      })
      .then((res) => {
        if (mine !== seq.current) return;
        setEvents(res.items);
        setTotal(res.total);
      })
      .catch((err) => mine === seq.current && setError(errorText(err)))
      .finally(() => mine === seq.current && setLoading(false));
  }, [operatorId, from, to, offset]);

  useEffect(() => {
    load();
  }, [load]);

  const onFilter = useCallback(() => setOffset(0), []);
  const nameOf = (id: string) => operators.find((o) => o.id === id)?.name ?? id.slice(0, 8);
  const pages = useMemo(() => Math.ceil(total / PAGE), [total]);

  const copyTrace = async (id: string | null) => {
    if (!id) return;
    try {
      await navigator.clipboard.writeText(id);
      toast.success("Trace ID kopiran.");
    } catch {
      toast.error("Kopiranja ni bilo mogoče izvesti.");
    }
  };

  return (
    <div className="page">
      <NavBar title="Revizijska sled" />

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="filters">
          <div className="form-group">
            <label htmlFor="audit-op">Operater</label>
            <select
              id="audit-op"
              value={operatorId}
              onChange={(e) => {
                setOperatorId(e.target.value);
                onFilter();
              }}
            >
              <option value="">Vsi</option>
              {operators.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} ({o.email})
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label htmlFor="audit-from">Od</label>
            <input
              id="audit-from"
              type="date"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                onFilter();
              }}
            />
          </div>
          <div className="form-group">
            <label htmlFor="audit-to">Do</label>
            <input
              id="audit-to"
              type="date"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                onFilter();
              }}
            />
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="alert alert-error">
          {error}
        </div>
      )}
      {loading && <p style={{ color: "var(--text-secondary)" }}>Nalagam ...</p>}
      {!loading && !error && events.length === 0 && <p>Za izbrane filtre ni dogodkov.</p>}

      {events.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Čas</th>
                <th>Operater</th>
                <th>Dejanje</th>
                <th>Status</th>
                <th>Pot</th>
                <th>Trace</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id}>
                  <td>{formatDateTime(e.occurredAt)}</td>
                  <td>
                    {nameOf(e.operatorId)} <br />
                    <small style={{ color: "var(--text-secondary)" }}>{e.operatorEmail}</small>
                  </td>
                  <td>{actionLabel(e.method, e.path)}</td>
                  <td>
                    <span className={`badge ${statusBadge(e.statusCode)}`}>{e.statusCode}</span>
                  </td>
                  <td style={{ fontFamily: "monospace", fontSize: "0.85rem" }}>
                    {e.method} {e.path}
                  </td>
                  <td>
                    {e.traceId ? (
                      <button type="button" onClick={() => copyTrace(e.traceId)} title={e.traceId}>
                        {shortId(e.traceId)}
                      </button>
                    ) : (
                      "—"
                    )}
                  </td>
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
