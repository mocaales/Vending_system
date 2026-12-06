import { useEffect, useMemo, useRef, useState } from "react";
import { MeasurementOut } from "../api/client";
import { buildLinePath, countCrossings, Point, splitRuns } from "./chartPaths";

const H = 240;
const M = { l: 44, r: 12, t: 14, b: 30 };
const MAX_DRAWN = 1200;

interface Props {
  items: MeasurementOut[];
  from: number; // epoch ms
  to: number;
  maxTempC: number;
  resetTempC: number;
  noDataMaxSeconds: number;
}

const fmt = (ms: number, long: boolean) =>
  new Intl.DateTimeFormat("sl-SI", {
    timeZone: "Europe/Ljubljana",
    ...(long ? { day: "numeric", month: "numeric", hour: "2-digit" } : {}),
    ...(long ? {} : { hour: "2-digit", minute: "2-digit" }),
  }).format(new Date(ms));

export default function TemperatureChart({
  items,
  from,
  to,
  maxTempC,
  resetTempC,
  noDataMaxSeconds,
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(720);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const m = useMemo(() => {
    const all = items.map((i) => ({
      t: Date.parse(i.observedAt) / 1000,
      v: Number(i.temperatureC),
      open: i.doorState === "OPEN",
      text: i.temperatureC,
    }));
    const stride = Math.ceil(all.length / MAX_DRAWN);
    const drawn: Point[] = all.filter((_, k) => stride <= 1 || k % stride === 0);
    // door-open periods: from the first OPEN reading to the next CLOSED one (or the last reading)
    const doors: [number, number][] = [];
    let start: number | null = null;
    all.forEach((p, k) => {
      if (p.open && start === null) start = p.t;
      if (!p.open && start !== null) {
        doors.push([start, p.t]);
        start = null;
      }
      if (p.open && k === all.length - 1 && start !== null) doors.push([start, p.t]);
    });
    const vals = all.map((p) => p.v);
    const lo = Math.floor(Math.min(...vals, resetTempC, maxTempC) - 0.5);
    const hi = Math.ceil(Math.max(...vals, resetTempC, maxTempC) + 0.5);
    const min = all.reduce((a, p) => (p.v < a.v ? p : a), all[0]);
    const max = all.reduce((a, p) => (p.v > a.v ? p : a), all[0]);
    return {
      drawn,
      doors,
      lo,
      hi,
      min: min.text,
      max: max.text,
      last: all[all.length - 1].text,
      crossings: countCrossings(all, maxTempC),
    };
  }, [items, maxTempC, resetTempC]);

  const t0 = from / 1000;
  const t1 = to / 1000;
  const x = (t: number) => M.l + ((t - t0) / (t1 - t0)) * (W - M.l - M.r);
  const y = (v: number) => M.t + (1 - (v - m.lo) / (m.hi - m.lo)) * (H - M.t - M.b);
  const long = t1 - t0 > 86400 * 1.5;
  const yStep = m.hi - m.lo > 8 ? 2 : 1;
  const yTicks: number[] = [];
  for (let v = m.lo; v <= m.hi; v += yStep) yTicks.push(v);
  const xCount = W < 480 ? 3 : 5;
  const xTicks = Array.from({ length: xCount }, (_, k) => t0 + ((t1 - t0) * k) / (xCount - 1));
  const label =
    `Temperatura: najnižja ${m.min} °C, najvišja ${m.max} °C, zadnja ${m.last} °C, ` +
    `prag presežen ${m.crossings}-krat (alarm ${maxTempC} °C, ponastavitev ${resetTempC} °C).`;
  const runs = splitRuns(m.drawn, noDataMaxSeconds);
  const lonePoints = runs.filter((r) => r.length === 1).map((r) => r[0]);

  return (
    <div ref={box}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={label}
        style={{ width: "100%", height: "auto", display: "block" }}
      >
        {yTicks.map((v) => (
          <g key={v}>
            <line x1={M.l} x2={W - M.r} y1={y(v)} y2={y(v)} stroke="var(--border)" />
            <text
              x={M.l - 6}
              y={y(v) + 4}
              textAnchor="end"
              fontSize="11"
              fill="var(--text-secondary)"
            >
              {v}
            </text>
          </g>
        ))}
        {xTicks.map((t, k) => (
          <text
            key={t}
            x={x(t)}
            y={H - 8}
            textAnchor={k === 0 ? "start" : k === xTicks.length - 1 ? "end" : "middle"}
            fontSize="11"
            fill="var(--text-secondary)"
          >
            {fmt(t * 1000, long)}
          </text>
        ))}
        {m.doors.map(([a, b]) => (
          <rect
            key={a}
            data-testid="door-open"
            x={x(a)}
            y={M.t}
            width={Math.max(x(b) - x(a), 2)}
            height={H - M.t - M.b}
            fill="var(--warning)"
            opacity="0.2"
          />
        ))}
        <line
          x1={M.l}
          x2={W - M.r}
          y1={y(maxTempC)}
          y2={y(maxTempC)}
          stroke="var(--danger)"
          strokeDasharray="6 4"
        />
        <line
          x1={M.l}
          x2={W - M.r}
          y1={y(resetTempC)}
          y2={y(resetTempC)}
          stroke="var(--success)"
          strokeDasharray="6 4"
        />
        <path
          d={buildLinePath(m.drawn, noDataMaxSeconds, x, y)}
          fill="none"
          stroke="var(--primary)"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {lonePoints.map((p) => (
          <circle key={p.t} cx={x(p.t)} cy={y(p.v)} r="2.5" fill="var(--primary)" />
        ))}
      </svg>
      <ul
        className="flex-row"
        style={{
          listStyle: "none",
          padding: 0,
          flexWrap: "wrap",
          gap: "4px 16px",
          fontSize: "0.8125rem",
        }}
      >
        <li style={{ color: "var(--primary)" }}>Temperatura</li>
        <li style={{ color: "var(--danger)" }}>Alarm ({maxTempC} °C)</li>
        <li style={{ color: "var(--success)" }}>Ponastavitev ({resetTempC} °C)</li>
        <li style={{ color: "var(--warning)" }}>Odprta vrata</li>
      </ul>
    </div>
  );
}
