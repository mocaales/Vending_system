import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AccountPage from "./AccountPage";
const setSessionToken = vi.fn();
vi.mock("../auth/AuthContext", () => ({
  useAuth: () => ({ operator: { name: "Aleš", email: "a@b.c" }, setSessionToken }),
}));
afterEach(() => vi.unstubAllGlobals());
it("changes the password and replaces the session token", async () => {
  const token = { accessToken: "new", expiresAt: "2099-01-01", tokenType: "Bearer" };
  const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify(token)));
  vi.stubGlobal("fetch", fetch);
  render(
    <MemoryRouter>
      <AccountPage />
    </MemoryRouter>,
  );
  fireEvent.change(screen.getByLabelText("Trenutno geslo"), { target: { value: "old" } });
  fireEvent.change(screen.getByLabelText("Novo geslo"), { target: { value: "new-password-long" } });
  fireEvent.change(screen.getByLabelText("Ponovi novo geslo"), {
    target: { value: "new-password-long" },
  });
  fireEvent.submit(screen.getByRole("button", { name: "Spremeni geslo" }).closest("form")!);
  await waitFor(() => expect(setSessionToken).toHaveBeenCalledWith(token));
  expect(fetch).toHaveBeenCalledWith(
    expect.stringContaining("/api/v1/auth/password"),
    expect.objectContaining({
      method: "PUT",
      body: JSON.stringify({ currentPassword: "old", newPassword: "new-password-long" }),
    }),
  );
});
it("does not submit nonmatching passwords", () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  render(
    <MemoryRouter>
      <AccountPage />
    </MemoryRouter>,
  );
  fireEvent.change(screen.getByLabelText("Novo geslo"), { target: { value: "new-password-long" } });
  fireEvent.change(screen.getByLabelText("Ponovi novo geslo"), {
    target: { value: "different-password" },
  });
  fireEvent.submit(screen.getByRole("button", { name: "Spremeni geslo" }).closest("form")!);
  expect(screen.getByRole("alert")).toHaveTextContent("Gesli se ne ujemata.");
  expect(fetch).not.toHaveBeenCalled();
});
it("shows current password server validation", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: "VALIDATION_ERROR",
          details: [{ field: "currentPassword", issue: "invalid" }],
        }),
        { status: 422 },
      ),
    ),
  );
  render(
    <MemoryRouter>
      <AccountPage />
    </MemoryRouter>,
  );
  fireEvent.submit(screen.getByRole("button", { name: "Spremeni geslo" }).closest("form")!);
  expect(await screen.findByRole("alert")).toHaveTextContent("Trenutno geslo ni pravilno.");
});
