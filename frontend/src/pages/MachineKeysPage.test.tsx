import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes as RRoutes } from "react-router-dom";
import MachineKeysPage from "./MachineKeysPage";
import { fakeGateway, gatewayError, Routes } from "../test/fakeGateway";

const key = (n: number, status = "ACTIVE") => ({
  keyId: `k${n}`,
  label: `Ključ ${n}`,
  hint: `abc${n}`,
  status,
  createdAt: "2026-11-01T10:00:00Z",
  revokedAt: status === "REVOKED" ? "2026-11-02T10:00:00Z" : null,
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const mount = () =>
  render(
    <MemoryRouter initialEntries={["/machines/m1/keys"]}>
      <RRoutes>
        <Route path="/machines/:id/keys" element={<MachineKeysPage />} />
      </RRoutes>
    </MemoryRouter>,
  );

const keys = (items: unknown[]): Routes => ({
  "GET /api/v1/machines/m1/keys": [200, { items }],
});

it("creates a key without label (body {}) and shows it in a dialog", async () => {
  const sent = fakeGateway({
    ...keys([key(1)]),
    "POST /api/v1/machines/m1/keys": [201, { ...key(2), machineKey: "brand-new-key" }],
  });
  mount();
  fireEvent.click(await screen.findByRole("button", { name: "Ustvari ključ" }));
  const dialog = await screen.findByRole("dialog");
  expect(dialog).toHaveTextContent("brand-new-key");
  expect(sent.find((r) => r.method === "POST")!.body).toEqual({});
  fireEvent.click(screen.getByRole("button", { name: "Ključ sem shranil" }));
  await waitFor(() => expect(screen.queryByText("brand-new-key")).toBeNull());
});

it("sends the label when entered", async () => {
  const sent = fakeGateway({
    ...keys([]),
    "POST /api/v1/machines/m1/keys": [201, { ...key(1), machineKey: "k" }],
  });
  mount();
  fireEvent.change(await screen.findByLabelText("Oznaka ključa (neobvezno)"), {
    target: { value: "Simulator" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Ustvari ključ" }));
  await screen.findByRole("dialog");
  expect(sent.find((r) => r.method === "POST")!.body).toEqual({ label: "Simulator" });
});

it("disables creation at 3 active keys", async () => {
  fakeGateway(keys([key(1), key(2), key(3), key(4, "REVOKED")]));
  mount();
  expect(await screen.findByRole("button", { name: "Ustvari ključ" })).toBeDisabled();
  expect(screen.getByText(/Avtomat ima največ 3 aktivne ključe/)).toBeVisible();
  expect(screen.getByRole("cell", { name: "Preklican" })).toBeVisible();
});

it("shows KEY_LIMIT_REACHED from the server", async () => {
  fakeGateway({
    ...keys([key(1)]),
    "POST /api/v1/machines/m1/keys": [409, gatewayError("KEY_LIMIT_REACHED")],
  });
  mount();
  fireEvent.click(await screen.findByRole("button", { name: "Ustvari ključ" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Avtomat ima že 3 aktivne ključe. Prekličite enega, preden dodate novega.",
  );
});

it("confirms before revoking a key", async () => {
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
  const sent = fakeGateway({
    ...keys([key(1)]),
    "DELETE /api/v1/machines/m1/keys/k1": [204, null],
  });
  mount();
  fireEvent.click(await screen.findByRole("button", { name: "Prekliči ključ Ključ 1" }));
  expect(confirm).toHaveBeenCalledWith(
    "Ključ bo takoj neveljaven. Simulator s tem ključem ne bo več mogel pošiljati podatkov.",
  );
  await waitFor(() => expect(sent.some((r) => r.method === "DELETE")).toBe(true));
});
