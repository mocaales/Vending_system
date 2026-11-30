import { fireEvent, render, screen, waitFor, act } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider, useAuth } from "./AuthContext";
import { ProtectedRoute } from "../components/ProtectedRoute";
import { authApi } from "../api/client";
const operator = {
  id: "self",
  email: "real@example.com",
  name: "Real",
  status: "ACTIVE",
  createdAt: "2026-01-01",
};
function Identity() {
  const { operator, logout } = useAuth();
  return (
    <>
      <p>{operator?.email}</p>
      <button onClick={logout}>Logout</button>
      <button onClick={() => Promise.allSettled([authApi.me(), authApi.me()])}>Refresh</button>
    </>
  );
}
function mount() {
  return render(
    <MemoryRouter>
      <AuthProvider>
        <Toaster />
        <Routes>
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <Identity />
              </ProtectedRoute>
            }
          />
          <Route path="/login" element={<p>Login</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}
beforeEach(() => {
  sessionStorage.setItem("accessToken", "token");
  sessionStorage.setItem("expiresAt", "2099-01-01T00:00:00Z");
});
afterEach(() => {
  sessionStorage.clear();
  vi.unstubAllGlobals();
});
it("loads the actual operator and does not render protected content before me completes", async () => {
  let resolve!: (response: Response) => void;
  vi.stubGlobal(
    "fetch",
    vi.fn(
      () =>
        new Promise<Response>((r) => {
          resolve = r;
        }),
    ),
  );
  mount();
  expect(screen.getByRole("status")).toHaveTextContent("Nalagam");
  await act(async () => resolve(new Response(JSON.stringify(operator))));
  expect(await screen.findByText(operator.email)).toBeVisible();
});
it.each(["TOKEN_EXPIRED", "TOKEN_INVALID"])(
  "handles %s without reloading and deduplicates concurrent failures",
  async (code) => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(operator)))
      .mockImplementation(() =>
        Promise.resolve(
          new Response(JSON.stringify({ code, message: "unauthorized", traceId: "trace" }), {
            status: 401,
          }),
        ),
      );
    vi.stubGlobal("fetch", fetch);
    mount();
    await screen.findByText(operator.email);
    fireEvent.click(screen.getByText("Refresh"));
    await screen.findByText("Login");
    const text =
      code === "TOKEN_EXPIRED"
        ? "Seja je potekla. Prijavite se znova."
        : "Prijava ni več veljavna. Prijavite se znova.";
    expect(screen.getAllByText(text)).toHaveLength(1);
    expect(sessionStorage.getItem("accessToken")).toBeNull();
  },
);
it("expires on bootstrap without fetching", async () => {
  sessionStorage.setItem("expiresAt", "2000-01-01");
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  mount();
  await screen.findByText("Login");
  expect(fetch).not.toHaveBeenCalled();
  expect(await screen.findByText("Seja je potekla. Prijavite se znova.")).toBeVisible();
});
it("never restores an operator from an old bootstrap after logout", async () => {
  let resolve!: (response: Response) => void;
  const fetch = vi.fn().mockImplementationOnce(
    () =>
      new Promise<Response>((r) => {
        resolve = r;
      }),
  );
  vi.stubGlobal("fetch", fetch);
  function Stop() {
    const { logout } = useAuth();
    return <button onClick={() => logout().catch(() => {})}>Stop</button>;
  }
  render(
    <MemoryRouter>
      <AuthProvider>
        <Stop />
        <ProtectedRoute>
          <Identity />
        </ProtectedRoute>
      </AuthProvider>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByText("Stop"));
  await act(async () => resolve(new Response(JSON.stringify(operator))));
  await waitFor(() => expect(screen.queryByText(operator.email)).not.toBeInTheDocument());
});
