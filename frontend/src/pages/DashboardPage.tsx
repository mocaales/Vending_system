import { useCallback, useEffect, useRef, useState } from "react";
import { operatorViewsApi, DashboardOut } from "../api/client";
import { useProductNames } from "../api/useProductNames";
import AlertTable from "../components/AlertTable";
import NavBar from "../components/NavBar";
import SectionCard from "../components/SectionCard";
import { formatMoney } from "../format";

const REFRESH_MS = 30_000;
const muted = { color: "var(--text-secondary)" } as const;

export default function DashboardPage() {
  const [data, setData] = useState<DashboardOut | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const seq = useRef(0);

  const load = useCallback(() => {
    const mine = ++seq.current;
    operatorViewsApi
      .dashboard()
      .then((d) => {
        if (mine !== seq.current) return;
        setData(d);
        setFailed(false);
      })
      .catch(() => {
        if (mine === seq.current) setFailed(true);
      })
      .finally(() => {
        if (mine === seq.current) setLoading(false);
      });
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  const topIds = data?.sales.data?.topProducts.map((p) => p.productId) ?? [];
  const productNames = useProductNames(topIds);
  const machineNames: Record<string, string> = {};
  for (const m of data?.machines.data?.items ?? []) machineNames[m.id] = m.name;

  return (
    <div className="page">
      <NavBar title="Nadzorna plošča" />
      <div className="flex-row" style={{ marginBottom: 16 }}>
        <button onClick={load}>Osveži</button>
      </div>

      {loading && <p style={muted}>Nalagam …</p>}
      {failed && (
        <div role="alert" className="alert alert-error">
          Nadzorne plošče ni bilo mogoče naložiti. <button onClick={load}>Poskusi znova</button>
        </div>
      )}

      {data && (
        <>
          <div className="grid-3">
            <SectionCard title="Avtomati" section={data.machines}>
              {(d) => (
                <p style={{ fontSize: "1.1rem", fontWeight: 600 }}>
                  {d.total} skupaj · aktivnih {d.items.filter((m) => m.status === "ACTIVE").length}{" "}
                  · v servisu {d.items.filter((m) => m.status === "SERVICE").length}
                </p>
              )}
            </SectionCard>
            <SectionCard title="Današnja prodaja (UTC)" section={data.sales}>
              {(d) => (
                <>
                  {d.totals.length === 0 ? (
                    <p>Danes še ni prodaj.</p>
                  ) : (
                    d.totals.map((t) => (
                      <p key={t.currency} style={{ fontWeight: 600 }}>
                        {t.salesCount} prodaj · {t.quantity} kosov ·{" "}
                        {formatMoney(t.turnover, t.currency)}
                      </p>
                    ))
                  )}
                  {d.topProducts.length > 0 && (
                    <>
                      <h3 style={{ margin: "12px 0 4px" }}>Najbolje prodajani</h3>
                      <ul>
                        {d.topProducts.map((p) => (
                          <li key={p.productId}>
                            <strong>{productNames[p.productId]}</strong> · {p.quantity} kosov ·{" "}
                            {formatMoney(p.turnover, d.totals[0]?.currency ?? "EUR")}
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </>
              )}
            </SectionCard>
          </div>
          <div style={{ marginTop: 16 }}>
            <SectionCard title="Aktivni alarmi" section={data.alarms}>
              {(d) => (
                <>
                  <p style={{ marginBottom: 8 }}>{d.total} aktivnih</p>
                  <AlertTable
                    alerts={[...d.items]
                      .sort((a, b) => b.openedAt.localeCompare(a.openedAt))
                      .slice(0, 10)}
                    machineNames={machineNames}
                    onChanged={load}
                  />
                </>
              )}
            </SectionCard>
          </div>
        </>
      )}
    </div>
  );
}
