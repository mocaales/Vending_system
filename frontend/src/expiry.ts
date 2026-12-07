// Oznaka roka uporabe predala po pravilu B4: šteje lokalni datum v Ljubljani, izdelek velja do
// konca dneva poteka. Kritični so predali, ki potečejo v EXPIRY_WARNING_DAYS dneh, in potekli.
export const EXPIRY_WARNING_DAYS = 2; // enako kot privzeti EXPIRY_WARNING_DAYS v Inventory
const DAY_MS = 24 * 60 * 60 * 1000;

export interface ExpiryLabel {
  expired: boolean;
  text: string;
}

/** Današnji datum v Ljubljani kot "YYYY-MM-DD" (en-CA ima to obliko). */
const localToday = (now: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Ljubljana" }).format(now);

export function expiryLabel(expiryDate: string | null, now = new Date()): ExpiryLabel | null {
  if (!expiryDate) return null;
  // oba datuma kot polnoč UTC, zato premik ure (poletni čas) ne vpliva na število dni
  const days = Math.round((Date.parse(expiryDate) - Date.parse(localToday(now))) / DAY_MS);
  if (days < 0) return { expired: true, text: "poteklo" };
  if (days > EXPIRY_WARNING_DAYS) return null;
  const text = days === 0 ? "poteče danes" : days === 1 ? "poteče jutri" : `poteče čez ${days} dni`;
  return { expired: false, text };
}
