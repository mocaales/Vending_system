import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import TemperatureChartSection from "./TemperatureChartSection";
import { fakeGateway, gatewayError, page } from "../test/fakeGateway";

const at = "2026-11-30T10:00:00Z";
const thresholdsData = {
  machineId: "m1",
  maxTempC: "8.0",
  resetTempC: "7.0",
  consecutiveReadings: 2,
  doorOpenMaxSeconds: 120,
  noDataMaxSeconds: 300,
  isDefault: false,
};
const thresholds = (status = "OK") => ({
  status,
  asOf: at,
  data: status === "UNAVAILABLE" ? null : thresholdsData,
});
const m = (id: string, minutes: number, temp: string, doorState = "CLOSED") => ({
  measurementId: id,
  machineId: "m1",
  observedAt: new Date(Date.parse(at) + minutes * 60000).toISOString(),
  temperatureC: temp,
  doorState,
  receivedAt: at,
});
const show = (th: unknown = thresholds()) =>
  render(<TemperatureChartSection machineId="m1" thresholds={th as never} />);
afterEach(() => vi.unstubAllGlobals());

describe("TemperatureChartSection", () => {
  it("shows a loading state while measurements are fetched", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise(() => {})),
    );
    show();
    expect(screen.getByText("Nalagam graf …")).toBeVisible();
  });
  it("shows the empty state when the range has no measurements", async () => {
    fakeGateway({ "GET /api/v1/measurements/m1": [200, page([])] });
    show();
    expect(await screen.findByText("V izbranem obdobju ni meritev.")).toBeVisible();
  });
  it("shows the mapped error and retries", async () => {
    fakeGateway({ "GET /api/v1/measurements/m1": [503, gatewayError("DEPENDENCY_UNAVAILABLE")] });
    show();
    expect(await screen.findByRole("alert")).toHaveTextContent("Storitev trenutno ni dosegljiva.");
    expect(screen.getByRole("button", { name: "Poskusi znova" })).toBeEnabled();
  });
  it("marks an UNAVAILABLE thresholds section and does not fetch", () => {
    const requests = fakeGateway({});
    show(thresholds("UNAVAILABLE"));
    expect(screen.getByText("Ni na voljo")).toBeVisible();
    expect(screen.getByText("Podatki trenutno niso na voljo.")).toBeVisible();
    expect(requests).toHaveLength(0);
  });
  it("marks a STALE section like SectionCard", async () => {
    fakeGateway({ "GET /api/v1/measurements/m1": [200, page([])] });
    show(thresholds("STALE"));
    expect(screen.getByText("Zastarelo")).toBeVisible();
    expect(await screen.findByText("V izbranem obdobju ni meritev.")).toBeVisible();
  });
  it("renders the chart with a text alternative and switches range", async () => {
    const requests = fakeGateway({
      "GET /api/v1/measurements/m1": [
        200,
        page([m("a", 0, "5.0"), m("b", 1, "9.0"), m("c", 2, "6.0"), m("d", 3, "9.5", "OPEN")]),
      ],
    });
    show();
    const chart = await screen.findByRole("img", { name: /Temperatura/ });
    expect(chart).toHaveAccessibleName(/najnižja 5\.0 °C/);
    expect(chart).toHaveAccessibleName(/najvišja 9\.5 °C/);
    expect(chart).toHaveAccessibleName(/zadnja 9\.5 °C/);
    expect(chart).toHaveAccessibleName(/prag presežen 2-krat/);
    expect(screen.getByRole("button", { name: "24 h" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: "7 dni" }));
    expect(screen.getByRole("button", { name: "7 dni" })).toHaveAttribute("aria-pressed", "true");
    const last = requests[requests.length - 1];
    const q = new URLSearchParams(last.path.split("?")[1]);
    expect((Date.parse(q.get("to")!) - Date.parse(q.get("from")!)) / 3600000).toBeCloseTo(168, 0);
  });
});
