export const formatMoney = (v: string, currency: string) =>
  new Intl.NumberFormat("sl-SI", { style: "currency", currency }).format(Number(v));
export const formatDateTime = (iso: string) =>
  new Intl.DateTimeFormat("sl-SI", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Europe/Ljubljana",
  }).format(new Date(iso));
export const shortId = (id: string) => id.slice(0, 8);

export const machineStatusLabel = (status: string) =>
  status === "ACTIVE" ? "Aktiven" : status === "SERVICE" ? "Servis" : "Umaknjen";
