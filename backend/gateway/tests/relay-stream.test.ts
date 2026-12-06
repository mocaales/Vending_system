import { describe, it, expect, beforeAll, afterAll } from "vitest";
import supertest from "supertest";
import express from "express";
import { createServer, Server } from "http";
import { relayResponse } from "../src/core/relay";
import { matchRoute } from "../src/proxy/allowlist";

const CSV = 'datum,izdelek\r\n2026-01-01,"Mleko, 1 l"\r\n';
const DISPOSITION = 'attachment; filename="prodaja_2026-01-01_2026-01-31.csv"';

let upstream: Server;
let gw: Server;
let request: ReturnType<typeof supertest>;

beforeAll(async () => {
  const stub = express();
  stub.get("/csv", (_req, res) => {
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", DISPOSITION);
    res.end(CSV);
  });
  stub.get("/err", (_req, res) => {
    res.status(422).json({ code: "VALIDATION_ERROR" });
  });
  upstream = createServer(stub);
  await new Promise<void>((r) => upstream.listen(0, r));
  const base = `http://localhost:${(upstream.address() as { port: number }).port}`;

  const app = express();
  app.get("/:p", (req, res) => {
    void fetch(`${base}/${req.params.p}`).then((up) => relayResponse(up, res));
  });
  gw = createServer(app);
  await new Promise<void>((r) => gw.listen(0, r));
  request = supertest(gw);
});

afterAll(async () => {
  await new Promise<void>((r) => upstream.close(() => r()));
  await new Promise<void>((r) => gw.close(() => r()));
});

describe("non-JSON relay", () => {
  it("passes text/csv type, Content-Disposition and body unchanged", async () => {
    const res = await request
      .get("/csv")
      .buffer(true)
      .parse((r, cb) => {
        let s = "";
        r.setEncoding("utf8");
        r.on("data", (c) => (s += c));
        r.on("end", () => cb(null, s));
      });
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("text/csv; charset=utf-8");
    expect(res.headers["content-disposition"]).toBe(DISPOSITION);
    expect(res.body).toBe(CSV);
  });

  it("still relays a JSON error unchanged", async () => {
    const res = await request.get("/err");
    expect(res.status).toBe(422);
    expect(res.body).toEqual({ code: "VALIDATION_ERROR" });
  });
});

describe("allowlist", () => {
  it.each(["/v1/sales/export", "/v1/sales/stats/daily"])("allows GET %s to sales", (p) => {
    expect(matchRoute("GET", p)?.service).toBe("sales");
  });
});
