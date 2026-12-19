import { LatestRow, selectLatestPerService, selectLatestForService } from "./repository";

export interface StatusEntry {
  imeStoritve: string;
  status: "UP" | "DOWN";
  zadnjiHeartbeat: string | null;
  odzivniCasMs: number | null;
}

export interface StatusDetail extends StatusEntry {
  zadnjiJavljeniStatus: "UP" | "DOWN" | null;
  starostSekund: number | null;
  pragSekund: number;
}

/**
 * Pravilo stanja (docs/03 §13.3): storitev je DOWN, ce
 * - heartbeata se ni bilo, ali
 * - zadnji heartbeat je starejsi od pragSekund (strogo), ali
 * - zadnji javljeni status je DOWN.
 * Sicer je UP.
 */
export const computeState = (
  latest: LatestRow | null,
  now: Date,
  pragSekund: number,
): { status: "UP" | "DOWN"; starostSekund: number | null } => {
  if (!latest) return { status: "DOWN", starostSekund: null };
  const starost = Math.floor((now.getTime() - latest.prejet_ob.getTime()) / 1000);
  if (latest.status === "DOWN") return { status: "DOWN", starostSekund: starost };
  if (starost > pragSekund) return { status: "DOWN", starostSekund: starost };
  return { status: "UP", starostSekund: starost };
};

export const buildStatusList = async (
  latest: LatestRow[],
  expected: string[],
  now: Date,
  pragSekund: number,
): Promise<{ cas: string; pragSekund: number; storitve: StatusEntry[] }> => {
  const byName = new Map<string, LatestRow>();
  for (const r of latest) byName.set(r.ime_storitve, r);

  const names = new Set<string>(expected);
  for (const n of byName.keys()) names.add(n);

  const storitve: StatusEntry[] = [...names].sort().map((name) => {
    const row = byName.get(name) ?? null;
    const { status } = computeState(row, now, pragSekund);
    return {
      imeStoritve: name,
      status,
      zadnjiHeartbeat: row ? row.prejet_ob.toISOString() : null,
      odzivniCasMs: row ? row.odzivni_cas_ms : null,
    };
  });

  return { cas: now.toISOString(), pragSekund, storitve };
};

export const buildStatusDetail = (
  name: string,
  latest: LatestRow | null,
  now: Date,
  pragSekund: number,
): StatusDetail => {
  const { status, starostSekund } = computeState(latest, now, pragSekund);
  return {
    imeStoritve: name,
    status,
    zadnjiHeartbeat: latest ? latest.prejet_ob.toISOString() : null,
    odzivniCasMs: latest ? latest.odzivni_cas_ms : null,
    zadnjiJavljeniStatus: latest ? latest.status : null,
    starostSekund,
    pragSekund,
  };
};

export { selectLatestPerService, selectLatestForService };
