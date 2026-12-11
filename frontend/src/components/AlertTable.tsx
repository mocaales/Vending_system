import { FormEvent, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { alertsApi, AlertOut, AlertType, GatewayError } from "../api/client";
import { getErrorMessage } from "../api/errors";
import { useAuth } from "../auth/AuthContext";
import { formatDateTime, shortId } from "../format";

const TYPES: Record<AlertType, string> = {
  TEMPERATURE_HIGH: "Previsoka temperatura",
  DOOR_OPEN: "Predolgo odprta vrata",
  OFFLINE: "Avtomat brez povezave",
  LOW_STOCK: "Nizka zaloga",
  EXPIRING_SOON: "Rok uporabe se izteka",
};

/** Alarme o zalogi razrešuje samo Inventory; ročna razrešitev vrne 409. */
const AUTO_RESOLVED: Partial<Record<AlertType, string>> = {
  LOW_STOCK: "Razreši se samodejno ob polnitvi.",
  EXPIRING_SOON: "Razreši se samodejno ob praznjenju ali polnitvi.",
};

const slotDetail = (s: NonNullable<AlertOut["slots"]>[number]) =>
  "lowStockThreshold" in s
    ? `${s.slotCode} (${s.quantity}/${s.lowStockThreshold})`
    : `${s.slotCode} (serija ${s.batchCode}, rok ${s.expiryDate})`;

const notification = (n: AlertOut["notification"]) =>
  n.status === "PENDING"
    ? "V čakanju"
    : n.status === "SENT"
      ? "Poslano"
      : `Ni uspelo (poskusov: ${n.attempts})`;

const state = (a: AlertOut) =>
  a.status === "ACTIVE"
    ? "Aktiven"
    : `Razrešen (${a.resolution === "AUTO" ? "samodejno" : "ročno"})`;

function ResolveForm({
  busy,
  onSubmit,
}: {
  busy: boolean;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
}) {
  const noteRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => noteRef.current?.focus(), []);
  return (
    <form onSubmit={onSubmit}>
      <label>
        Opomba (neobvezno)
        <textarea ref={noteRef} name="note" maxLength={500} />
      </label>
      <button type="submit" disabled={busy}>
        Potrdi razrešitev
      </button>
    </form>
  );
}

interface Props {
  alerts: AlertOut[];
  machineNames?: Record<string, string>;
  onChanged: () => void;
}

export default function AlertTable({ alerts, machineNames, onChanged }: Props) {
  const { canWrite } = useAuth();
  const [showResolved, setShowResolved] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (id: string, call: () => Promise<unknown>, success: string) => {
    setBusyId(id);
    setError(null);
    try {
      await call();
      toast.success(success);
      setResolvingId(null);
      onChanged();
    } catch (err) {
      setError(
        err instanceof GatewayError
          ? getErrorMessage(err.body.code)
          : "Dejanja ni bilo mogoče izvesti.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const resolve = (e: FormEvent<HTMLFormElement>, id: string) => {
    e.preventDefault();
    const note = String(new FormData(e.currentTarget).get("note") ?? "").trim();
    void run(id, () => alertsApi.resolve(id, note || undefined), "Alarm je razrešen.");
  };

  const visible = alerts.filter((a) => showResolved || a.status === "ACTIVE");

  return (
    <div>
      <label className="check" style={{ marginBottom: 8 }}>
        <input
          type="checkbox"
          checked={showResolved}
          onChange={(e) => setShowResolved(e.target.checked)}
        />
        Pokaži razrešene
      </label>
      {error && (
        <p role="alert" className="alert alert-error">
          {error}
        </p>
      )}
      {visible.length === 0 ? (
        <p style={{ color: "var(--text-secondary)" }}>Ni aktivnih alarmov.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Avtomat</th>
                <th>Vrsta</th>
                <th>Stanje</th>
                <th>Odprt</th>
                <th>Potrjen</th>
                <th>Obvestilo</th>
                <th>Predali</th>
                {canWrite && <th>Dejanja</th>}
              </tr>
            </thead>
            <tbody>
              {visible.map((a) => {
                const busy = busyId === a.id;
                return (
                  <tr key={a.id}>
                    <td>
                      <Link to={`/machines/${a.machineId}`}>
                        {machineNames?.[a.machineId] ?? shortId(a.machineId)}
                      </Link>
                    </td>
                    <td>
                      {TYPES[a.type]}
                      {a.escalatedAt && (
                        <>
                          {" "}
                          <span
                            className="badge badge-stale"
                            title={`Eskalirano ${formatDateTime(a.escalatedAt)}`}
                          >
                            eskalirano
                          </span>
                        </>
                      )}
                    </td>
                    <td>{state(a)}</td>
                    <td>{formatDateTime(a.openedAt)}</td>
                    <td>{a.acknowledgedAt ? formatDateTime(a.acknowledgedAt) : "Ne"}</td>
                    <td>{notification(a.notification)}</td>
                    <td>
                      {(a.slots ?? []).map((s) => (
                        <div key={s.slotCode}>{slotDetail(s)}</div>
                      ))}
                    </td>
                    {canWrite && (
                      <td>
                        {a.status === "ACTIVE" && a.acknowledgedAt === null && (
                          <button
                            disabled={busy}
                            onClick={() =>
                              void run(a.id, () => alertsApi.acknowledge(a.id), "Alarm je potrjen.")
                            }
                          >
                            Potrdi
                          </button>
                        )}{" "}
                        {a.status === "ACTIVE" &&
                          !AUTO_RESOLVED[a.type] &&
                          resolvingId !== a.id && (
                            <button disabled={busy} onClick={() => setResolvingId(a.id)}>
                              Razreši
                            </button>
                          )}
                        {a.status === "ACTIVE" && AUTO_RESOLVED[a.type] && (
                          <span>{AUTO_RESOLVED[a.type]}</span>
                        )}
                        {resolvingId === a.id && (
                          <ResolveForm busy={busy} onSubmit={(e) => resolve(e, a.id)} />
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
