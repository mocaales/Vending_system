const TTL_MS = 5 * 60 * 1000;
const MAX_ENTRIES = 1000;
const store = new Map<string, { name: string; storedAt: number }>();

export const recallName = (productId: string): string | null => {
  const entry = store.get(productId);
  if (!entry || Date.now() - entry.storedAt >= TTL_MS) {
    store.delete(productId);
    return null;
  }
  return entry.name;
};

export const rememberName = (productId: string, name: string): void => {
  store.delete(productId);
  if (store.size >= MAX_ENTRIES) store.delete(store.keys().next().value as string);
  store.set(productId, { name, storedAt: Date.now() });
};

export const _clear = (): void => store.clear();
