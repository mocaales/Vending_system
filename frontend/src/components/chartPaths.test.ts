import { buildLinePath, splitRuns } from "./chartPaths";

const p = (t: number, v: number) => ({ t, v });

describe("chart path helper", () => {
  it("does not interpolate across a gap longer than the limit", () => {
    const pts = [p(0, 4), p(60, 5), p(120, 4), p(1000, 6), p(1060, 7)];
    expect(splitRuns(pts, 300)).toHaveLength(2);
    const d = buildLinePath(
      pts,
      300,
      (t) => t,
      (v) => v,
    );
    expect(d.match(/M/g)).toHaveLength(2);
    expect(d).not.toContain("L1000"); // no line from t=120 to t=1000
  });
  it("keeps one run when all gaps are within the limit", () => {
    const pts = [p(0, 4), p(60, 5), p(120, 4)];
    expect(
      buildLinePath(
        pts,
        300,
        (t) => t,
        (v) => v,
      ).match(/M/g),
    ).toHaveLength(1);
  });
  it("draws a lone point as a zero-length segment", () => {
    expect(
      buildLinePath(
        [p(10, 5)],
        300,
        (t) => t,
        (v) => v,
      ),
    ).toBe("M10,5L10,5");
  });
});
