import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes as RRoutes } from "react-router-dom";
import MachineEditPage from "./MachineEditPage";
import MachinesPage from "./MachinesPage";
import { fakeGateway, gatewayError, page } from "../test/fakeGateway";

const M1 = {
  id: "m1",
  code: "VM-01",
  name: "Maribor",
  address: "Glavni trg 1",
  latitude: 46.55,
  longitude: 15.64,
  status: "ACTIVE",
  slots: [{ slotCode: "A1" }],
};

afterEach(() => vi.unstubAllGlobals());

const mount = () =>
  render(
    <MemoryRouter initialEntries={["/machines/m1/edit"]}>
      <RRoutes>
        <Route path="/machines/:id/edit" element={<MachineEditPage />} />
        <Route path="/machines" element={<MachinesPage />} />
      </RRoutes>
    </MemoryRouter>,
  );

it("saves exactly name, address, latitude and longitude and redirects with a message", async () => {
  const sent = fakeGateway({
    "GET /api/v1/machines/m1": [200, M1],
    "PUT /api/v1/machines/m1": [200, { ...M1, address: "Nov naslov 5" }],
    "GET /api/v1/machines": [200, page([M1])],
  });
  mount();
  const address = await screen.findByLabelText("Naslov");
  fireEvent.change(address, { target: { value: "Nov naslov 5" } });
  fireEvent.click(screen.getByRole("button", { name: "Shrani" }));
  expect(await screen.findByText("Avtomat je shranjen.")).toBeVisible();
  const put = sent.find((r) => r.method === "PUT")!;
  expect(Object.keys(put.body as object).sort()).toEqual([
    "address",
    "latitude",
    "longitude",
    "name",
  ]);
  expect(put.body).toMatchObject({ address: "Nov naslov 5", latitude: 46.55, longitude: 15.64 });
});

it("disables the form for a retired machine", async () => {
  fakeGateway({ "GET /api/v1/machines/m1": [200, { ...M1, status: "RETIRED" }] });
  mount();
  expect(await screen.findByText("Umaknjenega avtomata ni mogoče urejati.")).toBeVisible();
  expect(screen.getByLabelText("Ime avtomata")).toBeDisabled();
  expect(screen.getByRole("button", { name: "Shrani" })).toBeDisabled();
});

it("shows not found and MACHINE_RETIRED on save", async () => {
  fakeGateway({ "GET /api/v1/machines/m1": [404, gatewayError("MACHINE_NOT_FOUND")] });
  mount();
  expect(await screen.findByText("Avtomat ni najden.")).toBeVisible();
  vi.unstubAllGlobals();

  fakeGateway({
    "GET /api/v1/machines/m1": [200, M1],
    "PUT /api/v1/machines/m1": [409, gatewayError("MACHINE_RETIRED")],
  });
  mount();
  fireEvent.click((await screen.findAllByRole("button", { name: "Shrani" }))[0]);
  await waitFor(() =>
    expect(screen.getAllByText("Umaknjenega avtomata ni mogoče urejati.").length).toBeGreaterThan(
      0,
    ),
  );
});
