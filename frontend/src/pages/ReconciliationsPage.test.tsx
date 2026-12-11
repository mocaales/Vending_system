import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ReconciliationsPage from "./ReconciliationsPage";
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
  sessionStorage.clear();
  setUnauthorizedHandler(() => {});
});

const sale = (over: Record<string, unknown> = {}) => ({
  saleId: "s1",
  machineId: "m1",
  slotId: "A1",
  productId: "p1",
  quantity: 2,
  unitPricePaid: "1.20",
  currency: "EUR",
  paymentMethod: "CARD",
  occurredAt: "2026-11-25T10:00:00Z",
  receivedAt: "2026-11-25T10:00:01Z",
  inventory: { state: "NEEDS_RECONCILIATION", reason: "INSUFFICIENT_STOCK" },
  reconciliation: null,
  ...over,
});
const baseRoutes = (items: unknown[]): Routes => ({
  "GET /api/v1/sales": [200, { ...page(items), limit: 50 }],
  "GET /api/v1/machines": [200, page([{ id: "m1", name: "Maribor", status: "ACTIVE", slots: [] }])],
  "GET /api/v1/products/p1": [200, { id: "p1", name: "Mleko", status: "ACTIVE" }],
});
const renderPage = (url = "/reconciliations") =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <ReconciliationsPage />
    </MemoryRouter>,
  );

it("loads the first page of open reconciliations and shows the reason text", async () => {
  const sent = fakeGateway(baseRoutes([sale()]));
  renderPage();
  expect(await screen.findByText("Premalo zaloge")).toBeInTheDocument();
  expect(sent.find((r) => r.path.startsWith("/api/v1/sales"))?.path).toBe(
    "/api/v1/sales?reconciliation=NEEDS_RECONCILIATION&limit=50&offset=0",
  );
  expect(await screen.findByText("Mleko")).toBeInTheDocument();
});

it("passes machineId from the URL to the list query", async () => {
  const sent = fakeGateway(baseRoutes([sale()]));
  renderPage("/reconciliations?machineId=m1");
  await screen.findByText("Premalo zaloge");
  expect(sent.find((r) => r.path.startsWith("/api/v1/sales"))?.path).toContain("machineId=m1");
});

it("disables saving for a whitespace-only note, then sends the trimmed resolution and removes the row", async () => {
  const sent = fakeGateway({
    ...baseRoutes([sale()]),
    "PUT /api/v1/sales/s1/reconciliation": [
      200,
      sale({ inventory: { state: "RESOLVED", reason: null } }),
    ],
  });
  renderPage();
  fireEvent.click(await screen.findByRole("button", { name: "Zapri neskladje" }));
  fireEvent.change(screen.getByLabelText("Opomba"), { target: { value: "   " } });
  expect(screen.getByRole("button", { name: "Shrani" })).toBeDisabled();
  expect(screen.getByText("Opomba je obvezna (1–500 znakov).")).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText("Razlika se odpiše brez popravka zaloge"));
  fireEvent.change(screen.getByLabelText("Opomba"), { target: { value: " Odpis " } });
  fireEvent.click(screen.getByRole("button", { name: "Shrani" }));
  expect(await screen.findByText("Neskladje je zaprto.")).toBeInTheDocument();
  expect(sent.find((r) => r.method === "PUT")?.body).toEqual({
    resolution: "WRITTEN_OFF",
    note: "Odpis",
  });
  expect(screen.queryByText("Premalo zaloge")).not.toBeInTheDocument();
});

it("explains INVALID_STATE_TRANSITION locally", async () => {
  fakeGateway({
    ...baseRoutes([sale()]),
    "PUT /api/v1/sales/s1/reconciliation": [409, gatewayError("INVALID_STATE_TRANSITION")],
  });
  renderPage();
  fireEvent.click(await screen.findByRole("button", { name: "Zapri neskladje" }));
  fireEvent.change(screen.getByLabelText("Opomba"), { target: { value: "x" } });
  fireEvent.click(screen.getByRole("button", { name: "Shrani" }));
  expect(
    await screen.findByText(
      "Prodaja ni več v stanju za uskladitev ali je že zaprta z drugačnimi podatki.",
    ),
  ).toBeInTheDocument();
});

it("shows the empty state", async () => {
  fakeGateway(baseRoutes([]));
  renderPage();
  expect(await screen.findByText("Ni odprtih neskladij.")).toBeInTheDocument();
});

it("pages with offset 50 and disables Previous on the first page", async () => {
  const many = Array.from({ length: 50 }, (_, i) => sale({ saleId: `s${i}` }));
  const sent = fakeGateway({
    ...baseRoutes(many),
    "GET /api/v1/sales": [200, { items: many, total: 120, limit: 50, offset: 0 }],
  });
  renderPage();
  await screen.findAllByText("Premalo zaloge");
  expect(screen.getByRole("button", { name: "Prejšnja" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Naslednja" }));
  await waitFor(() => expect(sent.some((r) => r.path.endsWith("offset=50"))).toBe(true));
});

it("drops the session on 401 through the shared client", async () => {
  sessionStorage.setItem("accessToken", "tok");
  const handler = vi.fn();
  setUnauthorizedHandler(handler);
  fakeGateway({ ...baseRoutes([]), "GET /api/v1/sales": [401, gatewayError("TOKEN_INVALID")] });
  renderPage();
  await screen.findByText("Seznama ni bilo mogoče naložiti.");
  expect(sessionStorage.getItem("accessToken")).toBeNull();
  expect(handler).toHaveBeenCalledWith("TOKEN_INVALID");
});

it("opening the close form moves focus to the first option", async () => {
  fakeGateway(baseRoutes([sale()]));
  renderPage();
  fireEvent.click(await screen.findByRole("button", { name: "Zapri neskladje" }));
  expect(screen.getByLabelText(/Zaloga je bila popravljena/)).toHaveFocus();
});
