import { useEffect, useState, FormEvent } from "react";
import { useParams, Link } from "react-router-dom";
import { GatewayError, thresholdsApi, ThresholdsOut } from "../api/client";
import { getErrorMessage } from "../api/errors";
import { useAuth } from "../auth/AuthContext";

function EscalationField({
  enabled,
  onEnabledChange,
  initialMinutes,
  disabled,
  error,
}: {
  enabled: boolean;
  onEnabledChange: (v: boolean) => void;
  initialMinutes: number | null;
  disabled: boolean;
  error?: string;
}) {
  return (
    <div style={{ marginBottom: 12 }}>
      <label className="check" style={{ marginBottom: 4 }}>
        <input
          type="checkbox"
          name="escalationEnabled"
          checked={enabled}
          onChange={(e) => onEnabledChange(e.target.checked)}
          disabled={disabled}
        />
        Eskaliraj nepotrjene alarme po
      </label>
      <input
        id="escalationMinutes"
        name="escalationMinutes"
        type="number"
        min={5}
        max={1440}
        step={1}
        defaultValue={initialMinutes ?? 30}
        disabled={!enabled || disabled}
        aria-invalid={!!error}
        aria-describedby={error ? "escalationMinutes-error" : "escalation-hint"}
        style={{ width: 120, marginLeft: 8 }}
      />{" "}
      minut
      <p id="escalation-hint" style={{ color: "var(--text-secondary)", margin: "4px 0 0" }}>
        Dovoljene vrednosti: 5–1440 min. Brez kljukice eskalacija ni vklopljena.
      </p>
      {error && (
        <p id="escalationMinutes-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export default function ThresholdsPage() {
  const { canWrite } = useAuth();
  const { id } = useParams<{ id: string }>();
  const [thresholds, setThresholds] = useState<ThresholdsOut | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [escalationEnabled, setEscalationEnabled] = useState(false);

  const load = () => {
    if (!id) return;
    thresholdsApi
      .get(id)
      .then((t) => {
        setThresholds(t);
        setEscalationEnabled(t.escalationMinutes !== null);
      })
      .catch((err) =>
        setError(
          err instanceof GatewayError && err.status === 404
            ? "Avtomat ni najden."
            : "Napaka pri nalaganju.",
        ),
      )
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [id]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setError(null);
    setSuccess(null);
    setBusy(true);
    setFields({});
    const escalationRaw = String(fd.get("escalationMinutes") ?? "").trim();
    const escalationMinutes = escalationEnabled && escalationRaw ? Number(escalationRaw) : null;
    if (
      escalationEnabled &&
      (!Number.isFinite(escalationMinutes!) || escalationMinutes! < 5 || escalationMinutes! > 1440)
    ) {
      setFields({ escalationMinutes: "Vrednost mora biti med 5 in 1440 minut." });
      setBusy(false);
      return;
    }
    try {
      await thresholdsApi.put(id!, {
        maxTempC: String(fd.get("maxTempC")),
        resetTempC: String(fd.get("resetTempC")),
        consecutiveReadings: parseInt(fd.get("consecutiveReadings") as string),
        doorOpenMaxSeconds: parseInt(fd.get("doorOpenMaxSeconds") as string),
        noDataMaxSeconds: parseInt(fd.get("noDataMaxSeconds") as string),
        escalationMinutes,
      });
      setSuccess("Pragovi so shranjeni.");
      load();
    } catch (err) {
      if (err instanceof GatewayError && err.status === 422 && err.body.details?.length) {
        const errors: Record<string, string> = {};
        for (const detail of err.body.details)
          errors[detail.field] =
            detail.field === "resetTempC"
              ? "Temperatura ponastavitve mora biti nižja od najvišje temperature."
              : detail.field === "escalationMinutes"
                ? "Vrednost mora biti med 5 in 1440 minut."
                : "Neveljavna vrednost.";
        setFields(errors);
      } else
        setError(
          err instanceof GatewayError && err.status === 404
            ? "Avtomat ni najden."
            : err instanceof GatewayError
              ? getErrorMessage(err.body.code)
              : "Napaka.",
        );
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    if (!confirm("Ponastavi na privzete vrednosti?")) return;
    setBusy(true);
    setError(null);
    setFields({});
    setSuccess(null);
    try {
      await thresholdsApi.reset(id!);
      setSuccess("Pragovi so ponastavljeni na privzete.");
      load();
    } catch (err) {
      setError(err instanceof GatewayError ? getErrorMessage(err.body.code) : "Napaka.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <p>Nalagam...</p>;

  return (
    <div className="page" style={{ maxWidth: 560 }}>
      <div className="page-header">
        <h1>Pragovi alarmov</h1>
        <nav className="nav">
          <Link to={`/machines/${id}`}>← Nazaj</Link>
        </nav>
      </div>
      {thresholds?.isDefault && <p style={{ color: "#888" }}>Uporabljene so privzete vrednosti.</p>}
      {error && (
        <p role="alert" style={{ color: "red" }}>
          {error}
        </p>
      )}
      {success && (
        <p role="status" style={{ color: "green" }}>
          {success}
        </p>
      )}

      {thresholds && (
        <form onSubmit={handleSubmit}>
          {[
            { name: "maxTempC", label: "Maks. temperatura (°C)", value: thresholds.maxTempC },
            { name: "resetTempC", label: "Reset temperatura (°C)", value: thresholds.resetTempC },
            {
              name: "consecutiveReadings",
              label: "Zaporednih meritev za alarm",
              value: String(thresholds.consecutiveReadings),
            },
            {
              name: "doorOpenMaxSeconds",
              label: "Maks. odprtost vrat (s)",
              value: String(thresholds.doorOpenMaxSeconds),
            },
            {
              name: "noDataMaxSeconds",
              label: "Brez meritev (s)",
              value: String(thresholds.noDataMaxSeconds),
            },
          ].map((f) => (
            <div key={f.name} style={{ marginBottom: 12 }}>
              <label htmlFor={f.name}>{f.label}: </label>
              <input
                id={f.name}
                name={f.name}
                type="number"
                step={f.name.endsWith("TempC") ? "0.1" : 1}
                min={f.name.endsWith("TempC") ? undefined : 1}
                max={
                  f.name === "consecutiveReadings"
                    ? 100
                    : f.name.endsWith("TempC")
                      ? undefined
                      : 86400
                }
                defaultValue={f.value}
                required
                readOnly={!canWrite}
                style={{ width: 120 }}
                aria-invalid={!!fields[f.name]}
                aria-describedby={fields[f.name] ? `${f.name}-error` : undefined}
              />
              {fields[f.name] && (
                <p id={`${f.name}-error`} role="alert">
                  {fields[f.name]}
                </p>
              )}
            </div>
          ))}
          <EscalationField
            enabled={escalationEnabled}
            onEnabledChange={setEscalationEnabled}
            initialMinutes={thresholds.escalationMinutes}
            disabled={!canWrite}
            error={fields.escalationMinutes}
          />
          {canWrite ? (
            <>
              <button type="submit" disabled={busy}>
                Shrani
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleReset}
                style={{ marginLeft: 8, color: "red" }}
              >
                Ponastavi
              </button>
            </>
          ) : (
            <p style={{ color: "var(--text-secondary)" }}>
              Za urejanje pragov potrebujete vlogo skrbnika (ADMIN).
            </p>
          )}
        </form>
      )}
    </div>
  );
}
