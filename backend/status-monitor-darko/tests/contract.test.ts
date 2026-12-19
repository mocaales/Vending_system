import { describe, it, expect } from "vitest";
import { loadOpenApi } from "../src/app";

describe("openapi contract", () => {
  it("vsebuje vse zahtevane poti iz pogodbe (§13)", () => {
    const spec = loadOpenApi() as { paths: Record<string, unknown> };
    const expected = [
      "/heartbeats",
      "/status",
      "/status/{imeStoritve}",
      "/heartbeats/{imeStoritve}",
      "/health/live",
      "/health/ready",
    ];
    for (const p of expected) {
      expect(spec.paths[p]).toBeDefined();
    }
  });

  it("HeartbeatIn ima zahtevane lastnosti", () => {
    const spec = loadOpenApi() as {
      components: { schemas: { HeartbeatIn: { required: string[] } } };
    };
    const req = spec.components.schemas.HeartbeatIn.required.sort();
    expect(req).toEqual(["imeStoritve", "odzivniCasMs", "status"].sort());
  });

  it("StatusDetail vsebuje zadnjiJavljeniStatus, starostSekund in pragSekund", () => {
    const spec = loadOpenApi() as {
      components: { schemas: { StatusDetail: { required: string[] } } };
    };
    const req = spec.components.schemas.StatusDetail.required;
    for (const f of ["zadnjiJavljeniStatus", "starostSekund", "pragSekund"]) {
      expect(req).toContain(f);
    }
  });
});
