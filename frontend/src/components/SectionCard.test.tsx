import { render, screen } from "@testing-library/react";
import SectionCard from "./SectionCard";
import { Section } from "../api/client";
import { formatDateTime } from "../format";

const section = (status: Section<string>["status"], data: string | null): Section<string> => ({
  status,
  asOf: "2026-11-30T10:15:00Z",
  data,
});
const show = (s: Section<string>) =>
  render(
    <SectionCard title="Stanje" section={s}>
      {(d) => <p>vsebina {d}</p>}
    </SectionCard>,
  );

describe("SectionCard", () => {
  it("OK shows the label and the children", () => {
    show(section("OK", "x"));
    expect(screen.getByText("Ažurno")).toBeVisible();
    expect(screen.getByText("vsebina x")).toBeVisible();
  });
  it("STALE shows the banner with the date and the children", () => {
    show(section("STALE", "x"));
    expect(screen.getByText("Zastarelo")).toBeVisible();
    expect(
      screen.getByText(
        `Prikazani so zadnji znani podatki z ${formatDateTime("2026-11-30T10:15:00Z")}.`,
      ),
    ).toBeVisible();
  });
  it("UNAVAILABLE shows the notice and no children", () => {
    show(section("UNAVAILABLE", null));
    expect(screen.getByText("Ni na voljo")).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent("Podatki trenutno niso na voljo.");
    expect(screen.queryByText(/vsebina/)).toBeNull();
  });
});
