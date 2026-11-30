import { fireEvent, render, screen } from "@testing-library/react";
import PublicMachineList from "./PublicMachineList";

const m = (id: string, name: string, available: boolean) => ({
  id,
  name,
  address: "Naslov " + name,
  latitude: 46,
  longitude: 15,
  available,
});

it("renders every machine as a named button and reports the selection", () => {
  const onSelect = vi.fn();
  render(
    <PublicMachineList
      machines={[m("1", "Avtomat A", true), m("2", "Avtomat B", false)]}
      selectedId="1"
      onSelect={onSelect}
    />,
  );
  const a = screen.getByRole("button", { name: /Avtomat A/ });
  expect(a).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(screen.getByRole("button", { name: /Avtomat B/ }));
  expect(onSelect).toHaveBeenCalledWith("2");
  expect(screen.getByRole("button", { name: /Avtomat B/ })).toHaveTextContent("V servisu");
  expect(a).toHaveTextContent("Razpoložljiv");
});

it("marks the selected item with aria-current", () => {
  render(
    <PublicMachineList
      machines={[m("1", "Smoke", true), m("2", "Avtomat B", true)]}
      selectedId="1"
      onSelect={vi.fn()}
    />,
  );
  expect(screen.getByRole("button", { name: /Smoke/ })).toHaveAttribute("aria-current", "true");
  expect(screen.getByRole("button", { name: /Avtomat B/ })).not.toHaveAttribute("aria-current");
});

it("renders the detail directly after the selected item", () => {
  render(
    <PublicMachineList
      machines={[m("1", "Avtomat A", true), m("2", "Avtomat B", true)]}
      selectedId="2"
      onSelect={vi.fn()}
      renderDetail={(x) => <p>Podrobnosti {x.name}</p>}
    />,
  );
  expect(screen.getByText("Podrobnosti Avtomat B")).toBeInTheDocument();
  expect(screen.queryByText("Podrobnosti Avtomat A")).toBeNull();
});
