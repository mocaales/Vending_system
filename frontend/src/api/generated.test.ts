// @vitest-environment node
import openapiTS, { astToString } from "openapi-typescript";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const specs = {
  gateway: "gateway",
  machine: "machine-service",
  monitoring: "monitoring-service",
  product: "product-service",
  inventory: "inventory-service",
  sales: "sales-service",
};

describe.each(Object.entries(specs))("%s types", (name, dir) => {
  it("match the committed generated file", async () => {
    const spec = new URL(`../../../backend/${dir}/openapi.yaml`, import.meta.url);
    const fresh = astToString(await openapiTS(spec));
    const committed = readFileSync(
      fileURLToPath(new URL(`./generated/${name}.ts`, import.meta.url)),
      "utf8",
    );
    expect(committed).toBe(fresh);
  });
});
