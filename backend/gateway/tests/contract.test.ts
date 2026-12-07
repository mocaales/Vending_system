import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import { parse } from "yaml";
import { ALLOWED_ROUTES } from "../src/proxy/allowlist";

type Json = Record<string, unknown>;

const load = (...rel: string[]): Json =>
  parse(readFileSync(path.join(__dirname, ...rel), "utf8")) as Json;

const gateway = load("..", "openapi.yaml");
const sales = load("..", "..", "sales-service", "openapi.yaml");
const monitoring = load("..", "..", "monitoring-service", "openapi.yaml");

const resolve = (doc: Json, node: unknown): Json => {
  let cur = node as Json;
  while (typeof cur?.$ref === "string") {
    const parts = (cur.$ref as string).replace(/^#\//, "").split("/");
    cur = parts.reduce<unknown>((acc, p) => (acc as Json)[p], doc) as Json;
  }
  return cur;
};

const schema = (doc: Json, name: string): Json =>
  resolve(doc, ((doc.components as Json).schemas as Json)[name]);

const CONSTRAINTS = ["type", "enum", "minimum", "maximum", "minLength", "maxLength", "pattern"];

const shape = (doc: Json, name: string) => {
  const s = schema(doc, name);
  const props = (s.properties ?? {}) as Json;
  return {
    required: [...((s.required as string[]) ?? [])].sort(),
    properties: Object.fromEntries(
      Object.keys(props)
        .sort()
        .map((k) => {
          const p = resolve(doc, props[k]);
          return [k, Object.fromEntries(CONSTRAINTS.filter((c) => c in p).map((c) => [c, p[c]]))];
        }),
    ),
  };
};

const norm = (p: string): string => p.replace(/\{[^}]+\}/g, "{}");

describe("gateway openapi vs implementation and services", () => {
  it("proxy routes equal ALLOWED_ROUTES (method, path, service)", () => {
    const spec: string[] = [];
    for (const [p, item] of Object.entries(gateway.paths as Json)) {
      for (const [method, op] of Object.entries(item as Json)) {
        const target = (op as Json)["x-target"];
        if (target) spec.push(`${method.toUpperCase()} ${norm(p.replace("/api", ""))} ${target}`);
      }
    }
    const code = ALLOWED_ROUTES.map(
      (r) => `${r.method} ${norm(r.template.replace(/\{(uuid|slot)\}/g, "{}"))} ${r.service}`,
    );
    expect(spec.sort()).toEqual(code.sort());
  });

  it("SaleEvent matches the Sales service", () => {
    expect(shape(gateway, "SaleEvent")).toEqual(shape(sales, "SaleEvent"));
  });

  it("MeasurementIn matches the Monitoring service", () => {
    expect(shape(gateway, "MeasurementIn")).toEqual(shape(monitoring, "MeasurementIn"));
  });

  it("public models list exactly the allowed keys", () => {
    const keys = (name: string) => Object.keys(schema(gateway, name).properties as Json).sort();
    expect(keys("PublicMachine")).toEqual([
      "address",
      "available",
      "id",
      "latitude",
      "longitude",
      "name",
      "serviceUntil",
    ]);
    expect(keys("PublicProduct")).toEqual(["categoryName", "name", "productId"]);
    expect(keys("PublicProductMachines")).toEqual(["asOf", "items", "productId", "status"]);
    expect(keys("PublicProductMachine")).toEqual([
      "address",
      "latitude",
      "longitude",
      "machineId",
      "name",
    ]);
    expect(keys("PublicAvailability")).toEqual(["asOf", "machineId", "slots", "status"]);
    expect(keys("PublicSlot")).toEqual(["productId", "productName", "slotCode"]);
  });
});
