export interface Point {
  t: number; // epoch seconds
  v: number; // value
}

// Splits points (ordered by time) into runs; a gap longer than maxGap starts a new run.
export function splitRuns(points: Point[], maxGap: number): Point[][] {
  const runs: Point[][] = [];
  for (const p of points) {
    const run = runs[runs.length - 1];
    if (run && p.t - run[run.length - 1].t <= maxGap) run.push(p);
    else runs.push([p]);
  }
  return runs;
}

const n = (x: number) => String(Math.round(x * 10) / 10);

// SVG path: one "M…L…" subpath per run, so gaps stay empty instead of being interpolated.
export function buildLinePath(
  points: Point[],
  maxGap: number,
  x: (t: number) => number,
  y: (v: number) => number,
): string {
  return splitRuns(points, maxGap)
    .map((run) => {
      const pts = run.map((p) => `${n(x(p.t))},${n(y(p.v))}`);
      return pts.length === 1 ? `M${pts[0]}L${pts[0]}` : `M${pts.join("L")}`;
    })
    .join("");
}

// Number of upward crossings of the limit (value goes from <= limit to > limit).
export function countCrossings(points: Point[], limit: number): number {
  let count = 0;
  let above = false;
  for (const p of points) {
    const now = p.v > limit;
    if (now && !above) count++;
    above = now;
  }
  return count;
}
