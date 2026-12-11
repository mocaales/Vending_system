import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { machinesApi, GatewayError, MachineOut } from "../api/client";
import { getErrorMessage } from "../api/errors";
import { useAuth } from "../auth/AuthContext";
import KeyRevealDialog from "../components/KeyRevealDialog";
import { formatDateTime, machineStatusLabel } from "../format";
import MachineForm from "../components/MachineForm";

const localIso = (date: Date) => {
  const z = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${z(date.getMonth() + 1)}-${z(date.getDate())}T${z(date.getHours())}:${z(date.getMinutes())}`;
};

const StatusBadge = ({ status }: { status: string }) => {
  const cls =
    status === "ACTIVE" ? "badge-active" : status === "SERVICE" ? "badge-stale" : "badge-inactive";
  return <span className={`badge ${cls}`}>{machineStatusLabel(status)}</span>;
};

const errorText = (err: unknown) =>
  err instanceof GatewayError ? getErrorMessage(err.body.code) : "Napaka.";

export default function MachinesPage() {
  const { canWrite } = useAuth();
  const location = useLocation();
  const saved = (location.state as { saved?: boolean } | null)?.saved;
  const [machines, setMachines] = useState<MachineOut[]>([]);
  const [filter, setFilter] = useState<"" | "RETIRED">("");
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [serviceTarget, setServiceTarget] = useState<MachineOut | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const seq = useRef(0);

  const load = useCallback(() => {
    const mine = ++seq.current;
    setLoading(true);
    setLoadFailed(false);
    machinesApi
      .list(filter || undefined)
      .then((res) => mine === seq.current && setMachines(res.items))
      .catch(() => mine === seq.current && setLoadFailed(true))
      .finally(() => mine === seq.current && setLoading(false));
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleRetire = async (id: string) => {
    if (!confirm("Umik je dokončen. Avtomat mora biti brez zaloge. Nadaljujem?")) return;
    setActionError(null);
    try {
      await machinesApi.retire(id);
      load();
    } catch (err) {
      setActionError(errorText(err));
    }
  };

  const handleActivate = async (id: string) => {
    setActionError(null);
    try {
      await machinesApi.setStatus(id, { status: "ACTIVE" });
      load();
    } catch (err) {
      setActionError(errorText(err));
    }
  };

  const handleServiceSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!serviceTarget) return;
    const fd = new FormData(e.currentTarget);
    const reason = String(fd.get("reason") ?? "").trim();
    const until = String(fd.get("serviceUntil") ?? "").trim();
    setFieldErrors({});
    setActionError(null);
    if (until && new Date(until).getTime() <= Date.now()) {
      setFieldErrors({ serviceUntil: "Konec servisa mora biti v prihodnosti." });
      return;
    }
    try {
      await machinesApi.setStatus(serviceTarget.id, {
        status: "SERVICE",
        ...(reason ? { reason } : {}),
        ...(until ? { serviceUntil: new Date(until).toISOString() } : {}),
      });
      setServiceTarget(null);
      load();
    } catch (err) {
      if (err instanceof GatewayError && err.status === 422 && err.body.details?.length) {
        setFieldErrors(Object.fromEntries(err.body.details.map((d) => [d.field, d.issue])));
      } else {
        setActionError(errorText(err));
      }
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <h1>Avtomati</h1>
        <nav className="nav">
          <Link to="/">← Nadzorna plošča</Link>
          {canWrite && (
            <button className="primary" onClick={() => setShowForm(!showForm)}>
              + Dodaj avtomat
            </button>
          )}
        </nav>
      </div>

      {saved && (
        <p role="status" className="alert alert-success">
          Avtomat je shranjen.
        </p>
      )}

      {showForm && (
        <MachineForm
          mode="create"
          onCancel={() => setShowForm(false)}
          onSubmit={async (data) => {
            const created = await machinesApi.create(data);
            setShowForm(false);
            setNewKey(created.machineKey);
          }}
        />
      )}
      {newKey && (
        <KeyRevealDialog
          machineKey={newKey}
          onClose={() => {
            setNewKey(null);
            load();
          }}
        />
      )}
      {serviceTarget && (
        <form
          onSubmit={handleServiceSubmit}
          className="card"
          style={{ marginBottom: 16 }}
          aria-label="Prehod v servis"
        >
          <h2 style={{ marginBottom: 12 }}>Prehod v servis: {serviceTarget.name}</h2>
          <div className="form-group">
            <label htmlFor="svc-reason">Razlog (neobvezno, do 200 znakov)</label>
            <input
              id="svc-reason"
              name="reason"
              maxLength={200}
              aria-invalid={!!fieldErrors.reason}
            />
            {fieldErrors.reason && <small>{fieldErrors.reason}</small>}
          </div>
          <div className="form-group">
            <label htmlFor="svc-until">Predviden konec servisa (neobvezno)</label>
            <input
              id="svc-until"
              name="serviceUntil"
              type="datetime-local"
              min={localIso(new Date(Date.now() + 60_000))}
              aria-invalid={!!fieldErrors.serviceUntil}
              aria-describedby={fieldErrors.serviceUntil ? "svc-until-error" : undefined}
            />
            {fieldErrors.serviceUntil && (
              <small id="svc-until-error" role="alert">
                {fieldErrors.serviceUntil}
              </small>
            )}
          </div>
          <div className="flex-row">
            <button type="submit" className="primary">
              Pošlji v servis
            </button>
            <button type="button" className="ghost" onClick={() => setServiceTarget(null)}>
              Prekliči
            </button>
          </div>
        </form>
      )}

      <div className="form-group" style={{ maxWidth: 300 }}>
        <label htmlFor="machine-filter">Prikaži</label>
        <select
          id="machine-filter"
          value={filter}
          onChange={(e) => setFilter(e.target.value as "" | "RETIRED")}
        >
          <option value="">Aktivni in v servisu</option>
          <option value="RETIRED">Umaknjeni</option>
        </select>
      </div>

      {actionError && (
        <div role="alert" className="alert alert-error">
          {actionError}
        </div>
      )}
      {loadFailed && (
        <div role="alert" className="alert alert-error">
          <p>Seznama avtomatov ni bilo mogoče naložiti.</p>
          <button onClick={load}>Poskusi znova</button>
        </div>
      )}
      {loading && <p style={{ color: "var(--text-secondary)" }}>Nalagam ...</p>}
      {!loading && !loadFailed && machines.length === 0 && <p>Ni avtomatov. Dodajte prvega.</p>}

      {machines.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Ime</th>
                <th>Naslov</th>
                <th>Stanje</th>
                <th>Dejanja</th>
              </tr>
            </thead>
            <tbody>
              {machines.map((m) => (
                <tr key={m.id}>
                  <td>
                    <Link to={`/machines/${m.id}`}>{m.name}</Link>
                  </td>
                  <td style={{ color: "var(--text-secondary)" }}>{m.address}</td>
                  <td>
                    <StatusBadge status={m.status} />
                    {m.status === "SERVICE" && (m.serviceUntil || m.statusReason) && (
                      <div style={{ color: "var(--text-secondary)", fontSize: "0.85rem" }}>
                        {m.serviceUntil && <>v servisu do {formatDateTime(m.serviceUntil)}</>}
                        {m.serviceUntil && m.statusReason && " – "}
                        {m.statusReason}
                      </div>
                    )}
                  </td>
                  <td>
                    <div className="actions">
                      {canWrite && m.status === "ACTIVE" && (
                        <button onClick={() => setServiceTarget(m)}>V servis</button>
                      )}
                      {canWrite && m.status === "SERVICE" && (
                        <button className="primary" onClick={() => handleActivate(m.id)}>
                          Aktiviraj
                        </button>
                      )}
                      {canWrite && m.status !== "RETIRED" && (
                        <>
                          <Link to={`/machines/${m.id}/edit`}>Uredi</Link>
                          <button className="danger" onClick={() => handleRetire(m.id)}>
                            Umakni
                          </button>
                        </>
                      )}
                      <Link to={`/machines/${m.id}/keys`}>Ključi</Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
