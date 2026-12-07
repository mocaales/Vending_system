import { expiryLabel } from "./expiry";

// 8. 12. 2026 ob 11:00 v Ljubljani (pozimi UTC+1)
const NOW = new Date("2026-12-08T10:00:00Z");

describe("expiryLabel (pravilo B4, lokalni datum v Ljubljani)", () => {
  it.each([
    ["2026-12-07", { expired: true, text: "poteklo" }], // včeraj
    ["2026-12-08", { expired: false, text: "poteče danes" }],
    ["2026-12-09", { expired: false, text: "poteče jutri" }],
    ["2026-12-10", { expired: false, text: "poteče čez 2 dni" }],
    ["2026-12-11", null], // čez 3 dni: še ni kritično
  ])("rok %s", (expiryDate, label) => {
    expect(expiryLabel(expiryDate, NOW)).toEqual(label);
  });

  it("has no label without a batch", () => {
    expect(expiryLabel(null, NOW)).toBeNull();
  });

  it("uses the local day, not the UTC day", () => {
    // 22:59 UTC je še 23:59 na dan poteka, 23:00 UTC je že naslednji dan v Ljubljani.
    expect(expiryLabel("2026-12-08", new Date("2026-12-08T22:59:00Z"))?.text).toBe("poteče danes");
    expect(expiryLabel("2026-12-08", new Date("2026-12-08T23:00:00Z"))?.text).toBe("poteklo");
  });

  it("counts whole days across the summer time change", () => {
    // 28. 3. 2027 ob 00:30 v Ljubljani (še UTC+1); ura se premakne isto noč ob 2:00.
    const night = new Date("2027-03-27T23:30:00Z");
    expect(expiryLabel("2027-03-30", night)?.text).toBe("poteče čez 2 dni");
    // poleti (UTC+2) je 22:00 UTC že polnoč naslednjega dne
    expect(expiryLabel("2027-07-14", new Date("2027-07-14T22:00:00Z"))?.text).toBe("poteklo");
  });
});
