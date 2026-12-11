import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import MachinesPage from "./MachinesPage";
import ProductsPage from "./ProductsPage";
import OperatorsPage from "./OperatorsPage";
import { fakeGateway, page } from "../test/fakeGateway";

// VIEWER: branje je dovoljeno, pisanje mora biti skrito v UI.
vi.mock("../auth/AuthContext", () => ({
  useAuth: () => ({
    operator: { id: "me", name: "Peter Pregledovalec", email: "p@x.si", role: "VIEWER" },
    role: "VIEWER",
    canWrite: false,
  }),
}));

afterEach(() => vi.unstubAllGlobals());

const M = {
  id: "m1",
  code: "VM-01",
  name: "Maribor",
  address: "Glavni trg 1",
  latitude: 46.55,
  longitude: 15.64,
  status: "ACTIVE",
  slots: [{ slotCode: "A1" }],
};
const CAT = { id: "c1", name: "Mleko", description: null };
const PRD = {
  id: "p1",
  name: "Mleko 1 l",
  categoryId: "c1",
  categoryName: "Mleko",
  referencePrice: "1.20",
  currency: "EUR",
  weightGrams: 1030,
  allergens: [],
  imageUrl: "https://x/y",
  status: "ACTIVE",
};
const OP = {
  id: "o1",
  email: "a@x.si",
  name: "A",
  status: "ACTIVE",
  role: "ADMIN",
  createdAt: "2026-11-01T10:00:00Z",
};

const mount = (node: React.ReactNode) => render(<MemoryRouter>{node}</MemoryRouter>);

it("Avtomati: VIEWER ne vidi gumba za dodajanje, umik ali urejanje", async () => {
  fakeGateway({ "GET /api/v1/machines?limit=200": [200, page([M])] });
  mount(<MachinesPage />);
  // branje deluje
  await screen.findByText("Maribor");
  // pisanje je skrito
  expect(screen.queryByRole("button", { name: "+ Dodaj avtomat" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Umakni" })).toBeNull();
  expect(screen.queryByRole("button", { name: "V servis" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Uredi" })).toBeNull();
  // branje linkov ostane
  expect(screen.getByRole("link", { name: "Ključi" })).toBeVisible();
});

it("Izdelki: VIEWER ne vidi gumbov za dodajanje, urejanje ali arhiv", async () => {
  fakeGateway({
    "GET /api/v1/categories": [200, page([CAT])],
    "GET /api/v1/products": [200, page([PRD])],
  });
  mount(<ProductsPage />);
  await screen.findByText("Mleko 1 l");
  expect(screen.queryByRole("button", { name: "+ Dodaj izdelek" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Uredi" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Arhiviraj" })).toBeNull();
});

it("Operaterji: VIEWER vidi seznam brez stolpca Dejanja in brez gumba za dodajanje", async () => {
  fakeGateway({ "GET /api/v1/operators?limit=200": [200, page([OP])] });
  mount(<OperatorsPage />);
  await screen.findByText("a@x.si");
  expect(screen.queryByRole("button", { name: "+ Dodaj operaterja" })).toBeNull();
  expect(screen.queryByRole("columnheader", { name: "Dejanja" })).toBeNull();
  // vloga je vidna
  expect(screen.getByRole("columnheader", { name: "Vloga" })).toBeVisible();
});
