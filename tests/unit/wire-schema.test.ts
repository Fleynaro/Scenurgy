import { expect, it } from "vitest";
import { Catalog, exportDirectorSchema, exportOperationSchema } from "@scenurgy/contracts";
import type { CatalogPack, JsonSchema } from "@scenurgy/contracts";
import { wireRecord } from "../../packages/contracts/admission/wire-schema";

it("exports a detached self-contained structural schema and shares record keys with runtime validation", () => {
  const schema = exportDirectorSchema();
  expect(schema.$schema).toBe("https://json-schema.org/draft/2020-12/schema");
  expect(schema.$defs.generation?.properties).toHaveProperty("rules");
  expect(schema.$defs.generation?.properties).toHaveProperty("overrides");
  expect(schema.$defs.commit?.properties?.groups?.items).toEqual({ $ref: "#/$defs/commitmentGroup" });
  expect(schema.$defs.commitmentGroup?.properties?.roles?.uniqueItems).toBe(true);
  expect(schema.$defs.commitmentGroup?.properties?.policy?.enum)
    .toEqual(["requiredNow", "guaranteedLater", "optionalLater"]);
  expect(schema.$defs.generation?.additionalProperties).toBe(false);
  expect(schema.$defs.shape?.oneOf).toHaveLength(6);
  // Walk every structural reference independently; broken recursive references
  // would make the exported schema unusable by an external validator.
  const walk = (value: unknown): void => {
    if (typeof value !== "object" || value === null) return;
    if ("$ref" in value && typeof value.$ref === "string") {
      const key = value.$ref.replace("#/$defs/", "");
      expect(Object.hasOwn(schema.$defs, key)).toBe(true);
    }
    for (const child of Object.values(value)) walk(child);
  };
  walk(schema);
  const fields = schema.$defs.role?.properties;
  if (fields === undefined) throw new Error("Missing role schema");
  expect(wireRecord({ id: "hall", type: "urban:House" }, "", "role")).toEqual({ id: "hall", type: "urban:House" });
  expect(() => wireRecord({ id: "hall", type: "urban:House", writerEpoch: 1 }, "", "role")).toThrow();
  // Mutating a consumer-owned exported schema cannot change runtime validation.
  Object.defineProperty(fields, "writerEpoch", { value: { type: "number" } satisfies JsonSchema, enumerable: true });
  expect(exportDirectorSchema().$defs.role?.properties).not.toHaveProperty("writerEpoch");
  expect(() => wireRecord({ id: "hall", type: "urban:House", writerEpoch: 1 }, "", "role")).toThrow();
});

it("derives exact arity and binder shape from registered signatures", async () => {
  const pack: CatalogPack = { namespace: "core", version: "1.0.0", digest: "a".repeat(64), symbols: [
    { id: "core:test", kind: "setting", label: "Test" },
    { id: "core:all", kind: "operation", label: "All", aliases: ["all"], signature: {
      args: [{ kind: "collection" }, { kind: "boolean" }], result: { kind: "boolean" }, binder: "forall" } },
    { id: "core:missing", kind: "operation", label: "No signature" },
  ] };
  const catalog = await Catalog.open([{ namespace: pack.namespace, version: pack.version, digest: pack.digest }], [pack]);
  const schema = catalog.operationSchema("all", { setting: "core:test" });
  expect(schema.properties?.op?.const).toBe("core:all");
  expect(schema.properties?.args?.minItems).toBe(2);
  expect(schema.properties?.args?.maxItems).toBe(2);
  expect(schema.properties?.args?.prefixItems?.[1]?.required).toEqual(["as", "where"]);
  expect(() => catalog.operationSchema("core:missing", { setting: "core:test" })).toThrow();
  const nonbinder = exportOperationSchema("core:demo", {
    args: [{ kind: "variable", name: "T", allowed: ["number", "boolean", "text", "symbol", "geometry", "field", "graph", "entity", "collection", "metric", "profile"] }],
    result: { kind: "boolean" },
  });
  expect(nonbinder.properties?.args?.prefixItems?.[0]?.anyOf?.length).toBeGreaterThan(10);
});
