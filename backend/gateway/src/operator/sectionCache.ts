interface Entry {
  data: unknown;
  asOf: string;
  storedAt: number;
}
const MAX_ENTRIES = 500;
const store = new Map<string, Entry>();
const staleMaxMs = (): number => {
  const seconds = Number(process.env.VIEW_STALE_MAX_SECONDS ?? "300");
  return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : 300_000;
};

// Include identity, upstream origin, path and semantic query parameters. Only the
// moving measurement window is omitted; sales dates must remain distinct.
export const cacheKey = (operatorId: string, value: string): string => {
  const url = new URL(value);
  if (/^\/v1\/measurements\/[^/]+$/.test(url.pathname)) {
    url.searchParams.delete("from");
    url.searchParams.delete("to");
  }
  url.searchParams.sort();
  return JSON.stringify([operatorId, url.toString()]);
};
export const remember = (key: string, data: unknown, asOf: string): void => {
  store.delete(key);
  if (store.size >= MAX_ENTRIES) store.delete(store.keys().next().value as string);
  store.set(key, { data, asOf, storedAt: Date.now() });
};
export const recall = (key: string): Entry | null => {
  const entry = store.get(key);
  if (!entry || Date.now() - entry.storedAt >= staleMaxMs()) {
    store.delete(key);
    return null;
  }
  return entry;
};
export const _clear = (): void => store.clear();
