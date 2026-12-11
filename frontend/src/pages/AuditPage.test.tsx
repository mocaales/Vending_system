import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AuditPage from "./AuditPage";
import { fakeGateway, gatewayError, page } from "../test/fakeGateway";

vi.mock("../auth/AuthContext", () => ({
  useAuth: () => ({
    operator: { name: "A", email: "a@b.c", role: "ADMIN" },
    role: "ADMIN",
    canWrite: true,
    logout: vi.fn(),
  }),
}));

afterEach(() => vi.unstubAllGlobals());

const OP = {
  id: "o1",
  email: "ales@x.si",
  name: "Aleš",
  status: "ACTIVE",
  role: "ADMIN",
  createdAt: "2026-11-01T10:00:00Z",
};
const event = (over: Record<string, unknown> = {}) => ({
  id: "e1",
  occurredAt: "2026-11-30T10:00:00Z",
  operatorId: "o1",
  operatorEmail: "ales@x.si",
  method: "PUT",
  path: "/api/v1/machines/abc/status",
  statusCode: 200,
  traceId: "trace-1234567890",
  ...over,
});

const mount = () =>
  render(
    <MemoryRouter>
      <AuditPage />
    </MemoryRouter>,
  );

it("lists events, translates known paths and filters by operator", async () => {
  const sent = fakeGateway({
    "GET /api/v1/operators?limit=200": [200, page([OP])],
    "GET /api/v1/audit?limit=50&offset=0": [
      200,
      {
        items: [event(), event({ id: "e2", method: "DELETE", path: "/api/v1/machines/abc" })],
        total: 2,
        limit: 50,
        offset: 0,
      },
    ],
    "GET /api/v1/audit?operatorId=o1&limit=50&offset=0": [
      200,
      { items: [event()], total: 1, limit: 50, offset: 0 },
    ],
  });
  mount();
  expect(await screen.findByText("Sprememba stanja avtomata")).toBeVisible();
  expect(screen.getByText("Umik avtomata")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Operater"), { target: { value: "o1" } });
  await screen.findByText("Sprememba stanja avtomata");
  expect(sent.some((r) => r.path.includes("operatorId=o1"))).toBe(true);
});

it("shows empty state and error state", async () => {
  fakeGateway({
    "GET /api/v1/operators?limit=200": [200, page([])],
    "GET /api/v1/audit?limit=50&offset=0": [200, { items: [], total: 0, limit: 50, offset: 0 }],
  });
  mount();
  expect(await screen.findByText("Za izbrane filtre ni dogodkov.")).toBeVisible();

  vi.unstubAllGlobals();
  fakeGateway({
    "GET /api/v1/operators?limit=200": [200, page([])],
    "GET /api/v1/audit?limit=50&offset=0": [500, gatewayError("INTERNAL_ERROR")],
  });
  mount();
  expect(await screen.findByRole("alert")).toHaveTextContent(/napake na strežniku/i);
});
