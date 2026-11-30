import { fireEvent, render, screen } from "@testing-library/react";
import KeyRevealDialog from "./KeyRevealDialog";

it("is an accessible modal with focus, copy and Esc", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.assign(navigator, { clipboard: { writeText } });
  const onClose = vi.fn();
  render(<KeyRevealDialog machineKey="abc-123" onClose={onClose} />);
  const dialog = screen.getByRole("dialog", { name: "Ključ avtomata" });
  expect(dialog).toHaveAttribute("aria-modal", "true");
  expect(dialog).toContainElement(document.activeElement as HTMLElement);
  fireEvent.click(screen.getByRole("button", { name: "Kopiraj" }));
  expect(writeText).toHaveBeenCalledWith("abc-123");
  expect(await screen.findByText("Kopirano.")).toBeVisible();
  fireEvent.keyDown(dialog, { key: "Escape" });
  expect(onClose).toHaveBeenCalled();
});
