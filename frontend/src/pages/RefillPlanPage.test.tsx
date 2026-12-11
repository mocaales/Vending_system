import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import RefillPlanPage from "./RefillPlanPage";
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

const machineRoute = { id: "m1", name: "Maribor FERI", address: "Glavni trg 1", status: "ACTIVE" };

const mount = () =>
  render(
    <MemoryRouter>
      <RefillPlanPage />
    </MemoryRouter>,
  );

it("groups items by machine and renders reason badges", async () => {
  fakeGateway({
    "GET /api/v1/machines": [200, page([machineRoute])],
    "GET /api/v1/inventory/refill-plan?expiryWithinDays=2": [
      200,
      {
        total: 2,
        items: [
          {
            machineId: "m1",
            slot: "A1",
            productId: "p1",
            batchCode: "B1",
            expiryDate: "2026-12-10",
            quantity: 0,
            lowStockThreshold: 2,
            reasons: ["EMPTY"],
          },
          {
            machineId: "m1",
            slot: "A2",
            productId: "p2",
            batchCode: "B2",
            expiryDate: "2026-12-01",
            quantity: 1,
            lowStockThreshold: 3,
            reasons: ["LOW_STOCK", "EXPIRING_SOON"],
          },
        ],
      },
    ],
    "GET /api/v1/products?status=ACTIVE&ids=p1%2Cp2": [200, page([])],
  });
  mount();
  expect(await screen.findByRole("heading", { name: "Maribor FERI" })).toBeInTheDocument();
  expect(screen.getByText("Prazen predal")).toBeVisible();
  expect(screen.getByText("Nizka zaloga")).toBeVisible();
  expect(screen.getByText("Rok se izteka")).toBeVisible();
});

it("shows empty message when plan is empty", async () => {
  fakeGateway({
    "GET /api/v1/machines": [200, page([machineRoute])],
    "GET /api/v1/inventory/refill-plan?expiryWithinDays=2": [200, { total: 0, items: [] }],
  });
  mount();
  expect(await screen.findByText("Trenutno nič ni za napolniti ali odstraniti.")).toBeVisible();
});

it("shows error message when load fails", async () => {
  fakeGateway({
    "GET /api/v1/machines": [200, page([machineRoute])],
    "GET /api/v1/inventory/refill-plan?expiryWithinDays=2": [500, gatewayError("INTERNAL_ERROR")],
  });
  mount();
  expect(await screen.findByRole("alert")).toHaveTextContent(/napake na strežniku/i);
});

it("changes expiryWithinDays and refetches", async () => {
  const sent = fakeGateway({
    "GET /api/v1/machines": [200, page([machineRoute])],
    "GET /api/v1/inventory/refill-plan?expiryWithinDays=2": [200, { total: 0, items: [] }],
    "GET /api/v1/inventory/refill-plan?expiryWithinDays=7": [200, { total: 0, items: [] }],
  });
  mount();
  await screen.findByText("Trenutno nič ni za napolniti ali odstraniti.");
  fireEvent.change(screen.getByLabelText(/Rok se izteka v/i), { target: { value: "7" } });
  await screen.findByText("Trenutno nič ni za napolniti ali odstraniti.");
  expect(sent.some((r) => r.path.includes("expiryWithinDays=7"))).toBe(true);
});
