import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import express from "express";
import { AddressInfo } from "net";
import { Server } from "http";
import { Pool } from "pg";
import { PostgreSqlContainer, StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { isLocalHost, resolveTargets, startHeartbeat } from "../src/core/heartbeat";

describe("isLocalHost", () => {
  it("prepozna lokalne gostitelje", () => {
    for (const h of [
      "localhost",
      "127.0.0.1",
      "127.0.0.42",
      "::1",
      "host.docker.internal",
      "gateway",
      "monitor-darko",
    ]) {
      expect(isLocalHost(h)).toBe(true);
    }
  });

  it("javne gostitelje zavrne", () => {
    for (const h of ["monitor-darko.onrender.com", "example.com", "1.2.3.4", "api.vend.si"]) {
      expect(isLocalHost(h)).toBe(false);
    }
  });
});

describe("resolveTargets", () => {
  const silent = { info: () => undefined, warn: () => undefined };
  const warns: string[] = [];
  const spy = {
    info: () => undefined,
    warn: (_name: string, msg: string) => warns.push(msg),
  };

  beforeEach(() => {
    warns.length = 0;
  });

  it("prazni naslovi dajo prazen seznam (sender je izklopljen)", () => {
    expect(resolveTargets("key", { ales: "", nejc: "", darko: "" }, silent)).toEqual([]);
  });

  it("brez kljuca pri nastavljenem naslovu vrne [] in enkrat opozori", () => {
    const t = resolveTargets("", { ales: "https://ales.onrender.com" }, spy);
    expect(t).toEqual([]);
    expect(warns.some((m) => /HEARTBEAT_API_KEY/.test(m))).toBe(true);
  });

  it("javni http preskoci z opozorilom, https ostane", () => {
    const t = resolveTargets(
      "k",
      {
        darko: "http://monitor-darko.onrender.com",
        ales: "https://ales.onrender.com",
      },
      spy,
    );
    expect(t.map((x) => x.name)).toEqual(["ales"]);
    expect(t[0].endpoint).toBe("https://ales.onrender.com/heartbeats");
    expect(warns.some((m) => /https/.test(m))).toBe(true);
  });

  it("lokalni http je dovoljen", () => {
    const t = resolveTargets(
      "k",
      {
        ales: "http://localhost:9001",
        nejc: "http://127.0.0.1:9002",
        darko: "http://monitor-darko:9003",
      },
      silent,
    );
    expect(t).toHaveLength(3);
  });

  it("neveljaven URL preskoci z opozorilom", () => {
    const t = resolveTargets("k", { ales: "not a url" }, spy);
    expect(t).toEqual([]);
    expect(warns.some((m) => /invalid/.test(m))).toBe(true);
  });

  it("odreze zakljucne posevnice iz naslova", () => {
    const t = resolveTargets("k", { ales: "http://localhost:9001///" }, silent);
    expect(t[0].endpoint).toBe("http://localhost:9001/heartbeats");
  });
});

interface Call {
  path: string;
  headers: Record<string, string>;
  body: string;
}

const makeMock = (handler: (call: Call) => { status: number; body?: string; delay?: number }) => {
  const calls: Call[] = [];
  const app = express();
  app.use(express.text({ type: () => true }));
  app.post("/heartbeats", (req, res) => {
    const call: Call = {
      path: req.path,
      headers: req.headers as Record<string, string>,
      body: typeof req.body === "string" ? req.body : JSON.stringify(req.body),
    };
    calls.push(call);
    const { status, body, delay } = handler(call);
    const finish = () => res.status(status).json(body ? JSON.parse(body) : {});
    if (delay) setTimeout(finish, delay);
    else finish();
  });
  return { app, calls };
};

const startServer = (app: express.Express): Promise<{ server: Server; url: string }> =>
  new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address() as AddressInfo;
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });

const closeServer = (s: Server) => new Promise<void>((resolve) => s.close(() => resolve()));

describe("startHeartbeat cycle", () => {
  let container: StartedPostgreSqlContainer;
  let db: Pool;
  const silent = { info: () => undefined, warn: () => undefined };

  beforeAll(async () => {
    container = await new PostgreSqlContainer("postgres:17-alpine").start();
    db = new Pool({ connectionString: container.getConnectionUri() });
  });

  afterAll(async () => {
    await db.end();
    await container.stop();
  });

  it("vsak nastavljen naslov dobi POST /heartbeats s pravim telesom in glavo; prazen preskoci", async () => {
    const mockA = makeMock(() => ({ status: 201, body: '{"ok":true}' }));
    const mockB = makeMock(() => ({ status: 201, body: '{"ok":true}' }));
    const [sa, sb] = await Promise.all([startServer(mockA.app), startServer(mockB.app)]);

    const hb = startHeartbeat(
      db,
      {
        serviceName: "gateway",
        apiKey: "test-key-123",
        intervalSeconds: 3600,
        urls: { ales: sa.url, nejc: "", darko: sb.url },
      },
      silent,
    );
    expect(hb.targets).toHaveLength(2);
    await hb.runCycle();
    hb.stop();

    for (const calls of [mockA.calls, mockB.calls]) {
      expect(calls).toHaveLength(1);
      expect(calls[0].headers["x-heartbeat-key"]).toBe("test-key-123");
      const body = JSON.parse(calls[0].body) as {
        imeStoritve: string;
        status: string;
        odzivniCasMs: number;
      };
      expect(body.imeStoritve).toBe("gateway");
      expect(body.status).toBe("UP");
      expect(typeof body.odzivniCasMs).toBe("number");
      expect(body.odzivniCasMs).toBeGreaterThanOrEqual(0);
    }

    await Promise.all([closeServer(sa.server), closeServer(sb.server)]);
  });

  it("en cilj vrne 500, drugi dva vseeno dobita heartbeat v istem ciklu", async () => {
    const good1 = makeMock(() => ({ status: 201 }));
    const bad = makeMock(() => ({ status: 500 }));
    const good2 = makeMock(() => ({ status: 201 }));
    const [sa, sb, sc] = await Promise.all([
      startServer(good1.app),
      startServer(bad.app),
      startServer(good2.app),
    ]);

    const hb = startHeartbeat(
      db,
      {
        serviceName: "gateway",
        apiKey: "k",
        intervalSeconds: 3600,
        urls: { ales: sa.url, nejc: sb.url, darko: sc.url },
      },
      silent,
    );
    await hb.runCycle();
    hb.stop();

    expect(good1.calls).toHaveLength(1);
    expect(bad.calls).toHaveLength(1);
    expect(good2.calls).toHaveLength(1);

    await Promise.all([closeServer(sa.server), closeServer(sb.server), closeServer(sc.server)]);
  });

  it("ob nedosegljivi lastni bazi se pošlje DOWN", async () => {
    const mock = makeMock(() => ({ status: 201 }));
    const s = await startServer(mock.app);

    // Pool, ki se ne more povezati.
    const deadDb = new Pool({
      connectionString: "postgresql://nobody:nobody@127.0.0.1:1/none",
      connectionTimeoutMillis: 300,
    });
    deadDb.on("error", () => undefined);

    const hb = startHeartbeat(
      deadDb,
      {
        serviceName: "gateway",
        apiKey: "k",
        intervalSeconds: 3600,
        urls: { ales: s.url },
      },
      silent,
    );
    await hb.runCycle();
    hb.stop();
    await deadDb.end().catch(() => undefined);

    expect(mock.calls).toHaveLength(1);
    const body = JSON.parse(mock.calls[0].body) as { status: string };
    expect(body.status).toBe("DOWN");

    await closeServer(s.server);
  });

  it("ponavljajoči neuspeh zapiše eno opozorilo, obnova en INFO; ključa ni v dnevniku", async () => {
    const warns: string[] = [];
    const infos: string[] = [];
    const log = {
      info: (_n: string, m: string) => infos.push(m),
      warn: (_n: string, m: string) => warns.push(m),
    };
    const KEY = "secret-key-xyz-9999";
    let shouldFail = true;
    const mock = makeMock(() => (shouldFail ? { status: 500 } : { status: 201 }));
    const s = await startServer(mock.app);

    const hb = startHeartbeat(
      db,
      {
        serviceName: "gateway",
        apiKey: KEY,
        intervalSeconds: 3600,
        urls: { ales: s.url },
      },
      log,
    );
    await hb.runCycle();
    await hb.runCycle();
    await hb.runCycle();
    expect(warns.filter((m) => /failed/.test(m))).toHaveLength(1);

    shouldFail = false;
    await hb.runCycle();
    expect(infos.filter((m) => /recovered/.test(m))).toHaveLength(1);

    hb.stop();
    for (const line of [...warns, ...infos]) {
      expect(line).not.toContain(KEY);
    }

    await closeServer(s.server);
  });

  it("brez nastavljenih naslovov je sender izklopljen (targets prazni, cikel no-op)", async () => {
    const hb = startHeartbeat(
      db,
      {
        serviceName: "gateway",
        apiKey: "k",
        intervalSeconds: 3600,
        urls: { ales: "", nejc: "", darko: "" },
      },
      silent,
    );
    expect(hb.targets).toEqual([]);
    await hb.runCycle();
    hb.stop();
  });

  it("zavrnjena povezava (nikogar na vratih) ne sproži zrušitve procesa", async () => {
    // Odpremo in takoj zapremo strežnik, da pridobimo naslov, kjer ni poslušalca.
    const tmp = await startServer(express());
    await closeServer(tmp.server);

    const hb = startHeartbeat(
      db,
      {
        serviceName: "gateway",
        apiKey: "k",
        intervalSeconds: 3600,
        urls: { ales: tmp.url },
        requestTimeoutMs: 500,
      },
      silent,
    );
    await expect(hb.runCycle()).resolves.toBeUndefined();
    hb.stop();
  });
});
