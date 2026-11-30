import { useCallback, useEffect, useId, useRef, useState } from "react";
import { GatewayError, PublicAvailability, PublicMachine, publicApi } from "../api/client";
import { formatDateTime } from "../format";

type State =
  | { kind: "loading" }
  | { kind: "ok"; data: PublicAvailability }
  | { kind: "error"; message: string; retry: boolean };

const failure = (err: unknown): State => {
  if (err instanceof GatewayError) {
    if (err.status === 404)
      return { kind: "error", message: "Avtomat ni več na voljo.", retry: false };
    if (err.status === 429) {
      const wait = err.retryAfter ? `${err.retryAfter} s` : "minuto";
      return {
        kind: "error",
        message: `Preveč zahtev. Poskusite znova čez ${wait}.`,
        retry: false,
      };
    }
  }
  return { kind: "error", message: "Razpoložljivosti ni bilo mogoče naložiti.", retry: true };
};

export default function AvailabilityPanel({ machine }: { machine: PublicMachine }) {
  const headingId = useId();
  const [state, setState] = useState<State>({ kind: "loading" });
  const seq = useRef(0);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Bring the panel into view and announce it when a machine is selected.
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
    headingRef.current?.scrollIntoView?.({ block: "nearest" });
  }, []);

  const load = useCallback(() => {
    const mine = ++seq.current;
    setState({ kind: "loading" });
    publicApi
      .availability(machine.id)
      .then((data) => mine === seq.current && setState({ kind: "ok", data }))
      .catch((err) => mine === seq.current && setState(failure(err)));
  }, [machine.id]);

  useEffect(() => {
    if (machine.available) load();
    return () => void ++seq.current;
  }, [machine.available, load]);

  return (
    <section aria-live="polite" aria-labelledby={headingId} className="card">
      <h2 id={headingId} ref={headingRef} tabIndex={-1}>
        {machine.name}
      </h2>
      <p>{machine.address}</p>
      {!machine.available ? (
        <p>Avtomat je v servisu in trenutno ne prodaja.</p>
      ) : state.kind === "loading" ? (
        <p>Nalagam razpoložljivost ...</p>
      ) : state.kind === "error" ? (
        <div role="alert" className="alert alert-error">
          <p>{state.message}</p>
          {state.retry && <button onClick={load}>Poskusi znova</button>}
        </div>
      ) : state.data.status === "UNAVAILABLE" ? (
        <p>Podatki o zalogi trenutno niso na voljo. Poskusite pozneje.</p>
      ) : !state.data.slots || state.data.slots.length === 0 ? (
        <p>Trenutno ni razpoložljivih izdelkov.</p>
      ) : (
        <>
          <ul>
            {[...state.data.slots]
              .sort((a, b) => a.slotCode.localeCompare(b.slotCode))
              .map((s) => (
                <li key={s.slotCode}>
                  {s.productName ?? "Izdelek"} — predal {s.slotCode}
                </li>
              ))}
          </ul>
          <p style={{ color: "var(--text-secondary)" }}>
            Stanje ob {formatDateTime(state.data.asOf)}
          </p>
        </>
      )}
    </section>
  );
}
