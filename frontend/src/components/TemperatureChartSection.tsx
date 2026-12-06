import { useCallback, useEffect, useRef, useState } from "react";
import {
  GatewayError,
  MeasurementOut,
  measurementsApi,
  Section,
  ThresholdsOut,
} from "../api/client";
import { getErrorMessage } from "../api/errors";
import SectionCard from "./SectionCard";

import TemperatureChart from "./TemperatureChart";

const RANGES = [
  { label: "1 h", hours: 1 },
  { label: "24 h", hours: 24 },
  { label: "7 dni", hours: 168 },
] as const;

const errorText = (err: unknown) =>
  err instanceof GatewayError ? getErrorMessage(err.body.code) : "Napaka.";

interface Props {
  machineId: string;
  thresholds: Section<ThresholdsOut>;
  measurements?: Section<unknown>;
}

// Worst of the sections the chart depends on, so it is marked like any SectionCard.
function combine(a: Section<ThresholdsOut>, b?: Section<unknown>): Section<ThresholdsOut> {
  if (!b || b.status === "OK") return a;
  if (a.status === "UNAVAILABLE" || b.status === "UNAVAILABLE")
    return { status: "UNAVAILABLE", asOf: b.asOf, data: null };
  return { ...a, status: "STALE", asOf: b.asOf };
}

function ChartBody({ machineId, thresholds }: { machineId: string; thresholds: ThresholdsOut }) {
  const [hours, setHours] = useState<number>(24);
  const [state, setState] = useState<{
    loading: boolean;
    error: string | null;
    items: MeasurementOut[];
    from: number;
    to: number;
  }>({ loading: true, error: null, items: [], from: 0, to: 0 });
  const seq = useRef(0);

  const load = useCallback(() => {
    const mine = ++seq.current;
    const to = Date.now();
    const from = to - hours * 3600_000;
    setState((s) => ({ ...s, loading: true, error: null }));
    measurementsApi
      .range(machineId, new Date(from).toISOString(), new Date(to).toISOString())
      .then((items) => {
        if (mine === seq.current) setState({ loading: false, error: null, items, from, to });
      })
      .catch((err) => {
        if (mine === seq.current)
          setState((s) => ({ ...s, loading: false, error: errorText(err) }));
      });
  }, [machineId, hours]);

  useEffect(load, [load]);

  return (
    <div>
      <div
        className="flex-row"
        role="group"
        aria-label="Obdobje grafa"
        style={{ marginBottom: 12 }}
      >
        {RANGES.map((r) => (
          <button
            key={r.label}
            type="button"
            className={hours === r.hours ? "primary" : "ghost"}
            aria-pressed={hours === r.hours}
            onClick={() => setHours(r.hours)}
          >
            {r.label}
          </button>
        ))}
      </div>
      {state.loading && <p role="status">Nalagam graf …</p>}
      {state.error && (
        <div role="alert" className="alert alert-error">
          {state.error} <button onClick={load}>Poskusi znova</button>
        </div>
      )}
      {!state.loading && !state.error && state.items.length === 0 && (
        <p>V izbranem obdobju ni meritev.</p>
      )}
      {!state.loading && !state.error && state.items.length > 0 && (
        <TemperatureChart
          items={state.items}
          from={state.from}
          to={state.to}
          maxTempC={Number(thresholds.maxTempC)}
          resetTempC={Number(thresholds.resetTempC)}
          noDataMaxSeconds={thresholds.noDataMaxSeconds}
        />
      )}
    </div>
  );
}

export default function TemperatureChartSection({ machineId, thresholds, measurements }: Props) {
  return (
    <SectionCard
      title="Graf temperature"
      section={combine(thresholds, measurements)}
      hideStaleBanner
    >
      {(t) => <ChartBody machineId={machineId} thresholds={t} />}
    </SectionCard>
  );
}
