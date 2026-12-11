import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { operatorViewsApi, MachineOverviewOut, GatewayError } from "../api/client";
import { useProductNames } from "../api/useProductNames";
import AlertTable from "../components/AlertTable";
import NavBar from "../components/NavBar";
import SectionCard from "../components/SectionCard";
import { formatDateTime, machineStatusLabel, shortId } from "../format";

// Chart code is loaded on demand so the main bundle does not grow.
const TemperatureChartSection = lazy(() => import("../components/TemperatureChartSection"));

const REACHABILITY = { ONLINE: "Dosegljiv", OFFLINE: "Brez povezave", UNKNOWN: "Še ni meritev" };
const door = (s: "OPEN" | "CLOSED") => (s === "OPEN" ? "Odprta" : "Zaprta");
const ljubljanaToday = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Ljubljana" }).format(new Date());

export default function MachineOverviewPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<MachineOverviewOut | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);

  const load = useCallback(() => {
    if (!id) return;
    const mine = ++seq.current;
    operatorViewsApi
      .machineOverview(id)
      .then((d) => {
        if (mine !== seq.current) return;
        setData(d);
        setError(null);
      })
      .catch((err) => {
        if (mine !== seq.current) return;
        setError(
          err instanceof GatewayError && err.status === 404
            ? "Avtomat ni najden."
            : "Pregleda ni bilo mogoče naložiti.",
        );
      })
      .finally(() => {
        if (mine === seq.current) setLoading(false);
      });
  }, [id]);

  useEffect(load, [load]);

  const productNames = useProductNames(
    (data?.inventory.data?.items ?? []).flatMap((s) => (s.productId ? [s.productId] : [])),
  );

  const today = ljubljanaToday();

  return (
    <div className="page">
      <NavBar title="Pregled avtomata" />
      {loading && <p>Nalagam …</p>}
      {error && (
        <div role="alert" className="alert alert-error">
          {error} {error !== "Avtomat ni najden." && <button onClick={load}>Poskusi znova</button>}
        </div>
      )}
      <p className="actions" style={{ marginBottom: 16 }}>
        <Link to="/machines">Nazaj na avtomate</Link>
        <Link to={`/machines/${id}/keys`}>Ključi</Link>
        <Link to={`/machines/${id}/thresholds`}>Pragovi alarmov</Link>
      </p>
      {data && (
        <>
          <SectionCard title="Avtomat" section={data.machine}>
            {(m) => (
              <div>
                <h3>{m.name}</h3>
                <p>{m.address}</p>
                <p>Stanje: {machineStatusLabel(m.status)}</p>
                {m.status === "SERVICE" && (m.serviceUntil || m.statusReason) && (
                  <p style={{ color: "var(--text-secondary)" }}>
                    {m.serviceUntil && <>v servisu do {formatDateTime(m.serviceUntil)}</>}
                    {m.serviceUntil && m.statusReason && " – "}
                    {m.statusReason}
                  </p>
                )}
                <p>Predali: {m.slots.map((s) => s.slotCode).join(", ")}</p>
              </div>
            )}
          </SectionCard>

          <SectionCard title="Stanje" section={data.monitoring}>
            {(s) => (
              <div>
                <p>{REACHABILITY[s.reachability]}</p>
                {s.lastMeasurement && (
                  <p>
                    Zadnja meritev: {formatDateTime(s.lastMeasurement.observedAt)} ·{" "}
                    {s.lastMeasurement.temperatureC} °C · vrata {door(s.lastMeasurement.doorState)}
                  </p>
                )}
              </div>
            )}
          </SectionCard>

          {id && (
            <Suspense fallback={<p role="status">Nalagam graf …</p>}>
              <TemperatureChartSection
                machineId={id}
                thresholds={data.thresholds}
                measurements={data.measurements}
              />
            </Suspense>
          )}

          <SectionCard title="Meritve (zadnja ura)" section={data.measurements}>
            {(d) =>
              d.items.length === 0 ? (
                <p>V zadnji uri ni meritev.</p>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Čas</th>
                        <th>Temperatura</th>
                        <th>Vrata</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...d.items]
                        .reverse()
                        .slice(0, 20)
                        .map((m) => (
                          <tr key={m.measurementId}>
                            <td>{formatDateTime(m.observedAt)}</td>
                            <td>{m.temperatureC} °C</td>
                            <td>{door(m.doorState)}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )
            }
          </SectionCard>

          <SectionCard title="Pragovi" section={data.thresholds}>
            {(t) => (
              <div>
                <div className="table-wrap">
                  <table className="kv-table">
                    <tbody>
                      <tr>
                        <th>Najvišja temperatura (°C)</th>
                        <td>{t.maxTempC}</td>
                      </tr>
                      <tr>
                        <th>Ponastavitev (°C)</th>
                        <td>{t.resetTempC}</td>
                      </tr>
                      <tr>
                        <th>Zaporednih meritev</th>
                        <td>{t.consecutiveReadings}</td>
                      </tr>
                      <tr>
                        <th>Odprta vrata (s)</th>
                        <td>{t.doorOpenMaxSeconds}</td>
                      </tr>
                      <tr>
                        <th>Brez podatkov (s)</th>
                        <td>{t.noDataMaxSeconds}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                {t.isDefault && (
                  <p style={{ color: "var(--text-secondary)" }}>
                    Uporabljene so privzete vrednosti.
                  </p>
                )}
                <Link to={`/machines/${id}/thresholds`}>Uredi pragove</Link>
              </div>
            )}
          </SectionCard>

          <SectionCard title="Alarmi" section={data.alarms}>
            {(d) => <AlertTable alerts={d.items} onChanged={load} />}
          </SectionCard>

          <SectionCard title="Zaloga" section={data.inventory}>
            {(d) =>
              d.items.length === 0 ? (
                <p>Ni zaloge.</p>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Predal</th>
                        <th>Izdelek</th>
                        <th>Serija</th>
                        <th>Rok uporabe</th>
                        <th>Količina</th>
                        <th>Prag</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.items.map((s) => (
                        <tr key={s.slot}>
                          <td>{s.slot}</td>
                          {s.productId ? (
                            <>
                              <td>
                                {productNames[s.productId] ?? shortId(s.productId)}
                                {s.quantity <= s.lowStockThreshold && (
                                  <span className="badge badge-unavailable">nizka zaloga</span>
                                )}
                              </td>
                              <td>{s.batchCode}</td>
                              <td>
                                {s.expiryDate}
                                {s.expiryDate && s.expiryDate < today && (
                                  <span className="badge badge-unavailable">poteklo</span>
                                )}
                              </td>
                              <td>{s.quantity}</td>
                              <td>{s.lowStockThreshold}</td>
                            </>
                          ) : (
                            <>
                              <td>prazen</td>
                              <td />
                              <td />
                              <td>{s.quantity}</td>
                              <td>{s.lowStockThreshold}</td>
                            </>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            }
          </SectionCard>
        </>
      )}
    </div>
  );
}
