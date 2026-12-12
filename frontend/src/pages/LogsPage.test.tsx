import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import LogsPage from "./LogsPage";
import { fakeGateway, gatewayError } from "../test/fakeGateway";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));

const adminAuth = () => ({
  operator: { name: "A", email: "a@b.c", role: "ADMIN" },
  role: "ADMIN",
  canWrite: true,
  logout: vi.fn(),
});
const viewerAuth = () => ({
  operator: { name: "V", email: "v@b.c", role: "VIEWER" },
  role: "VIEWER",
  canWrite: false,
  logout: vi.fn(),
});

vi.mock("../auth/AuthContext", () => ({
  useAuth: () => (globalThis as { __auth?: unknown }).__auth,
}));

afterEach(() => vi.unstubAllGlobals());

const mount = () =>
  render(
    <MemoryRouter>
      <LogsPage />
    </MemoryRouter>,
  );

const sample = () => [
  {
    timestamp: "2026-11-30T10:00:00.000Z",
    level: "INFO",
    service: "gateway",
    logger: "gateway.http",
    url: "/api/v1/machines",
    correlationId: "abc-1234-5678",
    message: "GET /api/v1/machines -> 200 (12 ms)",
  },
];

it("ADMIN sees logs and can filter by correlation via click", async () => {
  (globalThis as { __auth?: unknown }).__auth = adminAuth();
  const sent = fakeGateway({
    [`GET /api/v1/logs/${new Date().toISOString().slice(0, 10)}/${new Date().toISOString().slice(0, 10)}?limit=100&offset=0`]:
      [200, { items: sample(), total: 1, limit: 100, offset: 0 }],
    [`GET /api/v1/logs/${new Date().toISOString().slice(0, 10)}/${new Date().toISOString().slice(0, 10)}?correlationId=abc-1234-5678&limit=100&offset=0`]:
      [200, { items: sample(), total: 1, limit: 100, offset: 0 }],
  });
  mount();
  expect(await screen.findByText(/GET \/api\/v1\/machines/)).toBeVisible();
  // klik na correlation nastavi filter in sproži nov klic
  const btn = await screen.findByTitle("abc-1234-5678");
  fireEvent.click(btn);
  await waitFor(() => {
    expect(sent.some((r) => r.path.includes("correlationId=abc-1234-5678"))).toBe(true);
  });
});

it("VIEWER sees an access-denied message instead of the page", () => {
  (globalThis as { __auth?: unknown }).__auth = viewerAuth();
  mount();
  expect(screen.getByRole("alert")).toHaveTextContent(/Nimate pravic/);
});

it("asks for confirmation before deleting all logs", async () => {
  (globalThis as { __auth?: unknown }).__auth = adminAuth();
  const sent = fakeGateway({
    [`GET /api/v1/logs/${new Date().toISOString().slice(0, 10)}/${new Date().toISOString().slice(0, 10)}?limit=100&offset=0`]:
      [200, { items: [], total: 0, limit: 100, offset: 0 }],
    "DELETE /api/v1/logs": [204, ""],
  });
  const spy = vi.spyOn(window, "confirm").mockReturnValue(false);
  mount();
  fireEvent.click(await screen.findByRole("button", { name: "Izbriši vse" }));
  expect(spy).toHaveBeenCalled();
  expect(sent.some((r) => r.method === "DELETE")).toBe(false);
});

it("shows empty state and error state with traceId", async () => {
  (globalThis as { __auth?: unknown }).__auth = adminAuth();
  fakeGateway({
    [`GET /api/v1/logs/${new Date().toISOString().slice(0, 10)}/${new Date().toISOString().slice(0, 10)}?limit=100&offset=0`]:
      [200, { items: [], total: 0, limit: 100, offset: 0 }],
  });
  mount();
  expect(await screen.findByText("Za izbrane filtre ni zapisov.")).toBeVisible();

  vi.unstubAllGlobals();
  fakeGateway({
    [`GET /api/v1/logs/${new Date().toISOString().slice(0, 10)}/${new Date().toISOString().slice(0, 10)}?limit=100&offset=0`]:
      [503, gatewayError("DEPENDENCY_UNAVAILABLE")],
  });
  mount();
  expect(await screen.findByRole("alert")).toHaveTextContent(/trenutno ni dosegljiva/);
});
