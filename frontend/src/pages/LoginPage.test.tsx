import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider } from "../auth/AuthContext";
import LoginPage from "./LoginPage";
afterEach(() => {
  sessionStorage.clear();
  vi.unstubAllGlobals();
});
it("explains registration and keeps invalid credentials inline without a toast", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        new Response(
          JSON.stringify({ code: "INVALID_CREDENTIALS", message: "invalid", traceId: "t" }),
          { status: 401 },
        ),
      ),
  );
  render(
    <MemoryRouter initialEntries={["/login"]}>
      <AuthProvider>
        <Toaster />
        <LoginPage />
      </AuthProvider>
    </MemoryRouter>,
  );
  expect(screen.getByText(/Registracije ni/)).toBeVisible();
  fireEvent.change(screen.getByLabelText("E-naslov"), { target: { value: "a@b.c" } });
  fireEvent.change(screen.getByLabelText("Geslo"), { target: { value: "wrong" } });
  fireEvent.submit(screen.getByRole("button", { name: "Prijava" }).closest("form")!);
  expect(await screen.findByRole("alert")).toHaveTextContent("Napačen e-naslov ali geslo.");
  expect(document.querySelector("[data-sonner-toast]")).toBeNull();
});
