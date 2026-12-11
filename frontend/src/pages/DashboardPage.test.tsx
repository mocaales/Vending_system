import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import DashboardPage from "./DashboardPage";
import { fakeGateway, page } from "../test/fakeGateway";

vi.mock("../auth/AuthContext", () => ({
  useAuth: () => ({
    operator: { name: "A", email: "a@b.c", role: "ADMIN" },
    role: "ADMIN",
    canWrite: true,
    logout: vi.fn(),
  }),
}));

const ok = <T,>(data: T) => ({ status: "OK", asOf: "2026-11-30T10:00:00Z", data });
const machines = ok(
  page([
    { id: "m1", name: "MB FERI", status: "ACTIVE" },
    { id: "m2", name: "LJ", status: "SERVICE" },
  ]),
);
const dashboard = (over: Record<string, unknown> = {}) => ({
  machines,
  alarms: ok(page([])),
  sales: ok({ totals: [], topProducts: [] }),
  ...over,
});
const show = (body: unknown) => {
  fakeGateway({
    "GET /api/v1/operator/dashboard": [200, body],
    "GET /api/v1/products/p1": [200, { id: "p1", name: "Mleko 1 l", status: "ACTIVE" }],
  });
  render(
    <MemoryRouter>
      <DashboardPage />
    </MemoryRouter>,
  );
};
afterEach(() => vi.unstubAllGlobals());

describe("DashboardPage", () => {
  it("shows today's sales amounts and top products by name", async () => {
    show(
      dashboard({
        sales: ok({
          totals: [{ currency: "EUR", salesCount: 3, quantity: 4, turnover: "7.50" }],
          topProducts: [{ productId: "p1", quantity: 4, turnover: "7.50" }],
        }),
      }),
    );
    expect(await screen.findByText(/3 prodaj/)).toHaveTextContent("4 kosov");
    expect(screen.getByText(/3 prodaj/)).toHaveTextContent("7,50 €");
    expect(await screen.findByText("Mleko 1 l")).toBeVisible();
    expect(screen.getByText("2 skupaj · aktivnih 1 · v servisu 1")).toBeVisible();
  });
  it("empty totals show the no-sales text", async () => {
    show(dashboard());
    expect(await screen.findByText("Danes še ni prodaj.")).toBeVisible();
  });
  it("an UNAVAILABLE alarms section does not break the other cards", async () => {
    show(
      dashboard({ alarms: { status: "UNAVAILABLE", asOf: "2026-11-30T10:00:00Z", data: null } }),
    );
    expect(await screen.findByText("Podatki trenutno niso na voljo.")).toBeVisible();
    expect(screen.getByText("Danes še ni prodaj.")).toBeVisible();
    expect(screen.getByText("2 skupaj · aktivnih 1 · v servisu 1")).toBeVisible();
  });
});
