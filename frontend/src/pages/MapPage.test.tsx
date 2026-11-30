import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { ReactNode } from "react";
import MapPage from "./MapPage";
import { fakeGateway, gatewayError } from "../test/fakeGateway";

vi.mock("react-leaflet", () => ({
  MapContainer: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  TileLayer: () => null,
  Marker: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Popup: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  useMap: () => ({ flyTo: vi.fn() }),
}));

afterEach(() => vi.unstubAllGlobals());

const machine = {
  id: "m1",
  name: "Avtomat A",
  address: "Glavni trg 1",
  latitude: 46,
  longitude: 15,
  available: true,
};

it("selects a machine with the keyboard and shows its availability", async () => {
  fakeGateway({
    "GET /api/v1/public/machines": [200, { items: [machine], total: 1 }],
    "GET /api/v1/public/machines/m1/availability": [
      200,
      {
        machineId: "m1",
        status: "OK",
        asOf: "2026-11-30T10:00:00Z",
        slots: [{ slotCode: "A1", productId: "p1", productName: "Mleko" }],
      },
    ],
  });
  render(
    <MemoryRouter>
      <MapPage />
    </MemoryRouter>,
  );
  const button = await screen.findByRole("button", { name: /Avtomat A/ });
  const user = userEvent.setup();
  while (document.activeElement !== button) await user.tab();
  await user.keyboard("{Enter}");
  expect(await screen.findByText("Mleko — predal A1")).toBeInTheDocument();
  expect(screen.getByRole("region", { name: "Avtomat A" })).toBeInTheDocument();
});

it("shows the rate-limit text, not the login one, when the list is limited", async () => {
  fakeGateway({
    "GET /api/v1/public/machines": [429, gatewayError("RATE_LIMITED"), { "Retry-After": "12" }],
  });
  render(
    <MemoryRouter>
      <MapPage />
    </MemoryRouter>,
  );
  expect(await screen.findByText("Preveč zahtev. Poskusite znova čez 12 s.")).toBeInTheDocument();
});
