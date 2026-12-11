import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AlertTable from "./AlertTable";
import { AlertOut } from "../api/client";
import { fakeGateway, gatewayError } from "../test/fakeGateway";
import { toast } from "sonner";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const alert = (over: Partial<AlertOut> = {}): AlertOut => ({
  id: "a1",
  machineId: "m1",
  type: "DOOR_OPEN",
  status: "ACTIVE",
  openedAt: "2026-11-30T10:00:00Z",
  acknowledgedAt: null,
  acknowledgedBy: null,
  resolvedAt: null,
  resolvedBy: null,
  resolution: null,
  resolutionNote: null,
  escalatedAt: null,
  notification: { status: "SENT", attempts: 1 },
  ...over,
});
const show = (alerts: AlertOut[], onChanged = vi.fn()) => {
  render(
    <MemoryRouter>
      <AlertTable alerts={alerts} machineNames={{ m1: "MB FERI" }} onChanged={onChanged} />
    </MemoryRouter>,
  );
  return onChanged;
};
afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(toast.success).mockClear();
});

describe("AlertTable", () => {
  it("LOW_STOCK has no Razreši button, only the automatic note and slot detail", () => {
    show([
      alert({
        type: "LOW_STOCK",
        slots: [{ slotCode: "A1", productId: "p", quantity: 2, lowStockThreshold: 3 }],
      }),
    ]);
    expect(screen.queryByRole("button", { name: "Razreši" })).toBeNull();
    expect(screen.getByText("Razreši se samodejno ob polnitvi.")).toBeVisible();
    expect(screen.getByText("A1 (2/3)")).toBeVisible();
  });
  it("EXPIRING_SOON has its label, no Razreši button and batch/expiry detail", () => {
    show([
      alert({
        type: "EXPIRING_SOON",
        slots: [
          {
            slotCode: "B2",
            productId: "p",
            batchCode: "L-7",
            expiryDate: "2026-12-08",
            quantity: 4,
          },
        ],
      }),
    ]);
    expect(screen.getByText("Rok uporabe se izteka")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Razreši" })).toBeNull();
    expect(screen.getByText("Razreši se samodejno ob praznjenju ali polnitvi.")).toBeVisible();
    expect(screen.getByText("B2 (serija L-7, rok 2026-12-08)")).toBeVisible();
  });
  it("an active unacknowledged DOOR_OPEN has Potrdi and Razreši", () => {
    show([alert()]);
    expect(screen.getByRole("button", { name: "Potrdi" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Razreši" })).toBeVisible();
    expect(screen.getByText("Predolgo odprta vrata")).toBeVisible();
  });
  it("shows 'eskalirano' badge when escalatedAt is set", () => {
    show([alert({ escalatedAt: "2026-11-30T11:00:00Z" })]);
    expect(screen.getByText("eskalirano")).toBeVisible();
  });
  it("omits the eskalirano badge when escalatedAt is null", () => {
    show([alert()]);
    expect(screen.queryByText("eskalirano")).toBeNull();
  });
  it("Potrdi sends PUT acknowledgement without a body and reloads", async () => {
    const sent = fakeGateway({ "PUT /api/v1/alerts/a1/acknowledgement": [200, alert()] });
    const onChanged = show([alert()]);
    fireEvent.click(screen.getByRole("button", { name: "Potrdi" }));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(sent).toEqual([
      { method: "PUT", path: "/api/v1/alerts/a1/acknowledgement", body: undefined },
    ]);
  });
  it("an acknowledged active alert has no Potrdi, has Razreši and stays Aktiven", () => {
    show([alert({ acknowledgedAt: "2026-11-30T10:05:00Z", acknowledgedBy: "o1" })]);
    expect(screen.queryByRole("button", { name: "Potrdi" })).toBeNull();
    expect(screen.getByRole("button", { name: "Razreši" })).toBeVisible();
    expect(screen.getByText("Aktiven")).toBeVisible();
  });
  it("resolution sends the trimmed note, or an empty object without one", async () => {
    const sent = fakeGateway({ "PUT /api/v1/alerts/a1/resolution": [200, alert()] });
    show([alert()]);
    fireEvent.click(screen.getByRole("button", { name: "Razreši" }));
    fireEvent.change(screen.getByLabelText("Opomba (neobvezno)"), {
      target: { value: "  Vrata zaprta " },
    });
    expect(screen.getByLabelText("Opomba (neobvezno)")).toHaveAttribute("maxlength", "500");
    fireEvent.click(screen.getByRole("button", { name: "Potrdi razrešitev" }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].body).toEqual({ note: "Vrata zaprta" });

    fireEvent.click(screen.getByRole("button", { name: "Razreši" }));
    fireEvent.click(screen.getByRole("button", { name: "Potrdi razrešitev" }));
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1].body).toEqual({});
  });
  it("409 ALERT_TYPE_NOT_RESOLVABLE shows the Slovenian message", async () => {
    fakeGateway({
      "PUT /api/v1/alerts/a1/resolution": [409, gatewayError("ALERT_TYPE_NOT_RESOLVABLE")],
    });
    show([alert()]);
    fireEvent.click(screen.getByRole("button", { name: "Razreši" }));
    fireEvent.click(screen.getByRole("button", { name: "Potrdi razrešitev" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Alarma nizke zaloge ni mogoče razrešiti ročno.",
    );
  });
  it("FAILED notification shows the attempts", () => {
    show([alert({ notification: { status: "FAILED", attempts: 3 } })]);
    expect(screen.getByText("Ni uspelo (poskusov: 3)")).toBeVisible();
  });
  it("resolved alerts are hidden until the toggle is on", () => {
    show([
      alert({
        id: "a2",
        status: "RESOLVED",
        resolution: "AUTO",
        resolvedAt: "2026-11-30T11:00:00Z",
      }),
    ]);
    expect(screen.queryByText("Razrešen (samodejno)")).toBeNull();
    fireEvent.click(screen.getByLabelText("Pokaži razrešene"));
    expect(screen.getByText("Razrešen (samodejno)")).toBeVisible();
  });
  it("acknowledging shows a success toast", async () => {
    fakeGateway({ "PUT /api/v1/alerts/a1/acknowledgement": [200, alert()] });
    show([alert()]);
    fireEvent.click(screen.getByRole("button", { name: "Potrdi" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Alarm je potrjen."));
  });
  it("resolving shows a success toast", async () => {
    fakeGateway({ "PUT /api/v1/alerts/a1/resolution": [200, alert()] });
    show([alert()]);
    fireEvent.click(screen.getByRole("button", { name: "Razreši" }));
    fireEvent.click(screen.getByRole("button", { name: "Potrdi razrešitev" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Alarm je razrešen."));
  });
  it("opening the resolve form moves focus to the note field", () => {
    show([alert()]);
    fireEvent.click(screen.getByRole("button", { name: "Razreši" }));
    expect(screen.getByLabelText("Opomba (neobvezno)")).toHaveFocus();
  });
});
