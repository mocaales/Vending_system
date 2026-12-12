import { AsyncLocalStorage } from "node:async_hooks";
import { Request, Response, NextFunction } from "express";

interface TraceStore {
  traceId: string;
  // url originalne zahteve za log vrstico ("manjkajoče = -")
  method?: string;
  url?: string;
}

// AsyncLocalStorage shrani kontekst zahteve, dokler teče; vsak log zapis v njem
// lahko dobi correlation id, čeprav je pot zapisa posredna (npr. znotraj proxy klica).
export const traceStore = new AsyncLocalStorage<TraceStore>();

export const getTraceId = (): string | null => traceStore.getStore()?.traceId ?? null;

export const runInTrace = <T>(store: TraceStore, fn: () => T): T => traceStore.run(store, fn);

/** Express middleware, ki nastavi store za preostanek obdelave zahteve. */
export const traceStoreMiddleware = (req: Request, res: Response, next: NextFunction): void => {
  const traceId = res.getHeader("X-Trace-Id") as string;
  traceStore.run({ traceId, method: req.method, url: req.originalUrl }, next);
};
