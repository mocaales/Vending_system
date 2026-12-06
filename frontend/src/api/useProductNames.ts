import { useEffect, useState } from "react";
import { productsApi } from "./client";
import { shortId } from "../format";

// Product names resolved once per id and kept for the whole session.
const known = new Map<string, string>();
const pending = new Map<string, Promise<void>>();

const load = (id: string) => {
  let p = pending.get(id);
  if (!p) {
    p = productsApi
      .get(id)
      .then((product) => void known.set(id, product.name))
      // Napake ne shranimo: naslednji prikaz poskusi znova, do takrat se kaže kratek id.
      .catch(() => undefined)
      .finally(() => pending.delete(id));
    pending.set(id, p);
  }
  return p;
};

export const useProductNames = (ids: string[]): Record<string, string> => {
  const [, bump] = useState(0);
  const key = [...new Set(ids)].sort().join(",");
  useEffect(() => {
    let live = true;
    const missing = key ? key.split(",").filter((id) => !known.has(id)) : [];
    if (missing.length > 0) {
      void Promise.all(missing.map(load)).then(() => live && bump((n) => n + 1));
    }
    return () => {
      live = false;
    };
  }, [key]);
  const names: Record<string, string> = {};
  for (const id of key ? key.split(",") : []) names[id] = known.get(id) ?? shortId(id);
  return names;
};

export const resetProductNames = () => {
  known.clear();
  pending.clear();
};
