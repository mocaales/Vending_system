import { render, screen } from "@testing-library/react";
import AvailabilityPanel from "./AvailabilityPanel";
import { fakeGateway, gatewayError } from "../test/fakeGateway";

afterEach(() => vi.unstubAllGlobals());

const machine = {
  id: "m1",
  name: "Avtomat A",
  address: "Glavni trg 1",
  latitude: 46,
  longitude: 15,
  available: true,
};
const PATH = "GET /api/v1/public/machines/m1/availability";
const avail = (status: string, slots: unknown) => ({
  machineId: "m1",
  status,
  asOf: "2026-11-30T10:00:00Z",
  slots,
});

it("shows unreachable stock data, never 'no products'", async () => {
  fakeGateway({ [PATH]: [200, avail("UNAVAILABLE", null)] });
  render(<AvailabilityPanel machine={machine} />);
  expect(await screen.findByText(/Podatki o zalogi trenutno niso na voljo/)).toBeInTheDocument();
  expect(screen.queryByText("Trenutno ni razpoložljivih izdelkov.")).not.toBeInTheDocument();
});

it("shows the empty state for OK with no slots", async () => {
  fakeGateway({ [PATH]: [200, avail("OK", [])] });
  render(<AvailabilityPanel machine={machine} />);
  expect(await screen.findByText("Trenutno ni razpoložljivih izdelkov.")).toBeInTheDocument();
});

it("lists products by slot code, with a fallback name", async () => {
  fakeGateway({
    [PATH]: [
      200,
      avail("OK", [
        { slotCode: "B2", productId: "p2", productName: "Jajca" },
        { slotCode: "A1", productId: "p1", productName: null },
      ]),
    ],
  });
  render(<AvailabilityPanel machine={machine} />);
  expect(await screen.findByText("Izdelek — predal A1")).toBeInTheDocument();
  const items = screen.getAllByRole("listitem").map((li) => li.textContent);
  expect(items).toEqual(["Izdelek — predal A1", "Jajca — predal B2"]);
});

it("shows the retry time from Retry-After on 429", async () => {
  fakeGateway({ [PATH]: [429, gatewayError("RATE_LIMITED"), { "Retry-After": "30" }] });
  render(<AvailabilityPanel machine={machine} />);
  expect(await screen.findByText("Preveč zahtev. Poskusite znova čez 30 s.")).toBeInTheDocument();
});

it("does not fetch for a machine in service", () => {
  fakeGateway({});
  render(<AvailabilityPanel machine={{ ...machine, available: false }} />);
  expect(fetch).not.toHaveBeenCalled();
  expect(screen.getByText("Avtomat je v servisu in trenutno ne prodaja.")).toBeInTheDocument();
});
