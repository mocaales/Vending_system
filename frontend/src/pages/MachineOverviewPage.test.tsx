import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import MachineOverviewPage from "./MachineOverviewPage";
import { fakeGateway, page } from "../test/fakeGateway";

vi.mock("../auth/AuthContext", () => ({
  useAuth: () => ({
    operator: { name: "A", email: "a@b.c", role: "ADMIN" },
    role: "ADMIN",
    canWrite: true,
    logout: vi.fn(),
  }),
}));

const at = "2026-11-30T10:00:00Z";
const ok = <T,>(data: T) => ({ status: "OK", asOf: at, data });
const slot = (over: Record<string, unknown>) => ({
  machineId: "m1",
  slot: "A1",
  productId: "p1",
  batchCode: "L1",
  expiryDate: "2099-01-01",
  quantity: 5,
  lowStockThreshold: 3,
  ...over,
});
const overview = (over: Record<string, unknown> = {}) => ({
  machine: ok({
    id: "m1",
    name: "MB FERI",
    address: "Smetanova 17",
    status: "ACTIVE",
    slots: [{ slotCode: "A1" }],
  }),
  monitoring: ok({
    machineId: "m1",
    reachability: "ONLINE",
    lastMeasurement: {
      measurementId: "x",
      machineId: "m1",
      observedAt: at,
      temperatureC: "4.5",
      doorState: "CLOSED",
      receivedAt: at,
    },
  }),
  measurements: ok(page([])),
  thresholds: ok({
    machineId: "m1",
    maxTempC: "8.0",
    resetTempC: "7.0",
    consecutiveReadings: 2,
    doorOpenMaxSeconds: 120,
    noDataMaxSeconds: 300,
    isDefault: false,
  }),
  alarms: ok(page([])),
  inventory: ok(page([slot({})])),
  ...over,
});
const show = (body: unknown) => {
  fakeGateway({
    "GET /api/v1/operator/machines/m1/overview": [200, body],
    "GET /api/v1/products/p1": [200, { id: "p1", name: "Mleko 1 l", status: "ACTIVE" }],
  });
  render(
    <MemoryRouter initialEntries={["/machines/m1"]}>
      <Routes>
        <Route path="/machines/:id" element={<MachineOverviewPage />} />
      </Routes>
    </MemoryRouter>,
  );
};
afterEach(() => vi.unstubAllGlobals());

describe("MachineOverviewPage", () => {
  it("ONLINE reachability shows Dosegljiv and the last measurement", async () => {
    show(overview());
    expect(await screen.findByText("Dosegljiv")).toBeVisible();
    expect(screen.getByText(/4\.5 °C/)).toBeVisible();
  });
  it("a STALE thresholds section shows the values and the banner", async () => {
    show(overview({ thresholds: { ...overview().thresholds, status: "STALE" } }));
    expect(await screen.findByText("8.0")).toBeVisible();
    expect(screen.getByText(/Prikazani so zadnji znani podatki z/)).toBeVisible();
  });
  it("a slot with quantity 2 and threshold 3 is marked low stock", async () => {
    show(overview({ inventory: ok(page([slot({ quantity: 2 })])) }));
    expect(await screen.findByText("nizka zaloga")).toBeVisible();
    expect(await screen.findByText("Mleko 1 l")).toBeVisible();
  });
  it("an expired batch is marked poteklo", async () => {
    show(overview({ inventory: ok(page([slot({ expiryDate: "2020-01-01" })])) }));
    expect(await screen.findByText("poteklo")).toBeVisible();
  });
  it("no section prints raw JSON", async () => {
    show(overview());
    await screen.findByText("Dosegljiv");
    expect(document.body.textContent).not.toContain('{"');
  });
  it("shows the machine status in Slovenian", async () => {
    show(overview());
    await screen.findByText("Dosegljiv");
    expect(screen.getByText(/Stanje: Aktiven/)).toBeVisible();
    expect(document.body.textContent).not.toContain("ACTIVE");
  });
  it("an empty inventory says Ni zaloge. instead of a bare header", async () => {
    show(overview({ inventory: ok(page([])) }));
    expect(await screen.findByText("Ni zaloge.")).toBeVisible();
    expect(screen.queryByRole("columnheader", { name: "Serija" })).toBeNull();
  });
});
