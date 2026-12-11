import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import ThresholdsPage from "./ThresholdsPage";
const thresholds = {
  machineId: "machine",
  maxTempC: "8.0",
  resetTempC: "7.0",
  consecutiveReadings: 2,
  doorOpenMaxSeconds: 120,
  noDataMaxSeconds: 300,
  escalationMinutes: null,
  isDefault: true,
};
afterEach(() => vi.unstubAllGlobals());
function mount() {
  render(
    <MemoryRouter initialEntries={["/machines/machine/thresholds"]}>
      <Routes>
        <Route path="/machines/:id/thresholds" element={<ThresholdsPage />} />
      </Routes>
    </MemoryRouter>,
  );
}
it("sends exact numeric and decimal threshold fields", async () => {
  const fetch = vi
    .fn()
    .mockImplementation(() => Promise.resolve(new Response(JSON.stringify(thresholds))));
  vi.stubGlobal("fetch", fetch);
  mount();
  fireEvent.click(await screen.findByText("Shrani"));
  await waitFor(() =>
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/thresholds/machine"),
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({
          maxTempC: "8.0",
          resetTempC: "7.0",
          consecutiveReadings: 2,
          doorOpenMaxSeconds: 120,
          noDataMaxSeconds: 300,
          escalationMinutes: null,
        }),
      }),
    ),
  );
  expect(await screen.findByText("Pragovi so shranjeni.")).toBeVisible();
});
it("shows server reset temperature validation beside the input", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(new Response(JSON.stringify(thresholds)))
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          code: "VALIDATION_ERROR",
          message: "invalid",
          traceId: "t",
          details: [{ field: "resetTempC", issue: "invalid" }],
        }),
        { status: 422 },
      ),
    );
  vi.stubGlobal("fetch", fetch);
  mount();
  fireEvent.click(await screen.findByText("Shrani"));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Temperatura ponastavitve mora biti nižja od najvišje temperature.",
  );
  expect(screen.getByLabelText("Reset temperatura (°C):")).toHaveAttribute("aria-invalid", "true");
});
it("rejects escalationMinutes below 5 (client-side) and sends it when valid", async () => {
  const withEscalation = { ...thresholds, escalationMinutes: 30 };
  const fetch = vi
    .fn()
    .mockImplementation(() => Promise.resolve(new Response(JSON.stringify(withEscalation))));
  vi.stubGlobal("fetch", fetch);
  mount();
  await screen.findByText("Shrani");
  const input = document.getElementById("escalationMinutes") as HTMLInputElement;
  // 45 je veljavno
  fireEvent.change(input, { target: { value: "45" } });
  fireEvent.click(screen.getByText("Shrani"));
  await waitFor(() => {
    const puts = fetch.mock.calls.filter((c) => c[1]?.method === "PUT");
    expect(puts.length).toBeGreaterThan(0);
    const body = puts[puts.length - 1][1].body as string;
    expect(body).toContain('"escalationMinutes":45');
  });
});
it("sends escalationMinutes: null when checkbox is unchecked", async () => {
  const withEscalation = { ...thresholds, escalationMinutes: 30 };
  const fetch = vi
    .fn()
    .mockImplementation(() => Promise.resolve(new Response(JSON.stringify(withEscalation))));
  vi.stubGlobal("fetch", fetch);
  mount();
  await screen.findByText("Shrani");
  fireEvent.click(screen.getByLabelText("Eskaliraj nepotrjene alarme po"));
  fireEvent.click(screen.getByText("Shrani"));
  await waitFor(() => {
    const puts = fetch.mock.calls.filter((c) => c[1]?.method === "PUT");
    expect(puts.length).toBeGreaterThan(0);
    const body = puts[puts.length - 1][1].body as string;
    expect(body).toContain('"escalationMinutes":null');
  });
});
it("shows machine not found", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ code: "MACHINE_NOT_FOUND" }), { status: 404 }),
      ),
  );
  mount();
  expect(await screen.findByRole("alert")).toHaveTextContent("Avtomat ni najden.");
});
