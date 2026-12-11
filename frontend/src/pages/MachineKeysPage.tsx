import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { machinesApi, GatewayError, KeyOut } from "../api/client";
import { getErrorMessage } from "../api/errors";
import { useAuth } from "../auth/AuthContext";
import { formatDateTime } from "../format";
import KeyRevealDialog from "../components/KeyRevealDialog";

const MAX_ACTIVE = 3;
const errorText = (err: unknown) =>
  err instanceof GatewayError ? getErrorMessage(err.body.code) : "Napaka.";

export default function MachineKeysPage() {
  const { canWrite } = useAuth();
  const { id } = useParams<{ id: string }>();
  const [keys, setKeys] = useState<KeyOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [newKey, setNewKey] = useState<string | null>(null);
  const seq = useRef(0);

  const load = useCallback(() => {
    if (!id) return;
    const mine = ++seq.current;
    setLoading(true);
    machinesApi
      .listKeys(id)
      .then((res) => mine === seq.current && setKeys(res.items))
      .catch((err) => mine === seq.current && setError(errorText(err)))
      .finally(() => mine === seq.current && setLoading(false));
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const activeCount = keys.filter((k) => k.status === "ACTIVE").length;
  const limitReached = activeCount >= MAX_ACTIVE;

  const handleCreate = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const label = String(new FormData(e.currentTarget).get("label") ?? "").trim();
    setError(null);
    setBusy(true);
    try {
      const created = await machinesApi.createKey(id!, label || undefined);
      setNewKey(created.machineKey);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (key: KeyOut) => {
    if (
      !confirm(
        "Ključ bo takoj neveljaven. Simulator s tem ključem ne bo več mogel pošiljati podatkov.",
      )
    )
      return;
    setError(null);
    setBusy(true);
    try {
      await machinesApi.deleteKey(id!, key.keyId);
      load();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const date = (iso?: string | null) => (iso ? formatDateTime(iso) : "—");

  return (
    <div className="page">
      <div className="page-header">
        <h1>Ključi avtomata</h1>
        <nav className="nav">
          <Link to="/machines">← Avtomati</Link>
        </nav>
      </div>

      {newKey && (
        <KeyRevealDialog
          machineKey={newKey}
          onClose={() => {
            setNewKey(null);
            load();
          }}
        />
      )}
      {error && (
        <p role="alert" className="alert alert-error">
          {error}
        </p>
      )}

      {canWrite && (
        <form onSubmit={handleCreate} className="card" style={{ marginBottom: 16 }}>
          <div className="form-group">
            <label htmlFor="key-label">Oznaka ključa (neobvezno)</label>
            <input id="key-label" name="label" maxLength={60} style={{ maxWidth: 300 }} />
          </div>
          <button type="submit" className="primary" disabled={busy || limitReached}>
            Ustvari ključ
          </button>
          {limitReached && (
            <p style={{ color: "var(--text-secondary)", marginTop: 8 }}>
              Avtomat ima največ 3 aktivne ključe. Za menjavo ustvarite nov ključ šele po preklicu
              starega.
            </p>
          )}
        </form>
      )}

      {loading && <p style={{ color: "var(--text-secondary)" }}>Nalagam ...</p>}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Oznaka</th>
              <th>Namig</th>
              <th>Stanje</th>
              <th>Ustvarjen</th>
              <th>Preklican</th>
              {canWrite && <th>Dejanja</th>}
            </tr>
          </thead>
          <tbody>
            {keys.map((k) => (
              <tr key={k.keyId}>
                <td>{k.label ?? "—"}</td>
                <td style={{ fontFamily: "monospace" }}>…{k.hint}</td>
                <td>{k.status === "ACTIVE" ? "Aktiven" : "Preklican"}</td>
                <td>{date(k.createdAt)}</td>
                <td>{date(k.revokedAt)}</td>
                {canWrite && (
                  <td>
                    {k.status === "ACTIVE" && (
                      <button
                        className="danger"
                        disabled={busy}
                        aria-label={`Prekliči ključ ${k.label ?? k.hint}`}
                        onClick={() => handleRevoke(k)}
                      >
                        Prekliči
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
