import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import OperatorsPage from "./OperatorsPage";
import { fakeGateway, gatewayError, page } from "../test/fakeGateway";

vi.mock("../auth/AuthContext", () => ({
  useAuth: () => ({
    operator: { id: "o1", name: "Jaz", email: "jaz@x.si", role: "ADMIN" },
    role: "ADMIN",
    canWrite: true,
  }),
}));

const ME = {
  id: "o1",
  email: "jaz@x.si",
  name: "Jaz",
  status: "ACTIVE",
  role: "ADMIN",
  createdAt: "2026-11-01T10:00:00Z",
};
const OTHER = {
  id: "o2",
  email: "drugi@x.si",
  name: "Drugi",
  status: "ACTIVE",
  role: "ADMIN",
  createdAt: "2026-11-01T10:00:00Z",
};
const OFF = {
  id: "o3",
  email: "off@x.si",
  name: "Off",
  status: "DEACTIVATED",
  role: "VIEWER",
  createdAt: "2026-11-01T10:00:00Z",
  deactivatedAt: "2026-11-10T10:00:00Z",
};

afterEach(() => vi.unstubAllGlobals());

const mount = () =>
  render(
    <MemoryRouter>
      <OperatorsPage />
    </MemoryRouter>,
  );

it("filters by status and shows deactivated rows without actions", async () => {
  const sent = fakeGateway({
    "GET /api/v1/operators?limit=200": [200, page([ME, OTHER])],
    "GET /api/v1/operators?limit=200&status=DEACTIVATED": [200, page([OFF])],
  });
  mount();
  await screen.findByText("drugi@x.si");
  fireEvent.change(screen.getByLabelText("Filter po stanju"), { target: { value: "DEACTIVATED" } });
  expect(await screen.findByText(/Deaktiviran \(od/)).toBeVisible();
  expect(sent.some((r) => r.path === "/api/v1/operators?limit=200&status=DEACTIVATED")).toBe(true);
  expect(screen.queryByRole("button", { name: "Ponastavi geslo" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Deaktiviraj" })).toBeNull();
});

it("shows the empty state", async () => {
  fakeGateway({ "GET /api/v1/operators?limit=200": [200, page([])] });
  mount();
  expect(await screen.findByText("Ni operaterjev s tem stanjem.")).toBeVisible();
});

it("shows a retry on load failure", async () => {
  fakeGateway({ "GET /api/v1/operators?limit=200": [500, gatewayError("INTERNAL_ERROR")] });
  mount();
  expect(await screen.findByText("Seznama operaterjev ni bilo mogoče naložiti.")).toBeVisible();
  expect(screen.getByRole("button", { name: "Poskusi znova" })).toBeVisible();
});

it("edits an operator and saves email, name and role", async () => {
  const sent = fakeGateway({
    "GET /api/v1/operators?limit=200": [200, page([ME, OTHER])],
    "PUT /api/v1/operators/o2": [200, { ...OTHER, name: "Novo ime" }],
  });
  mount();
  await screen.findByText("drugi@x.si");
  fireEvent.click(screen.getByRole("button", { name: "Uredi drugi@x.si" }));
  fireEvent.change(screen.getByLabelText("Ime"), { target: { value: "Novo ime" } });
  fireEvent.change(screen.getByLabelText("Vloga"), { target: { value: "VIEWER" } });
  fireEvent.click(screen.getByRole("button", { name: "Shrani" }));
  expect(await screen.findByText("Podatki operaterja so shranjeni.")).toBeVisible();
  expect(sent.find((r) => r.method === "PUT")!.body).toEqual({
    email: "drugi@x.si",
    name: "Novo ime",
    role: "VIEWER",
  });
});

it("allows editing own account and shows OPERATOR_EMAIL_TAKEN", async () => {
  fakeGateway({
    "GET /api/v1/operators?limit=200": [200, page([ME])],
    "PUT /api/v1/operators/o1": [409, gatewayError("OPERATOR_EMAIL_TAKEN")],
  });
  mount();
  fireEvent.click(await screen.findByRole("button", { name: "Uredi jaz@x.si" }));
  fireEvent.click(screen.getByRole("button", { name: "Shrani" }));
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent("Ta e-naslov je že v uporabi."),
  );
});
