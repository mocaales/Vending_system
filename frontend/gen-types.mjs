// Generira src/api/generated/*.ts iz backend/*/openapi.yaml.
// Isti programski klic uporablja test src/api/generated.test.ts.
import openapiTS, { astToString } from "openapi-typescript";
import { mkdirSync, writeFileSync } from "node:fs";

const specs = {
  gateway: "gateway",
  machine: "machine-service",
  monitoring: "monitoring-service",
  product: "product-service",
  inventory: "inventory-service",
  sales: "sales-service",
};

mkdirSync(new URL("./src/api/generated/", import.meta.url), { recursive: true });
for (const [name, dir] of Object.entries(specs)) {
  const spec = new URL(`../backend/${dir}/openapi.yaml`, import.meta.url);
  const out = astToString(await openapiTS(spec));
  writeFileSync(new URL(`./src/api/generated/${name}.ts`, import.meta.url), out);
  console.log(`generated ${name}.ts`);
}
