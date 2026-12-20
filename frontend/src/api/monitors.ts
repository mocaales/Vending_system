/**
 * Monitorji so zunanji ponudniki, zato NE uporabljamo skupnega `api/client.ts`:
 * - skupni klient doda `Authorization: Bearer <JWT>` operaterja — JWT ne sme čez
 *   mejo naše aplikacije k tretji osebi,
 * - ob 401 skupni klient operaterja odjavi; napake javnega monitorja ne smejo
 *   odjaviti prijavljenega operaterja.
 *
 * Ta klient uporablja navaden `fetch` brez dodatnih glav, da brskalnik za `GET`
 * ne potrebuje predhodne CORS preflight zahteve.
 */

export type ServiceState = "UP" | "DOWN";

export interface StatusEntry {
  imeStoritve: string;
  status: ServiceState;
  zadnjiHeartbeat: string | null;
  odzivniCasMs: number | null;
}

export interface StatusList {
  cas: string;
  pragSekund: number;
  storitve: StatusEntry[];
}

export interface MonitorError extends Error {
  readonly kind: "timeout" | "network" | "http";
  readonly status?: number;
}

const makeError = (kind: MonitorError["kind"], message: string, status?: number): MonitorError => {
  const err = new Error(message) as MonitorError & { kind: MonitorError["kind"]; status?: number };
  (err as { kind: MonitorError["kind"] }).kind = kind;
  if (status !== undefined) (err as { status?: number }).status = status;
  return err;
};

/**
 * Dobi trenutno stanje vseh storitev iz enega monitorja.
 * @param base osnovni naslov monitorja (brez poti). Prazen niz -> nedefinirano stanje v klicatelju.
 * @param signal za preklic (časovna omejitev ali odhod iz zavihka).
 */
export const fetchStatus = async (base: string, signal: AbortSignal): Promise<StatusList> => {
  const url = base.replace(/\/+$/, "") + "/status";
  let res: Response;
  try {
    res = await fetch(url, { method: "GET", signal, credentials: "omit" });
  } catch (err) {
    const name = (err as Error).name;
    if (name === "AbortError" || name === "TimeoutError") {
      throw makeError("timeout", "Monitor ni odgovoril v časovni omejitvi");
    }
    throw makeError("network", (err as Error).message || "Napaka omrežja");
  }
  if (!res.ok) {
    throw makeError("http", `HTTP ${res.status}`, res.status);
  }
  return (await res.json()) as StatusList;
};
