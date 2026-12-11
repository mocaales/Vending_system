import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { GatewayError, MachineOut, machinesApi, SaleOut, salesApi } from "../api/client";
import { getErrorMessage } from "../api/errors";
import { useAuth } from "../auth/AuthContext";
import { useProductNames } from "../api/useProductNames";
import { formatDateTime, formatMoney, shortId } from "../format";
import NavBar from "../components/NavBar";

const PAGE = 50;
const REASONS = {
  PRODUCT_MISMATCH: "Izdelek v predalu se ne ujema",
  INSUFFICIENT_STOCK: "Premalo zaloge",
} as const;
const NOTE_HINT = "Opomba je obvezna (1–500 znakov).";

function CloseForm({
  sale,
  onClosed,
  onCancel,
}: {
  sale: SaleOut;
  onClosed: () => void;
  onCancel: () => void;
}) {
  const [resolution, setResolution] = useState<"ADJUSTED" | "WRITTEN_OFF">("ADJUSTED");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const firstRef = useRef<HTMLInputElement>(null);
  useEffect(() => firstRef.current?.focus(), []);
  const trimmed = note.trim();
  const valid = trimmed.length >= 1 && trimmed.length <= 500;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    setError(null);
    try {
      await salesApi.reconcile(sale.saleId, { resolution, note: trimmed });
      onClosed();
    } catch (err) {
      setBusy(false);
      setError(
        err instanceof GatewayError
          ? err.body.code === "INVALID_STATE_TRANSITION"
            ? "Prodaja ni več v stanju za uskladitev ali je že zaprta z drugačnimi podatki."
            : getErrorMessage(err.body.code)
          : "Neskladja ni bilo mogoče zapreti.",
      );
    }
  };

  return (
    <form onSubmit={submit} className="card" aria-label="Zaprtje neskladja">
      <fieldset className="radio-group">
        <legend>Način zaprtja</legend>
        <label className="check">
          <input
            ref={firstRef}
            type="radio"
            name={`resolution-${sale.saleId}`}
            checked={resolution === "ADJUSTED"}
            onChange={() => setResolution("ADJUSTED")}
          />
          Zaloga je bila popravljena v Inventory
        </label>
        <label className="check">
          <input
            type="radio"
            name={`resolution-${sale.saleId}`}
            checked={resolution === "WRITTEN_OFF"}
            onChange={() => setResolution("WRITTEN_OFF")}
          />
          Razlika se odpiše brez popravka zaloge
        </label>
      </fieldset>
      <div className="form-group">
        <label htmlFor={`note-${sale.saleId}`}>Opomba</label>
        <textarea
          id={`note-${sale.saleId}`}
          value={note}
          maxLength={500}
          onChange={(e) => setNote(e.target.value)}
        />
        {!valid && <small>{NOTE_HINT}</small>}
      </div>
      {error && (
        <div role="alert" className="alert alert-error">
          {error}
        </div>
      )}
      <div className="flex-row">
        <button type="submit" className="primary" disabled={!valid || busy}>
          Shrani
        </button>
        <button type="button" onClick={onCancel} disabled={busy}>
          Prekliči
        </button>
      </div>
    </form>
  );
}

export default function ReconciliationsPage() {
  const { canWrite } = useAuth();
  const [params, setParams] = useSearchParams();
  const machineId = params.get("machineId") ?? "";
  const [offset, setOffset] = useState(0);
  const [sales, setSales] = useState<SaleOut[]>([]);
  const [total, setTotal] = useState(0);
  const [machines, setMachines] = useState<MachineOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [closedMessage, setClosedMessage] = useState(false);
  const seq = useRef(0);

  const load = useCallback(() => {
    const mine = ++seq.current;
    setLoading(true);
    setLoadFailed(false);
    salesApi
      .list({
        reconciliation: "NEEDS_RECONCILIATION",
        machineId: machineId || undefined,
        limit: PAGE,
        offset,
      })
      .then((res) => {
        if (mine !== seq.current) return;
        setSales(res.items);
        setTotal(res.total);
      })
      .catch(() => mine === seq.current && setLoadFailed(true))
      .finally(() => mine === seq.current && setLoading(false));
  }, [machineId, offset]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    machinesApi
      .list()
      .then((res) => setMachines(res.items))
      .catch(() => setMachines([]));
  }, []);

  const names = useProductNames(sales.map((s) => s.productId));
  const machineName = (id: string) => machines.find((m) => m.id === id)?.name ?? shortId(id);

  const changeMachine = (id: string) => {
    setOffset(0);
    setOpenId(null);
    setParams(id ? { machineId: id } : {});
  };

  return (
    <div className="page">
      <NavBar title="Uskladitve prodaj" />

      <div className="form-group" style={{ maxWidth: 300 }}>
        <label htmlFor="rec-machine">Avtomat</label>
        <select id="rec-machine" value={machineId} onChange={(e) => changeMachine(e.target.value)}>
          <option value="">Vsi</option>
          {machines.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </div>

      {closedMessage && (
        <p role="status" className="alert alert-success">
          Neskladje je zaprto.
        </p>
      )}
      {loadFailed && (
        <div role="alert" className="alert alert-error">
          <p>Seznama ni bilo mogoče naložiti.</p>
          <button onClick={load}>Poskusi znova</button>
        </div>
      )}
      {loading && <p style={{ color: "var(--text-secondary)" }}>Nalagam ...</p>}
      {!loading && !loadFailed && sales.length === 0 && <p>Ni odprtih neskladij.</p>}

      {sales.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Čas prodaje</th>
                <th>Avtomat</th>
                <th>Predal</th>
                <th>Izdelek</th>
                <th>Količina</th>
                <th>Cena</th>
                <th>Razlog</th>
                {canWrite && <th>Dejanja</th>}
              </tr>
            </thead>
            <tbody>
              {sales.map((s) => (
                <tr key={s.saleId}>
                  <td>{formatDateTime(s.occurredAt)}</td>
                  <td>{machineName(s.machineId)}</td>
                  <td>{s.slotId}</td>
                  <td>{names[s.productId]}</td>
                  <td>{s.quantity}</td>
                  <td>{formatMoney(s.unitPricePaid, s.currency)}</td>
                  <td>{s.inventory.reason ? REASONS[s.inventory.reason] : "—"}</td>
                  {canWrite && (
                    <td>
                      {openId === s.saleId ? (
                        <CloseForm
                          sale={s}
                          onCancel={() => setOpenId(null)}
                          onClosed={() => {
                            setOpenId(null);
                            setClosedMessage(true);
                            setSales((prev) => prev.filter((x) => x.saleId !== s.saleId));
                            setTotal((t) => Math.max(0, t - 1));
                          }}
                        />
                      ) : (
                        <button
                          onClick={() => {
                            setClosedMessage(false);
                            setOpenId(s.saleId);
                          }}
                        >
                          Zapri neskladje
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {total > PAGE && (
        <div className="flex-row" style={{ marginTop: 12 }}>
          <button disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>
            Prejšnja
          </button>
          <button disabled={offset + PAGE >= total} onClick={() => setOffset(offset + PAGE)}>
            Naslednja
          </button>
        </div>
      )}
    </div>
  );
}
