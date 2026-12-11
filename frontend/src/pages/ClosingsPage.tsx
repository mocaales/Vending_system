import { FormEvent, ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ClosingOut, GatewayError, MachineOut, machinesApi, salesApi } from "../api/client";
import { getErrorMessage } from "../api/errors";
import { useAuth } from "../auth/AuthContext";
import { formatDateTime, formatMoney, shortId } from "../format";
import NavBar from "../components/NavBar";

const dayOffset = (days: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

const reconciliationsLink = (machineId?: string | null) =>
  machineId ? `/reconciliations?machineId=${encodeURIComponent(machineId)}` : "/reconciliations";

// Error text; the open-reconciliation error carries a link to the screen that fixes it.
const errorNode = (err: unknown, closing?: ClosingOut): ReactNode => {
  if (!(err instanceof GatewayError)) return "Dejanja ni bilo mogoče izvesti.";
  if (err.body.code === "CLOSING_HAS_OPEN_RECONCILIATION") {
    return (
      <>
        Zaključek ima odprte uskladitve. Najprej jih zaprite na zaslonu{" "}
        <Link to={reconciliationsLink(closing?.machineId)}>Uskladitve</Link>.
      </>
    );
  }
  return getErrorMessage(err.body.code);
};

function CreateForm({
  machines,
  onCreated,
  onCancel,
}: {
  machines: MachineOut[];
  onCreated: () => void;
  onCancel: () => void;
}) {
  const [error, setError] = useState<ReactNode>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const machineId = String(fd.get("machineId") ?? "");
    const note = String(fd.get("note") ?? "").trim();
    setBusy(true);
    setError(null);
    try {
      await salesApi.createClosing({
        date: String(fd.get("date")),
        ...(machineId ? { machineId } : {}),
        ...(note ? { note } : {}),
      });
      onCreated();
    } catch (err) {
      setBusy(false);
      setError(errorNode(err));
    }
  };

  return (
    <form onSubmit={submit} className="card" style={{ marginBottom: 16 }}>
      <h2>Nov zaključek</h2>
      {error && (
        <div role="alert" className="alert alert-error">
          {error}
        </div>
      )}
      <div className="form-group">
        <label htmlFor="new-date">Datum</label>
        <input id="new-date" name="date" type="date" defaultValue={dayOffset(-1)} required />
      </div>
      <div className="form-group">
        <label htmlFor="new-machine">Avtomat zaključka</label>
        <select id="new-machine" name="machineId" defaultValue="">
          <option value="">Vsi avtomati</option>
          {machines.map((m) => (
            <option key={m.id} value={m.id}>
              {m.code ? `${m.name} (${m.code})` : m.name}
            </option>
          ))}
        </select>
      </div>
      <div className="form-group">
        <label htmlFor="new-note">Opomba</label>
        <input id="new-note" name="note" type="text" maxLength={500} />
      </div>
      <div className="flex-row">
        <button type="submit" className="primary" disabled={busy}>
          Ustvari
        </button>
        <button type="button" onClick={onCancel} disabled={busy}>
          Prekliči
        </button>
      </div>
    </form>
  );
}

export default function ClosingsPage() {
  const { canWrite } = useAuth();
  const [from, setFrom] = useState(dayOffset(-30));
  const [to, setTo] = useState(dayOffset(0));
  const [machineId, setMachineId] = useState("");
  const [status, setStatus] = useState<"" | "DRAFT" | "CONFIRMED">("");
  const [closings, setClosings] = useState<ClosingOut[]>([]);
  const [machines, setMachines] = useState<MachineOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<ReactNode>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editNote, setEditNote] = useState("");
  const [dayToDelete, setDayToDelete] = useState(dayOffset(-1));
  const seq = useRef(0);

  const load = useCallback(() => {
    const mine = ++seq.current;
    setLoading(true);
    setLoadFailed(false);
    salesApi
      .listClosings({
        from,
        to,
        machineId: machineId || undefined,
        status: status || undefined,
        limit: 200,
      })
      .then((res) => mine === seq.current && setClosings(res.items))
      .catch(() => mine === seq.current && setLoadFailed(true))
      .finally(() => mine === seq.current && setLoading(false));
  }, [from, to, machineId, status]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    machinesApi
      .list()
      .then((res) => setMachines(res.items))
      .catch(() => setMachines([]));
  }, []);

  const machineLabel = (id?: string | null) =>
    id ? (machines.find((m) => m.id === id)?.name ?? shortId(id)) : "Vsi avtomati";

  const act = async (call: () => Promise<void>, closing?: ClosingOut) => {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      await call();
    } catch (err) {
      setError(errorNode(err, closing));
    } finally {
      setBusy(false);
    }
  };

  const replace = (updated: ClosingOut) =>
    setClosings((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));

  const confirmClosing = (c: ClosingOut) => {
    if (!confirm("Potrjenega zaključka ni mogoče več spreminjati ali brisati. Potrdim?")) return;
    void act(
      async () =>
        replace(await salesApi.updateClosing(c.id, { status: "CONFIRMED", note: c.note })),
      c,
    );
  };

  const saveNote = (c: ClosingOut) =>
    act(async () => {
      replace(await salesApi.updateClosing(c.id, { status: "DRAFT", note: editNote.trim() }));
      setEditingId(null);
    }, c);

  const remove = (c: ClosingOut) => {
    if (!confirm("Izbrisati osnutek?")) return;
    void act(async () => {
      await salesApi.deleteClosing(c.id);
      setClosings((prev) => prev.filter((x) => x.id !== c.id));
    }, c);
  };

  const removeDay = () => {
    if (!confirm("Izbrisani bodo vsi osnutki tega dne; potrjeni zaključki ostanejo.")) return;
    void act(async () => {
      const res = await salesApi.deleteDraftsOfDay(dayToDelete);
      setInfo(`Izbrisanih osnutkov: ${res.deleted}.`);
      load();
    });
  };

  return (
    <div className="page">
      <NavBar title="Dnevni zaključki" />
      <div className="page-header">
        <h2>Seznam zaključkov</h2>
        {canWrite && (
          <button className="primary" onClick={() => setShowForm(!showForm)}>
            + Nov zaključek
          </button>
        )}
      </div>

      {showForm && canWrite && (
        <CreateForm
          machines={machines}
          onCancel={() => setShowForm(false)}
          onCreated={() => {
            setShowForm(false);
            load();
          }}
        />
      )}

      <div className="filters">
        <div className="form-group">
          <label htmlFor="f-from">Od</label>
          <input id="f-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="form-group">
          <label htmlFor="f-to">Do</label>
          <input id="f-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div className="form-group">
          <label htmlFor="f-machine">Avtomat</label>
          <select id="f-machine" value={machineId} onChange={(e) => setMachineId(e.target.value)}>
            <option value="">Vsi</option>
            {machines.map((m) => (
              <option key={m.id} value={m.id}>
                {m.code ? `${m.name} (${m.code})` : m.name}
              </option>
            ))}
          </select>
        </div>
        <div className="form-group">
          <label htmlFor="f-status">Stanje</label>
          <select
            id="f-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as "" | "DRAFT" | "CONFIRMED")}
          >
            <option value="">Vsi</option>
            <option value="DRAFT">Osnutek</option>
            <option value="CONFIRMED">Potrjen</option>
          </select>
        </div>
      </div>

      {canWrite && (
        <section className="danger-zone" aria-labelledby="drafts-delete-title">
          <h2 id="drafts-delete-title">Brisanje osnutkov</h2>
          <p>Izbrisani bodo vsi osnutki izbranega dne; potrjeni zaključki ostanejo.</p>
          <div className="filters">
            <div className="form-group">
              <label htmlFor="del-day">Datum osnutkov za brisanje</label>
              <input
                id="del-day"
                type="date"
                value={dayToDelete}
                onChange={(e) => setDayToDelete(e.target.value)}
              />
            </div>
            <button className="danger" disabled={busy || !dayToDelete} onClick={removeDay}>
              Izbriši osnutke dneva
            </button>
          </div>
        </section>
      )}

      {info && (
        <p role="status" className="alert alert-success">
          {info}
        </p>
      )}
      {error && (
        <div role="alert" className="alert alert-error">
          {error}
        </div>
      )}
      {loadFailed && (
        <div role="alert" className="alert alert-error">
          <p>Seznama zaključkov ni bilo mogoče naložiti.</p>
          <button onClick={load}>Poskusi znova</button>
        </div>
      )}
      {loading && <p style={{ color: "var(--text-secondary)" }}>Nalagam ...</p>}
      {!loading && !loadFailed && closings.length === 0 && <p>Za izbrano obdobje ni zaključkov.</p>}

      {closings.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Datum</th>
                <th>Avtomat</th>
                <th>Stanje</th>
                <th>Zneski</th>
                <th>Uskladitve</th>
                <th>Opomba</th>
                {canWrite && <th>Dejanja</th>}
              </tr>
            </thead>
            <tbody>
              {closings.map((c) => (
                <tr key={c.id}>
                  <td>{c.date}</td>
                  <td>{machineLabel(c.machineId)}</td>
                  <td>
                    {c.status === "DRAFT"
                      ? "Osnutek"
                      : `Potrjen${c.confirmedAt ? ` ${formatDateTime(c.confirmedAt)}` : ""}`}
                  </td>
                  <td>
                    {c.totals.length === 0 ? (
                      "Brez prodaj"
                    ) : (
                      <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                        {c.totals.map((t) => (
                          <li key={t.currency}>
                            {t.salesCount} prodaj · {t.quantity} kosov ·{" "}
                            {formatMoney(t.turnover, t.currency)}
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                  <td>
                    {c.openReconciliations > 0 ? (
                      <Link to={reconciliationsLink(c.machineId)}>
                        {c.openReconciliations} odprtih
                      </Link>
                    ) : (
                      "0"
                    )}
                  </td>
                  <td>
                    {editingId === c.id ? (
                      <div className="form-group">
                        <label htmlFor={`note-${c.id}`}>Opomba zaključka</label>
                        <input
                          id={`note-${c.id}`}
                          value={editNote}
                          maxLength={500}
                          onChange={(e) => setEditNote(e.target.value)}
                        />
                      </div>
                    ) : (
                      c.note
                    )}
                  </td>
                  {canWrite && (
                    <td>
                      {c.status === "DRAFT" && (
                        <div className="flex-row">
                          {editingId === c.id ? (
                            <>
                              <button
                                className="primary"
                                disabled={busy}
                                onClick={() => saveNote(c)}
                              >
                                Shrani
                              </button>
                              <button onClick={() => setEditingId(null)}>Prekliči</button>
                            </>
                          ) : (
                            <button
                              onClick={() => {
                                setEditingId(c.id);
                                setEditNote(c.note);
                              }}
                            >
                              Uredi opombo
                            </button>
                          )}
                          <button
                            className="primary"
                            disabled={busy}
                            onClick={() => confirmClosing(c)}
                          >
                            Potrdi
                          </button>
                          <button className="danger" disabled={busy} onClick={() => remove(c)}>
                            Izbriši
                          </button>
                        </div>
                      )}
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
