import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ClosingsPage from "./ClosingsPage";
import { setUnauthorizedHandler } from "../api/client";
import { fakeGateway, gatewayError, page, Routes } from "../test/fakeGateway";

vi.mock("../auth/AuthContext", () => ({
  useAuth: () => ({
    operator: { name: "A", email: "a@b.c", role: "ADMIN" },
    role: "ADMIN",
    canWrite: true,
    logout: vi.fn(),
  }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  sessionStorage.clear();
  setUnauthorizedHandler(() => {});
});

const closing = (over: Record<string, unknown> = {}) => ({
  id: "c1",
  date: "2026-11-25",
  machineId: "m1",
  status: "DRAFT",
  note: "stara",
  totals: [
    { currency: "EUR", salesCount: 3, quantity: 4, turnover: "5.00" },
    { currency: "USD", salesCount: 1, quantity: 1, turnover: "2.00" },
  ],
  openReconciliations: 0,
  createdAt: "2026-11-26T00:00:00Z",
  createdBy: "u",
  updatedAt: "2026-11-26T00:00:00Z",
  ...over,
});
const routes = (items: unknown[]): Routes => ({
  "GET /api/v1/sales/closings": [200, page(items)],
  "GET /api/v1/machines": [200, page([{ id: "m1", name: "Maribor", status: "ACTIVE", slots: [] }])],
});
const renderPage = () =>
  render(
    <MemoryRouter>
      <ClosingsPage />
    </MemoryRouter>,
  );
const putBody = (sent: { method: string; body: unknown }[]) =>
  sent.find((r) => r.method === "PUT")?.body;

it("shows a totals line for every currency", async () => {
  fakeGateway(routes([closing()]));
  renderPage();
  expect(await screen.findByText(/3 prodaj · 4 kosov/)).toBeInTheDocument();
  expect(screen.getByText(/1 prodaj · 1 kosov/)).toBeInTheDocument();
});

it("edits the note of a draft with the required status", async () => {
  const sent = fakeGateway({
    ...routes([closing()]),
    "PUT /api/v1/sales/closings/c1": [200, closing({ note: "nova" })],
  });
  renderPage();
  fireEvent.click(await screen.findByRole("button", { name: "Uredi opombo" }));
  fireEvent.change(screen.getByLabelText("Opomba zaključka"), { target: { value: "nova" } });
  fireEvent.click(screen.getByRole("button", { name: "Shrani" }));
  expect(await screen.findByText("nova")).toBeInTheDocument();
  expect(putBody(sent)).toEqual({ status: "DRAFT", note: "nova" });
});

it("confirms after the confirmation prompt, keeping the note", async () => {
  const ask = vi.spyOn(window, "confirm").mockReturnValue(true);
  const sent = fakeGateway({
    ...routes([closing()]),
    "PUT /api/v1/sales/closings/c1": [200, closing({ status: "CONFIRMED" })],
  });
  renderPage();
  fireEvent.click(await screen.findByRole("button", { name: "Potrdi" }));
  await waitFor(() => expect(putBody(sent)).toBeDefined());
  expect(ask).toHaveBeenCalledWith(
    "Potrjenega zaključka ni mogoče več spreminjati ali brisati. Potrdim?",
  );
  expect(putBody(sent)).toEqual({ status: "CONFIRMED", note: "stara" });
});

it("links to the reconciliations screen when confirming fails on open reconciliations", async () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
  fakeGateway({
    ...routes([closing({ openReconciliations: 2 })]),
    "PUT /api/v1/sales/closings/c1": [409, gatewayError("CLOSING_HAS_OPEN_RECONCILIATION")],
  });
  renderPage();
  fireEvent.click(await screen.findByRole("button", { name: "Potrdi" }));
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("Zaključek ima odprte uskladitve.");
  expect(within(alert).getByRole("link", { name: "Uskladitve" })).toHaveAttribute(
    "href",
    "/reconciliations?machineId=m1",
  );
});

it("deletes all drafts of a day and reports the count", async () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
  const sent = fakeGateway({
    ...routes([closing()]),
    "DELETE /api/v1/sales/closings": [200, { deleted: 2 }],
  });
  renderPage();
  fireEvent.change(await screen.findByLabelText("Datum osnutkov za brisanje"), {
    target: { value: "2026-11-25" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Izbriši osnutke dneva" }));
  expect(await screen.findByText("Izbrisanih osnutkov: 2.")).toBeInTheDocument();
  expect(sent.find((r) => r.method === "DELETE")?.path).toBe(
    "/api/v1/sales/closings?date=2026-11-25",
  );
});

it("adds status=CONFIRMED to the query when filtering", async () => {
  const sent = fakeGateway(routes([]));
  renderPage();
  await screen.findByText("Za izbrano obdobje ni zaključkov.");
  fireEvent.change(screen.getByLabelText("Stanje"), { target: { value: "CONFIRMED" } });
  await waitFor(() =>
    expect(
      sent.some((r) => r.path.includes("/closings") && r.path.includes("status=CONFIRMED")),
    ).toBe(true),
  );
});

it("creates a closing for a chosen machine and omits empty fields", async () => {
  const sent = fakeGateway({
    ...routes([]),
    "POST /api/v1/sales/closings": [201, closing()],
  });
  renderPage();
  fireEvent.click(await screen.findByRole("button", { name: "+ Nov zaključek" }));
  fireEvent.change(screen.getByLabelText("Datum"), { target: { value: "2026-11-25" } });
  fireEvent.change(screen.getByLabelText("Avtomat zaključka"), { target: { value: "m1" } });
  fireEvent.click(screen.getByRole("button", { name: "Ustvari" }));
  await waitFor(() => expect(sent.some((r) => r.method === "POST")).toBe(true));
  expect(sent.find((r) => r.method === "POST")?.body).toEqual({
    date: "2026-11-25",
    machineId: "m1",
  });
});

it("drops the session on 401 through the shared client", async () => {
  sessionStorage.setItem("accessToken", "tok");
  const handler = vi.fn();
  setUnauthorizedHandler(handler);
  fakeGateway({
    ...routes([]),
    "GET /api/v1/sales/closings": [401, gatewayError("TOKEN_EXPIRED")],
  });
  renderPage();
  await screen.findByText("Seznama zaključkov ni bilo mogoče naložiti.");
  expect(sessionStorage.getItem("accessToken")).toBeNull();
  expect(handler).toHaveBeenCalledWith("TOKEN_EXPIRED");
});
