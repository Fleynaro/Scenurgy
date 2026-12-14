import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { loadCatalog } from "@scenurgy/contracts";

const encoded = (namespace: string, symbols: readonly unknown[], dependencies: readonly unknown[] = []) => {
  const bytes = new TextEncoder().encode(JSON.stringify({ schemaVersion: 1, namespace, version: "1.0.0", dependencies, symbols }));
  return { bytes, pin: { namespace, version: "1.0.0", digest: createHash("sha256").update(bytes).digest("hex") } };
};
const base = encoded("base", [{ id: "base:setting", kind: "setting", label: "Setting" }, { id: "base:Actor", kind: "type", label: "Actor" }]);
const extension = encoded("ext", [
  { id: "ext:Courier", kind: "type", label: "Courier", parents: ["base:Actor"] },
  { id: "ext:width", kind: "property", label: "Width", property: { appliesTo: ["ext:Courier"], domain: { kind: "number", dimension: "length" }, owner: "generation" } },
  { id: "ext:eq", kind: "operation", label: "Equal", signature: { args: [{ kind: "variable", name: "T", allowed: ["number"] }, { kind: "variable", name: "T", allowed: ["number"] }], result: { kind: "boolean" } } },
], [base.pin]);

it("loads verified data-only manifests with exact dependencies independent of lock order", async () => {
  const source = { read: (pin: { namespace: string }) => Promise.resolve(pin.namespace === "base" ? base.bytes : extension.bytes) };
  const catalog = await loadCatalog([base.pin, extension.pin], source);
  expect(catalog.isSubtype("ext:Courier", "base:Actor")).toBe(true);
  expect((await loadCatalog([extension.pin, base.pin], source)).lock).toBe(catalog.lock);
  await expect(loadCatalog([extension.pin], source)).rejects.toMatchObject({ code: "PackageUnavailable", path: "/pins/0/dependencies/0" });
  await expect(loadCatalog([base.pin], { read: () => Promise.resolve(extension.bytes) })).rejects.toMatchObject({ code: "InvalidAsset" });
  await expect(loadCatalog([base.pin], source, { maxPacks: 1, maxManifestBytes: 1, maxTotalBytes: 1 })).rejects.toMatchObject({ code: "BudgetExceeded" });
  await expect(loadCatalog([base.pin, extension.pin], source, { maxPacks: 2, maxManifestBytes: 100000, maxTotalBytes: base.bytes.length })).rejects.toMatchObject({ code: "BudgetExceeded" });
});

it("rejects ill-typed nested manifest metadata without executing code or returning a partial catalog", async () => {
  const cases = [
    [{ id: "bad:x", kind: "operation", label: "X", signature: { args: [{ kind: "entity" }], result: { kind: "boolean" }, connective: "and" } }, "/symbols/bad:x/signature"],
    [{ id: "bad:x", kind: "operation", label: "X", signature: { args: [{ kind: "boolean" }, { kind: "boolean" }], result: { kind: "boolean" }, connective: "not" } }, "/symbols/bad:x/signature"],
    [{ id: "bad:x", kind: "operation", label: "X", signature: { args: [], result: { kind: "boolean" }, connective: "code" } }, "/pins/0/symbols/0/signature/connective"],
    [{ id: "bad:x", kind: "unknown", label: "X" }, "/pins/0/symbols/0/kind"],
    [{ id: "bad:x", kind: "type", label: "X", code: "execute()" }, "/pins/0/symbols/0/code"],
    [{ id: "bad:x", kind: "property", label: "X", property: { appliesTo: [], domain: { kind: "boolean", dimension: "mass" }, owner: "generation" } }, "/pins/0/symbols/0/property/domain/dimension"],
    [{ id: "bad:x", kind: "rule", label: "X", effects: [{ id: "e", replaceable: "yes", strength: "soft" }] }, "/pins/0/symbols/0/effects/0/replaceable"],
    [{ id: "bad:x", kind: "operation", label: "X", signature: { args: [], result: { kind: "variable", name: "T", allowed: ["entity"] } } }, "/symbols/bad:x/signature/result"],
  ] as const;
  for (const [symbol, path] of cases) {
    const bad = encoded("bad", [symbol]);
    await expect(loadCatalog([bad.pin], { read: () => Promise.resolve(bad.bytes) })).rejects.toMatchObject({ code: "InvalidRequirement", path });
  }
});

it("loads the declared boolean connective from a digest-checked manifest", async () => {
  const bool = { kind: "boolean" };
  const symbol = { id: "ext:joint", kind: "operation", label: "Both required", signature: { args: [bool, bool], result: bool, connective: "and" } };
  const extension = encoded("ext", [symbol], [base.pin]);
  const catalog = await loadCatalog([base.pin, extension.pin], { read: (pin) => Promise.resolve(pin.namespace === "base" ? base.bytes : extension.bytes) });
  expect(catalog.resolve("ext:joint", "operation", { setting: "base:setting" }, "").signature?.connective).toBe("and");
});

it("exposes finite input choices only for the declaring operation's exact output", async () => {
  const provider = {
    id: "ext:builder", kind: "provider", label: "Builder", outputs: ["base:Actor", "ext:Courier"],
    parameterChoices: [{ outputType: "ext:Courier", parameter: "finish", values: ["plain", "dark"] }],
  };
  const courier = { id: "ext:Courier", kind: "type", label: "Courier", parents: ["base:Actor"] };
  const load = (variant: unknown) => {
    const artifact = encoded("ext", [courier, variant], [base.pin]);
    return loadCatalog([base.pin, artifact.pin], {
      read: (pin) => Promise.resolve(pin.namespace === "base" ? base.bytes : artifact.bytes),
    });
  };
  const scope = { setting: "base:setting" };
  const catalog = await load(provider);
  const found = catalog.resolve(provider.id, "provider", scope, "");
  expect(found.parameterChoices).toEqual([{ outputType: courier.id, parameter: "finish", values: ["dark", "plain"] }]);
  expect(catalog.packPin("ext")?.digest).toBe(encoded("ext", [courier, provider], [base.pin]).pin.digest);
  expect(catalog.packPin("ext")?.digest).not.toBe((await load({ ...provider, parameterChoices: undefined })).packPin("ext")?.digest);
  expect(Object.isFrozen(found.parameterChoices?.[0]?.values)).toBe(true);

  const first = provider.parameterChoices[0];
  for (const parameterChoices of [
    [{ ...first, outputType: "base:Unknown" }],
    [{ ...first, parameter: "finish.path[0]" }],
    [{ ...first, values: ["dark", "dark"] }],
    [{ ...first, values: ["dark", 1] }],
    [{ ...first, values: [" "] }],
    [{ ...first, values: [] }],
    [{ ...first, transform: "runtime-code" }],
    [first, first],
  ]) {
    await expect(load({ ...provider, parameterChoices })).rejects.toMatchObject({ code: "InvalidRequirement" });
  }
  await expect(load({ ...provider, kind: "type", outputs: undefined })).rejects.toMatchObject({ code: "InvalidRequirement" });
  for (const parameterChoices of [Array.from({ length: 65 }, () => first),
    [{ ...first, values: Array.from({ length: 65 }, (_, i) => String(i)) }]]) {
    await expect(load({ ...provider, parameterChoices })).rejects.toMatchObject({ code: "BudgetExceeded" });
  }
});
