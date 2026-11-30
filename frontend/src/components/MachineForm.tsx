import { FormEvent, useState } from "react";
import { GatewayError, MachineCreate, MachineOut, MachineUpdate } from "../api/client";
import { getErrorMessage } from "../api/errors";
import { Field } from "./Field";
import SlotEditor, { SlotRow, validateSlots } from "./SlotEditor";

type Props = { onCancel: () => void; disabled?: boolean } & (
  | { mode: "create"; initial?: undefined; onSubmit: (data: MachineCreate) => Promise<void> }
  | { mode: "edit"; initial: MachineOut; onSubmit: (data: MachineUpdate) => Promise<void> }
);

export default function MachineForm(props: Props) {
  const { mode, initial, onCancel, disabled } = props;
  const [slots, setSlots] = useState<SlotRow[]>([{ slotCode: "A1", label: "" }]);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const base = {
      name: String(fd.get("name")),
      address: String(fd.get("address")),
      latitude: Number(fd.get("latitude")),
      longitude: Number(fd.get("longitude")),
    };
    setError(null);
    setFieldErrors({});
    if (props.mode === "create" && validateSlots(slots)) return;
    setBusy(true);
    try {
      if (props.mode === "create") {
        await props.onSubmit({
          code: String(fd.get("code")),
          ...base,
          slots: slots.map((s) =>
            s.label ? { slotCode: s.slotCode, label: s.label } : { slotCode: s.slotCode },
          ),
        });
      } else {
        await props.onSubmit(base);
      }
    } catch (err) {
      if (err instanceof GatewayError && err.status === 422 && err.body.details?.length) {
        setFieldErrors(Object.fromEntries(err.body.details.map((d) => [d.field, d.issue])));
        setError(getErrorMessage("VALIDATION_ERROR"));
      } else {
        setError(err instanceof GatewayError ? getErrorMessage(err.body.code) : "Napaka.");
      }
    } finally {
      setBusy(false);
    }
  };

  const field = (name: string, label: string, extra: Record<string, unknown> = {}) => (
    <div>
      <Field
        name={name}
        label={label}
        required
        defaultValue={initial ? String(initial[name as keyof MachineOut]) : ""}
        aria-invalid={fieldErrors[name] ? true : undefined}
        {...extra}
      />
      {fieldErrors[name] && (
        <small style={{ color: "var(--danger, #b91c1c)" }}>{fieldErrors[name]}</small>
      )}
    </div>
  );

  return (
    <div className="card" style={{ marginBottom: 24 }}>
      <h2 style={{ marginBottom: 16 }}>{mode === "create" ? "Nov avtomat" : "Uredi avtomat"}</h2>
      {error && (
        <div role="alert" className="alert alert-error">
          {error}
        </div>
      )}
      <form onSubmit={handleSubmit}>
        <fieldset disabled={disabled} style={{ border: 0, padding: 0, margin: 0 }}>
          <div className="form-grid">
            {mode === "create" ? (
              field("code", "Oznaka (npr. VM-01)", { maxLength: 32 })
            ) : (
              <p>
                Oznaka: <strong>{initial.code}</strong>
              </p>
            )}
            {field("name", "Ime avtomata", { maxLength: 100 })}
            {field("address", "Naslov", { maxLength: 200 })}
            {field("latitude", "Zemljepisna širina", {
              type: "number",
              step: "any",
              min: -90,
              max: 90,
            })}
            {field("longitude", "Zemljepisna dolžina", {
              type: "number",
              step: "any",
              min: -180,
              max: 180,
            })}
          </div>
          <div style={{ marginTop: 16 }}>
            {mode === "create" ? (
              <SlotEditor value={slots} onChange={setSlots} />
            ) : (
              <div>
                <h3>Predali</h3>
                <p>
                  {initial.slots
                    .map((s) => (s.label ? `${s.slotCode} (${s.label})` : s.slotCode))
                    .join(", ")}
                </p>
                <p style={{ color: "var(--text-secondary)" }}>
                  Predalov po ustvarjanju ni mogoče spreminjati.
                </p>
              </div>
            )}
          </div>
          <div className="flex-row" style={{ marginTop: 16 }}>
            <button type="submit" className="primary" disabled={busy || disabled}>
              {mode === "create" ? "Ustvari" : "Shrani"}
            </button>
            <button type="button" className="ghost" onClick={onCancel}>
              Prekliči
            </button>
          </div>
        </fieldset>
      </form>
    </div>
  );
}
