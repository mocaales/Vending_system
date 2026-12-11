import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ReportsPage from "./ReportsPage";
import { fakeGateway, gatewayError, page, Routes } from "../test/fakeGateway";

vi.mock("../auth/AuthContext", () => ({
  useAuth: () => ({
    operator: { name: "A", email: "a@b.c", role: "ADMIN" },
    role: "ADMIN",
    canWrite: true,
    logout: vi.fn(),
  }),
}));

afterEach(() => vi.unstubAllGlobals());

const ok = (days: unknown[], products: unknown[] = []) => ({ days, products });

const mount = () =>
  render(
    <MemoryRouter>
      <ReportsPage />
    </MemoryRouter>,
  );

const routes = (extra: Routes = {}): Routes => ({
  "GET /api/v1/machines": [200, page([{ id: "m1", name: "MB", status: "ACTIVE" }])],
  ...extra,
});

it("empty window shows the empty state", async () => {
  fakeGateway(routes({ "GET /api/v1/sales/stats/daily": [200, ok([], [])] }));
  mount();
  expect(await screen.findAllByText("V izbranem obdobju ni prodaje.")).not.toHaveLength(0);
});

it("renders the daily chart and top products", async () => {
  fakeGateway(
    routes({
      "GET /api/v1/sales/stats/daily": [
        200,
        ok(
          [
            { date: "2026-11-29", currency: "EUR", salesCount: 3, quantity: 5, turnover: "12.00" },
            { date: "2026-11-30", currency: "EUR", salesCount: 1, quantity: 2, turnover: "4.00" },
          ],
          [
            { date: "2026-11-29", productId: "p1", quantity: 3, turnover: "6.00" },
            { date: "2026-11-30", productId: "p1", quantity: 2, turnover: "4.00" },
          ],
        ),
      ],
      "GET /api/v1/products/p1": [
        200,
        {
          id: "p1",
          name: "Mleko",
          categoryId: "c1",
          categoryName: "Mleko",
          referencePrice: "1.20",
          currency: "EUR",
          weightGrams: 1000,
          allergens: [],
          imageUrl: "https://x/y",
          status: "ACTIVE",
        },
      ],
    }),
  );
  mount();
  expect(await screen.findByRole("list", { name: "Promet po dneh" })).toBeInTheDocument();
  await waitFor(() => expect(screen.getByText("Mleko")).toBeVisible());
});

it("blocks ranges longer than 92 days", async () => {
  fakeGateway(routes({ "GET /api/v1/sales/stats/daily": [200, ok([])] }));
  mount();
  fireEvent.change(await screen.findByLabelText("Od"), { target: { value: "2026-01-01" } });
  fireEvent.change(screen.getByLabelText("Do"), { target: { value: "2026-12-31" } });
  expect(await screen.findByRole("alert")).toHaveTextContent(/ne presega 92 dni/);
  expect(screen.getByRole("button", { name: "Prenesi CSV" })).toBeDisabled();
});

it("shows a retry when the stats load fails", async () => {
  fakeGateway(routes({ "GET /api/v1/sales/stats/daily": [500, gatewayError("INTERNAL_ERROR")] }));
  mount();
  expect(await screen.findByText("Statistike ni bilo mogoče naložiti.")).toBeVisible();
  expect(screen.getByRole("button", { name: "Poskusi znova" })).toBeVisible();
});
