import { useCallback, useEffect, useRef, useState, FormEvent } from "react";
import { operatorsApi, OperatorOut, GatewayError } from "../api/client";
import { getErrorMessage } from "../api/errors";
import { useAuth, OperatorRole } from "../auth/AuthContext";
import { formatDateTime } from "../format";
import { Field } from "../components/Field";
import NavBar from "../components/NavBar";

type StatusFilter = "" | "ACTIVE" | "DEACTIVATED";

const errorText = (err: unknown) =>
  err instanceof GatewayError ? getErrorMessage(err.body.code) : "Napaka.";

const roleLabel = (role: string) => (role === "ADMIN" ? "Skrbnik" : "Pregledovalec");

export default function OperatorsPage() {
  const { operator: self, canWrite } = useAuth();
  const [operators, setOperators] = useState<OperatorOut[]>([]);
  const [filter, setFilter] = useState<StatusFilter>("");
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [resetTarget, setResetTarget] = useState<string | null>(null);
  const [editTarget, setEditTarget] = useState<OperatorOut | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const seq = useRef(0);

  const load = useCallback(() => {
    const mine = ++seq.current;
    setLoading(true);
    setLoadFailed(false);
    operatorsApi
      .list(filter || undefined)
      .then((res) => mine === seq.current && setOperators(res.items))
      .catch(() => mine === seq.current && setLoadFailed(true))
      .finally(() => mine === seq.current && setLoading(false));
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleDeactivate = async (id: string) => {
    if (!confirm("Deaktivirati operaterja?")) return;
    setActionError(null);
    try {
      await operatorsApi.deactivate(id);
      load();
    } catch (err) {
      setActionError(errorText(err));
    }
  };

  return (
    <div className="page">
      <NavBar title="Operaterji" />
      {canWrite && (
        <div className="actions" style={{ marginBottom: 16 }}>
          <button className="primary" onClick={() => setShowForm(!showForm)}>
            + Dodaj operaterja
          </button>
        </div>
      )}

      {showForm && (
        <CreateOperatorForm
          onCreated={() => {
            setShowForm(false);
            load();
          }}
        />
      )}
      {resetTarget && (
        <ResetPasswordForm
          id={resetTarget}
          onDone={(done) => {
            setResetTarget(null);
            if (done) setNotice("Geslo je bilo ponastavljeno.");
          }}
        />
      )}
      {editTarget && (
        <EditOperatorForm
          operator={editTarget}
          onCancel={() => setEditTarget(null)}
          onSaved={() => {
            setEditTarget(null);
            setNotice("Podatki operaterja so shranjeni.");
            load();
          }}
        />
      )}

      {notice && (
        <p role="status" className="alert alert-success">
          {notice}
        </p>
      )}
      {actionError && (
        <p role="alert" className="alert alert-error">
          {actionError}
        </p>
      )}

      <div className="form-group" style={{ maxWidth: 300 }}>
        <label htmlFor="operator-filter">Filter po stanju</label>
        <select
          id="operator-filter"
          value={filter}
          onChange={(e) => setFilter(e.target.value as StatusFilter)}
        >
          <option value="">Vsi</option>
          <option value="ACTIVE">Aktivni</option>
          <option value="DEACTIVATED">Deaktivirani</option>
        </select>
      </div>

      {loadFailed && (
        <div role="alert" className="alert alert-error">
          <p>Seznama operaterjev ni bilo mogoče naložiti.</p>
          <button onClick={load}>Poskusi znova</button>
        </div>
      )}
      {loading && <p style={{ color: "var(--text-secondary)" }}>Nalagam ...</p>}
      {!loading && !loadFailed && operators.length === 0 && <p>Ni operaterjev s tem stanjem.</p>}

      {operators.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>E-naslov</th>
                <th>Ime</th>
                <th>Vloga</th>
                <th>Stanje</th>
                {canWrite && <th>Dejanja</th>}
              </tr>
            </thead>
            <tbody>
              {operators.map((op) => (
                <tr key={op.id}>
                  <td>{op.email}</td>
                  <td>{op.name}</td>
                  <td>
                    <span
                      className={`badge ${op.role === "ADMIN" ? "badge-active" : "badge-stale"}`}
                    >
                      {roleLabel(op.role)}
                    </span>
                  </td>
                  <td>
                    <span
                      className={`badge ${op.status === "ACTIVE" ? "badge-active" : "badge-inactive"}`}
                    >
                      {op.status === "ACTIVE"
                        ? "Aktiven"
                        : `Deaktiviran${op.deactivatedAt ? ` (od ${formatDateTime(op.deactivatedAt)})` : ""}`}
                    </span>
                  </td>
                  {canWrite && (
                    <td>
                      <div className="actions">
                        <button
                          aria-label={`Uredi ${op.email}`}
                          onClick={() => {
                            setNotice(null);
                            setEditTarget(op);
                          }}
                        >
                          Uredi
                        </button>
                        {op.id !== self?.id && op.status === "ACTIVE" && (
                          <>
                            <button onClick={() => setResetTarget(op.id)}>Ponastavi geslo</button>
                            <button className="danger" onClick={() => handleDeactivate(op.id)}>
                              Deaktiviraj
                            </button>
                          </>
                        )}
                        {op.id === self?.id && (
                          <span style={{ color: "var(--text-secondary)", fontSize: "0.85rem" }}>
                            Jaz
                          </span>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function EditOperatorForm({
  operator,
  onCancel,
  onSaved,
}: {
  operator: OperatorOut;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setError(null);
    setFieldErrors({});
    setBusy(true);
    try {
      await operatorsApi.update(operator.id, {
        email: String(fd.get("email")),
        name: String(fd.get("name")),
        role: String(fd.get("role")) as OperatorRole,
      });
      onSaved();
    } catch (err) {
      if (err instanceof GatewayError && err.status === 422 && err.body.details?.length) {
        setFieldErrors(Object.fromEntries(err.body.details.map((d) => [d.field, d.issue])));
      }
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card" style={{ marginBottom: 24 }}>
      <h2 style={{ marginBottom: 16 }}>Uredi operaterja</h2>
      {error && (
        <div role="alert" className="alert alert-error">
          {error}
        </div>
      )}
      <form onSubmit={handleSubmit}>
        <div className="form-grid">
          <div>
            <Field
              name="email"
              label="E-naslov"
              type="email"
              required
              maxLength={254}
              defaultValue={operator.email}
              aria-invalid={fieldErrors.email ? true : undefined}
            />
            {fieldErrors.email && <small>{fieldErrors.email}</small>}
          </div>
          <div>
            <Field
              name="name"
              label="Ime"
              required
              minLength={1}
              maxLength={100}
              defaultValue={operator.name}
              aria-invalid={fieldErrors.name ? true : undefined}
            />
            {fieldErrors.name && <small>{fieldErrors.name}</small>}
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label htmlFor={`role-${operator.id}`}>Vloga</label>
            <select id={`role-${operator.id}`} name="role" defaultValue={operator.role} required>
              <option value="ADMIN">Skrbnik (ADMIN)</option>
              <option value="VIEWER">Pregledovalec (VIEWER)</option>
            </select>
            {fieldErrors.role && <small>{fieldErrors.role}</small>}
          </div>
        </div>
        <div className="flex-row" style={{ marginTop: 16 }}>
          <button type="submit" className="primary" disabled={busy}>
            Shrani
          </button>
          <button type="button" className="ghost" onClick={onCancel}>
            Prekliči
          </button>
        </div>
      </form>
    </div>
  );
}

function CreateOperatorForm({ onCreated }: { onCreated: () => void }) {
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    try {
      await operatorsApi.create({
        email: fd.get("email") as string,
        name: fd.get("name") as string,
        password: fd.get("password") as string,
        role: fd.get("role") as OperatorRole,
      });
      onCreated();
    } catch (err) {
      setError(err instanceof GatewayError ? getErrorMessage(err.body.code) : "Napaka.");
    }
  };

  return (
    <div className="card" style={{ marginBottom: 24 }}>
      <h2 style={{ marginBottom: 16 }}>Nov operater</h2>
      {error && <div className="alert alert-error">{error}</div>}
      <form onSubmit={handleSubmit}>
        <div className="form-grid">
          {[
            { name: "email", type: "email", label: "E-naslov" },
            { name: "name", type: "text", label: "Ime" },
            { name: "password", type: "password", label: "Geslo (min. 12 znakov)" },
          ].map((f) => (
            <div key={f.name} className="form-group" style={{ margin: 0 }}>
              <label>{f.label}</label>
              <input
                name={f.name}
                type={f.type}
                required
                minLength={f.name === "password" ? 12 : 1}
              />
            </div>
          ))}
          <div className="form-group" style={{ margin: 0 }}>
            <label htmlFor="new-role">Vloga</label>
            <select id="new-role" name="role" defaultValue="VIEWER" required>
              <option value="ADMIN">Skrbnik (ADMIN)</option>
              <option value="VIEWER">Pregledovalec (VIEWER)</option>
            </select>
          </div>
        </div>
        <div className="flex-row" style={{ marginTop: 16 }}>
          <button type="submit" className="primary">
            Ustvari
          </button>
          <button type="button" className="ghost" onClick={onCreated}>
            Prekliči
          </button>
        </div>
      </form>
    </div>
  );
}

function ResetPasswordForm({ id, onDone }: { id: string; onDone: (done: boolean) => void }) {
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    try {
      await operatorsApi.resetPassword(id, fd.get("newPassword") as string);
      onDone(true);
    } catch (err) {
      setError(err instanceof GatewayError ? getErrorMessage(err.body.code) : "Napaka.");
    }
  };

  return (
    <div className="card" style={{ marginBottom: 24 }}>
      <h2 style={{ marginBottom: 16 }}>Ponastavitev gesla</h2>
      {error && <div className="alert alert-error">{error}</div>}
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label>Novo geslo (min. 12 znakov)</label>
          <input
            name="newPassword"
            type="password"
            required
            minLength={12}
            style={{ maxWidth: 300 }}
          />
        </div>
        <div className="flex-row">
          <button type="submit" className="primary">
            Ponastavi
          </button>
          <button type="button" className="ghost" onClick={() => onDone(false)}>
            Prekliči
          </button>
        </div>
      </form>
    </div>
  );
}
