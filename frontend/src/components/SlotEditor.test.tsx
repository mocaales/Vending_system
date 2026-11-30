import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import SlotEditor, { SlotRow, validateSlots } from "./SlotEditor";

function Harness({ initial = [{ slotCode: "A1", label: "" }] }: { initial?: SlotRow[] }) {
  const [rows, setRows] = useState<SlotRow[]>(initial);
  return (
    <>
      <SlotEditor value={rows} onChange={setRows} />
      <output data-testid="codes">{rows.map((r) => r.slotCode).join(",")}</output>
    </>
  );
}

it("creates a rows x columns grid A1..B3", () => {
  render(<Harness />);
  fireEvent.change(screen.getByLabelText("Vrst"), { target: { value: "2" } });
  fireEvent.change(screen.getByLabelText("Stolpcev"), { target: { value: "3" } });
  fireEvent.click(screen.getByRole("button", { name: "Ustvari mrežo" }));
  expect(screen.getByTestId("codes")).toHaveTextContent("A1,A2,A3,B1,B2,B3");
});

it("adds and removes rows", () => {
  render(<Harness />);
  fireEvent.click(screen.getByRole("button", { name: "+ Predal" }));
  expect(screen.getAllByLabelText("Oznaka predala")).toHaveLength(2);
  fireEvent.click(screen.getAllByRole("button", { name: "Odstrani" })[0]);
  expect(screen.getAllByLabelText("Oznaka predala")).toHaveLength(1);
});

describe("validateSlots", () => {
  const row = (slotCode: string, label = "") => ({ slotCode, label });
  it("rejects duplicates ignoring case", () => {
    expect(validateSlots([row("a1"), row("A1")])).toBe("Oznaka predala A1 se ponovi.");
  });
  it("rejects bad format", () => {
    const msg = "Oznaka predala ima 1–8 znakov: črke, številke, - ali _.";
    expect(validateSlots([row("A 1")])).toBe(msg);
    expect(validateSlots([row("A12345678")])).toBe(msg);
  });
  it("rejects empty list and accepts valid one", () => {
    expect(validateSlots([])).toBe("Avtomat mora imeti od 1 do 100 predalov.");
    expect(validateSlots([row("A1"), row("B-2", "Mleko")])).toBeNull();
  });
});
