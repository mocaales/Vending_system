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
