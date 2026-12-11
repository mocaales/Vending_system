import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  GatewayError,
  MachineOut,
  machinesApi,
  RefillPlanItem,
  RefillReason,
  refillPlanApi,
} from "../api/client";
import { getErrorMessage } from "../api/errors";
import { useProductNames } from "../api/useProductNames";
import NavBar from "../components/NavBar";

const REASON_LABEL: Record<RefillReason, string> = {
  EMPTY: "Prazen predal",
  LOW_STOCK: "Nizka zaloga",
  EXPIRING_SOON: "Rok se izteka",
  EXPIRED: "Poteklo",
};
const REASON_CLASS: Record<RefillReason, string> = {
  EMPTY: "badge badge-inactive",
  LOW_STOCK: "badge badge-stale",
  EXPIRING_SOON: "badge badge-expiring",
  EXPIRED: "badge badge-expired",
};
const errorText = (err: unknown) =>
  err instanceof GatewayError ? getErrorMessage(err.body.code) : "Napaka.";

export default function RefillPlanPage() {
  const [machines, setMachines] = useState<MachineOut[]>([]);
  const [machineId, setMachineId] = useState("");
  const [expiryWithinDays, setExpiryWithinDays] = useState(2);
  const [items, setItems] = useState<RefillPlanItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    machinesApi
      .list()
      .then((res) => setMachines(res.items))
      .catch(() => setMachines([]));
  }, []);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    refillPlanApi
      .get({ machineId: machineId || undefined, expiryWithinDays })
      .then((res) => setItems(res.items))
      .catch((err) => setError(errorText(err)))
      .finally(() => setLoading(false));
  }, [machineId, expiryWithinDays]);

  useEffect(() => {
    load();
  }, [load]);

  const machineName = (id: string) => machines.find((m) => m.id === id)?.name ?? id.slice(0, 8);
  const machineAddr = (id: string) => machines.find((m) => m.id === id)?.address ?? "";
  const productIds = useMemo(
    () => [...new Set(items.flatMap((i) => (i.productId ? [i.productId] : [])))],
    [items],
  );
  const productNames = useProductNames(productIds);

  const groups = useMemo(() => {
    const byMachine = new Map<string, RefillPlanItem[]>();
    for (const it of items) {
      const list = byMachine.get(it.machineId) ?? [];
      list.push(it);
      byMachine.set(it.machineId, list);
    }
    return [...byMachine.entries()];
  }, [items]);

  return (
    <div className="page refill-plan">
      <NavBar title="Plan polnjenja" />

      <div className="card no-print" style={{ marginBottom: 16 }}>
        <div className="filters">
          <div className="form-group">
            <label htmlFor="plan-machine">Avtomat</label>
            <select
              id="plan-machine"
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
          <div className="form-group">
            <label htmlFor="plan-expiry">Rok se izteka v (dni)</label>
            <input
              id="plan-expiry"
              type="number"
              min={0}
              max={30}
              value={expiryWithinDays}
              onChange={(e) => setExpiryWithinDays(Number(e.target.value))}
              style={{ width: 80 }}
            />
          </div>
          <button type="button" onClick={load}>
            Osveži
          </button>
          <button type="button" className="primary" onClick={() => window.print()}>
            Natisni
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="alert alert-error">
          {error}
        </div>
      )}
      {loading && <p style={{ color: "var(--text-secondary)" }}>Nalagam plan ...</p>}
      {!loading && !error && items.length === 0 && (
        <p>Trenutno nič ni za napolniti ali odstraniti.</p>
      )}

      {groups.map(([mid, rows]) => (
        <section key={mid} className="card" style={{ marginBottom: 16 }}>
          <h2>{machineName(mid)}</h2>
          <p style={{ color: "var(--text-secondary)", margin: "0 0 8px" }}>{machineAddr(mid)}</p>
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
                  <th>Razlogi</th>
                  <th className="no-print">Dejanja</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={`${r.machineId}-${r.slot}`}>
                    <td>{r.slot}</td>
                    <td>
                      {r.productId
                        ? (productNames[r.productId] ?? r.productId.slice(0, 8))
                        : "prazen"}
                    </td>
                    <td>{r.batchCode ?? "—"}</td>
                    <td>{r.expiryDate ?? "—"}</td>
                    <td>{r.quantity}</td>
                    <td>{r.lowStockThreshold}</td>
                    <td>
                      {r.reasons.map((reason) => (
                        <span
                          key={reason}
                          className={REASON_CLASS[reason]}
                          style={{ marginRight: 4 }}
                        >
                          {REASON_LABEL[reason]}
                        </span>
                      ))}
                    </td>
                    <td className="no-print">
                      <Link to={`/inventory?machineId=${r.machineId}`}>Odpri zalogo</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}
