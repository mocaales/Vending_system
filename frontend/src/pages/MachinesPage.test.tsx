import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import MachinesPage from "./MachinesPage";
import { fakeGateway, gatewayError, page, Routes } from "../test/fakeGateway";

const M1 = {
  id: "m1",
  code: "VM-01",
  name: "Maribor",
  address: "Glavni trg 1",
  latitude: 46.55,
  longitude: 15.64,
  status: "ACTIVE",
  statusReason: null,
  serviceUntil: null,
  slots: [{ slotCode: "A1" }],
};
const RETIRED = { ...M1, id: "m2", name: "Stari", status: "RETIRED" };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const renderPage = () =>
  render(
    <MemoryRouter>
      <MachinesPage />
    </MemoryRouter>,
  );
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

async function fillAndSubmit() {
  fireEvent.click(await screen.findByRole("button", { name: "+ Dodaj avtomat" }));
  type("Oznaka (npr. VM-01)", "VM-02");
  type("Ime avtomata", "Ptuj");
  type("Naslov", "Slovenski trg 2");
  type("Zemljepisna širina", "46.55");
  type("Zemljepisna dolžina", "15.64");
  fireEvent.click(screen.getByRole("button", { name: "+ Predal" }));
  fireEvent.change(screen.getAllByLabelText("Oznaka predala")[1], { target: { value: "A2" } });
  fireEvent.change(screen.getAllByLabelText("Opis (neobvezno)")[1], { target: { value: "Mleko" } });
  fireEvent.click(screen.getByRole("button", { name: "Ustvari" }));
}

it("posts custom slots with numeric coordinates and omits empty labels", async () => {
  const routes: Routes = {
    "GET /api/v1/machines": [200, page([M1])],
    "POST /api/v1/machines": [201, { ...M1, machineKey: "secret-key-123", keyId: "k1" }],
  };
  const sent = fakeGateway(routes);
  renderPage();
  await fillAndSubmit();
  await screen.findByRole("dialog");
  const post = sent.find((r) => r.method === "POST")!;
  expect(post.body).toEqual({
    code: "VM-02",
    name: "Ptuj",
    address: "Slovenski trg 2",
    latitude: 46.55,
    longitude: 15.64,
    slots: [{ slotCode: "A1" }, { slotCode: "A2", label: "Mleko" }],
  });
});

it("shows the first key once and removes it after confirmation", async () => {
  fakeGateway({
    "GET /api/v1/machines": [200, page([M1])],
    "POST /api/v1/machines": [201, { ...M1, machineKey: "secret-key-123", keyId: "k1" }],
  });
  renderPage();
  await fillAndSubmit();
  const dialog = await screen.findByRole("dialog");
  expect(within(dialog).getAllByText("secret-key-123").length).toBeGreaterThan(0);
  fireEvent.click(screen.getByRole("button", { name: "Ključ sem shranil" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(screen.queryByText("secret-key-123")).toBeNull();
});

it("translates MACHINE_CODE_TAKEN", async () => {
  fakeGateway({
    "GET /api/v1/machines": [200, page([M1])],
    "POST /api/v1/machines": [409, gatewayError("MACHINE_CODE_TAKEN")],
  });
  renderPage();
  await fillAndSubmit();
  expect(await screen.findByRole("alert")).toHaveTextContent("Oznaka avtomata je že zasedena.");
});

it("lists retired machines on demand and hides edit for them", async () => {
  const sent = fakeGateway({
    "GET /api/v1/machines?limit=200": [200, page([M1])],
    "GET /api/v1/machines?limit=200&status=RETIRED": [200, page([RETIRED])],
  });
  renderPage();
  expect(await screen.findByRole("link", { name: "Uredi" })).toHaveAttribute(
    "href",
    "/machines/m1/edit",
  );
  fireEvent.change(screen.getByLabelText("Prikaži"), { target: { value: "RETIRED" } });
  await screen.findByText("Stari");
  expect(sent.some((r) => r.path === "/api/v1/machines?limit=200&status=RETIRED")).toBe(true);
  expect(screen.queryByRole("link", { name: "Uredi" })).toBeNull();
});

it("shows empty and error states, and MACHINE_HAS_STOCK on retire", async () => {
  fakeGateway({ "GET /api/v1/machines": [200, page([])] });
  renderPage();
  expect(await screen.findByText("Ni avtomatov. Dodajte prvega.")).toBeVisible();
  vi.unstubAllGlobals();

  fakeGateway({ "GET /api/v1/machines": [500, gatewayError("INTERNAL_ERROR")] });
  renderPage();
  expect(await screen.findByText("Seznama avtomatov ni bilo mogoče naložiti.")).toBeVisible();
  expect(screen.getByRole("button", { name: "Poskusi znova" })).toBeVisible();
});

it("asks for confirmation and reports MACHINE_HAS_STOCK", async () => {
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
  fakeGateway({
    "GET /api/v1/machines": [200, page([M1])],
    "DELETE /api/v1/machines/m1": [409, gatewayError("MACHINE_HAS_STOCK")],
  });
  renderPage();
  fireEvent.click(await screen.findByRole("button", { name: "Umakni" }));
  expect(confirm).toHaveBeenCalledWith(
    "Umik je dokončen. Avtomat mora biti brez zaloge. Nadaljujem?",
  );
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Avtomat ima zalogo. Pred umikom izpraznite vse predale.",
  );
});

it("opens SERVICE dialog with reason and serviceUntil and sends ISO body", async () => {
  const sent = fakeGateway({
    "GET /api/v1/machines?limit=200": [200, page([M1])],
    "PUT /api/v1/machines/m1/status": [
      200,
      {
        ...M1,
        status: "SERVICE",
        statusReason: "Napaka hladilnika",
        serviceUntil: "2099-01-01T10:00:00Z",
      },
    ],
  });
  renderPage();
  fireEvent.click(await screen.findByRole("button", { name: "V servis" }));
  fireEvent.change(screen.getByLabelText(/Razlog/i), { target: { value: "Napaka hladilnika" } });
  fireEvent.change(screen.getByLabelText(/Predviden konec/i), {
    target: { value: "2099-01-01T10:00" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Pošlji v servis" }));
  await waitFor(() => {
    const put = sent.find((r) => r.method === "PUT")!;
    const body = put.body as { status: string; reason?: string; serviceUntil?: string };
    expect(body.status).toBe("SERVICE");
    expect(body.reason).toBe("Napaka hladilnika");
    expect(body.serviceUntil).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
  });
});

it("shows statusReason and serviceUntil for SERVICE machines on the list", async () => {
  const SERVICE = {
    ...M1,
    status: "SERVICE",
    statusReason: "Prazen rezervoar",
    serviceUntil: "2099-01-01T10:00:00Z",
  };
  fakeGateway({ "GET /api/v1/machines?limit=200": [200, page([SERVICE])] });
  renderPage();
  await screen.findByText("Maribor");
  expect(screen.getByText(/Prazen rezervoar/)).toBeVisible();
  expect(screen.getByText(/v servisu do/i)).toBeVisible();
});
