import { useCallback, useEffect, useMemo, useState } from "react";
import {
  DailyStatsOut,
  DayTotals,
  exportSalesCsv,
  GatewayError,
  MachineOut,
  machinesApi,
  salesApi,
} from "../api/client";
import { getErrorMessage } from "../api/errors";
import { useProductNames } from "../api/useProductNames";
import NavBar from "../components/NavBar";
import { formatMoney } from "../format";

// Omejitev storitve Sales: največ 92 dni (vključno z `from`).
const MAX_WINDOW_DAYS = 92;
const PRESETS = [
  { label: "Zadnjih 7 dni", days: 6 },
  { label: "Zadnjih 30 dni", days: 29 },
  { label: "Zadnjih 90 dni", days: 89 },
] as const;
const errorText = (err: unknown) =>
  err instanceof GatewayError ? getErrorMessage(err.body.code) : "Napaka.";

const dayOffset = (days: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const diffDays = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;

export default function ReportsPage() {
  const [from, setFrom] = useState(dayOffset(-29));
  const [to, setTo] = useState(dayOffset(0));
  const [machineId, setMachineId] = useState("");
  const [machines, setMachines] = useState<MachineOut[]>([]);
  const [stats, setStats] = useState<DailyStatsOut | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    machinesApi
      .list()
      .then((res) => setMachines(res.items))
      .catch(() => setMachines([]));
  }, []);

  const windowDays = useMemo(() => diffDays(from, to), [from, to]);
  const windowTooLong = windowDays > MAX_WINDOW_DAYS;
  const windowInvalid = Date.parse(from) > Date.parse(to);

  const load = useCallback(() => {
    if (windowTooLong || windowInvalid) return;
    setLoading(true);
    setLoadFailed(false);
    salesApi
      .dailyStats({ from, to, machineId: machineId || undefined })
      .then(setStats)
      .catch(() => setLoadFailed(true))
      .finally(() => setLoading(false));
  }, [from, to, machineId, windowTooLong, windowInvalid]);

  useEffect(() => {
    load();
  }, [load]);

  const topProductIds = useMemo(() => {
    if (!stats) return [];
    const byProduct = new Map<string, number>();
    for (const p of stats.products)
      byProduct.set(p.productId, (byProduct.get(p.productId) ?? 0) + p.quantity);
    return [...byProduct.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([id]) => id);
  }, [stats]);
  const productNames = useProductNames(topProductIds);

  const topProducts = useMemo(() => {
    if (!stats) return [];
    const totals = new Map<
      string,
      { productId: string; quantity: number; turnover: number; currency: string }
    >();
    for (const p of stats.products) {
      const t = totals.get(p.productId) ?? {
        productId: p.productId,
        quantity: 0,
        turnover: 0,
        currency: "EUR",
      };
      t.quantity += p.quantity;
      t.turnover += Number(p.turnover);
      totals.set(p.productId, t);
    }
    return topProductIds.map((id) => totals.get(id)!);
  }, [stats, topProductIds]);

  const maxTurnover = useMemo(() => {
    if (!stats) return 0;
    const byDay = new Map<string, number>();
    for (const d of stats.days) byDay.set(d.date, (byDay.get(d.date) ?? 0) + Number(d.turnover));
    return Math.max(0, ...byDay.values());
  }, [stats]);
  const byDay = useMemo(() => {
    if (!stats) return [];
    const grouped = new Map<string, DayTotals[]>();
    for (const d of stats.days) {
      const list = grouped.get(d.date) ?? [];
      list.push(d);
      grouped.set(d.date, list);
    }
    return [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [stats]);

  const handlePreset = (days: number) => {
    setFrom(dayOffset(-days));
    setTo(dayOffset(0));
  };
  const handleExport = async () => {
    if (windowTooLong || windowInvalid) return;
    setExporting(true);
    setExportError(null);
    try {
      const { blob, filename } = await exportSalesCsv({
        from,
        to,
        machineId: machineId || undefined,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(errorText(err));
    } finally {
      setExporting(false);
    }
  };

  const currency = stats?.days[0]?.currency ?? "EUR";

  return (
    <div className="page">
      <NavBar title="Poročila o prodaji" />

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="flex-row" style={{ flexWrap: "wrap", gap: 8 }}>
          {PRESETS.map((p) => (
            <button key={p.days} type="button" onClick={() => handlePreset(p.days)}>
              {p.label}
            </button>
          ))}
        </div>
        <div className="filters" style={{ marginTop: 8 }}>
          <div className="form-group">
            <label htmlFor="rep-from">Od</label>
            <input
              id="rep-from"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label htmlFor="rep-to">Do</label>
            <input id="rep-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div className="form-group">
            <label htmlFor="rep-machine">Avtomat</label>
            <select
              id="rep-machine"
              value={machineId}
              onChange={(e) => setMachineId(e.target.value)}
            >
              <option value="">Vsi</option>
              {machines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            className="primary"
            disabled={exporting || windowTooLong || windowInvalid}
            onClick={handleExport}
          >
            {exporting ? "Prenašam ..." : "Prenesi CSV"}
          </button>
        </div>
        {windowTooLong && (
          <p role="alert" className="alert alert-error">
            Obdobje naj ne presega {MAX_WINDOW_DAYS} dni (izbrano: {windowDays}).
          </p>
        )}
        {windowInvalid && (
          <p role="alert" className="alert alert-error">
            Datum »Do« mora biti enak ali večji od »Od«.
          </p>
        )}
        {exportError && (
          <p role="alert" className="alert alert-error">
            {exportError}
          </p>
        )}
      </div>

      {loading && <p style={{ color: "var(--text-secondary)" }}>Nalagam ...</p>}
      {loadFailed && (
        <div role="alert" className="alert alert-error">
          <p>Statistike ni bilo mogoče naložiti.</p>
          <button onClick={load}>Poskusi znova</button>
        </div>
      )}

      {stats && !loading && !loadFailed && (
        <>
          <section aria-labelledby="chart-title">
            <h2 id="chart-title">Promet po dneh</h2>
            {maxTurnover === 0 ? (
              <p>V izbranem obdobju ni prodaje.</p>
            ) : (
              <ol
                className="bar-chart"
                aria-label="Promet po dneh"
                style={{ listStyle: "none", margin: 0, padding: 0 }}
              >
                {byDay.map(([date, rows]) => {
                  const dayTotal = rows.reduce((s, r) => s + Number(r.turnover), 0);
                  const height = maxTurnover > 0 ? (dayTotal / maxTurnover) * 120 : 0;
                  return (
                    <li
                      key={date}
                      style={{
                        display: "inline-block",
                        margin: "0 4px",
                        verticalAlign: "bottom",
                        textAlign: "center",
                      }}
                    >
                      <div
                        role="img"
                        aria-label={`${date}: ${formatMoney(String(dayTotal), currency)}`}
                        style={{
                          width: 18,
                          height: Math.max(2, height),
                          background: "var(--primary, #1d4ed8)",
                        }}
                      />
                      <div style={{ fontSize: "0.7rem", color: "var(--text-secondary)" }}>
                        {date.slice(5)}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          <section aria-labelledby="top-title" style={{ marginTop: 24 }}>
            <h2 id="top-title">Najbolje prodajani v obdobju</h2>
            {topProducts.length === 0 ? (
              <p>V izbranem obdobju ni prodaje.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Izdelek</th>
                      <th>Kosov</th>
                      <th>Promet</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topProducts.map((p) => (
                      <tr key={p.productId}>
                        <td>{productNames[p.productId] ?? p.productId.slice(0, 8)}</td>
                        <td>{p.quantity}</td>
                        <td>{formatMoney(String(p.turnover), currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
