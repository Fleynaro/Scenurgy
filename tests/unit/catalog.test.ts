import { expect, it } from "vitest";
import { Catalog } from "@scenurgy/contracts";
import type { CatalogPack, SymbolDefinition } from "@scenurgy/contracts";

/** @param action - Synchronous boundary call. @param expected - Classified fields to compare. */
function expectFault(action: () => unknown, expected: object): void {
  try { action(); } catch (error) { expect(error).toMatchObject(expected); return; }
  throw new Error("Expected a classified boundary failure");
}

const base: CatalogPack = {
  namespace: "base", version: "1.0.0", digest: "a".repeat(64),
  symbols: [
    { id: "base:frontier", kind: "setting", label: "Frontier" },
    { id: "base:orbit", kind: "setting", label: "Orbit" },
    { id: "base:Actor", kind: "type", label: "Actor" },
    { id: "base:chair", kind: "type", label: "Chair", aliases: ["seat"] },
  ],
};
const atlas: CatalogPack = {
  namespace: "atlas", version: "1.0.0", digest: "b".repeat(64),
  symbols: [
    { id: "atlas:Guard", kind: "type", label: "Guard", aliases: ["guard"], settings: ["base:frontier"], parents: ["base:Actor"] },
    { id: "atlas:Scout", kind: "type", label: "Scout", aliases: ["patrol", "guard"], settings: ["base:frontier"], parents: ["atlas:Guard"] },
    { id: "atlas:provider", kind: "provider", label: "Guard metadata", outputs: ["atlas:Guard"], settings: ["base:frontier"] },
  ],
};
const orbit: CatalogPack = {
  namespace: "orbit", version: "1.0.0", digest: "c".repeat(64),
  symbols: [{ id: "orbit:Guard", kind: "type", label: "Guard", aliases: ["guard"], settings: ["base:orbit"], parents: ["base:Actor"] }],
};
const packs = [base, atlas, orbit];
const pins = packs.map(({ namespace, version, digest }) => ({ namespace, version, digest }));
const frontier = { setting: "base:frontier" };
const orbital = { setting: "base:orbit" };

it("pins metadata independently of registration order, including set order", async () => {
  const catalog = await Catalog.open(pins, packs);
  const reversed = packs.map((pack) => ({ ...pack, symbols: [...pack.symbols].reverse().map((symbol) =>
    symbol.aliases === undefined ? symbol : { ...symbol, aliases: [...symbol.aliases].reverse() }) })).reverse();
  expect((await Catalog.open([...pins].reverse(), reversed)).lock).toBe(catalog.lock);
  expect((await Catalog.open(pins, [...packs.slice(0, 2), { ...orbit, symbols: [] }])).lock).not.toBe(catalog.lock);
  expect(catalog.isSubtype("atlas:Scout", "base:Actor")).toBe(true);
  expect(catalog.isSubtype("atlas:Scout", "atlas:Scout")).toBe(true);
  expect(catalog.isSubtype("atlas:Guard", "atlas:Scout")).toBe(false);
  expect(catalog.isSubtype("missing", "base:Actor")).toBe(false);
});

it("resolves aliases only in the authorized setting and retains ambiguity alternatives", async () => {
  const catalog = await Catalog.open(pins, packs);
  expect(catalog.resolve("guard", "type", orbital, "/type").id).toBe("orbit:Guard");
  expect(catalog.resolve("patrol", "type", frontier, "/type").id).toBe("atlas:Scout");
  expect(catalog.resolve("base:chair", "type", frontier, "/type").id).toBe("base:chair");
  expectFault(() => catalog.resolve("guard", "type", frontier, "/type"), {
    code: "InvalidRequirement", path: "/type", candidates: ["atlas:Guard", "atlas:Scout"],
  });
  expectFault(() => catalog.resolve("orbit:Guard", "type", frontier, "/type"), { code: "InvalidRequirement" });
  expect(() => catalog.resolve("base:chair", "provider", frontier, "/type")).toThrow();
  expectFault(() => catalog.resolve("unknown", "type", frontier, "/type"), { code: "UnknownVocabulary" });
  expectFault(() => catalog.resolve("fake:Guard", "type", frontier, "/type"), { code: "UnknownVocabulary" });
  expectFault(() => catalog.resolve("seat", "type", { setting: "missing" }, "/type"), { path: "/context/setting" });
});

it("pages complete scoped metadata and fences continuation to query and lock", async () => {
  const catalog = await Catalog.open(pins, packs);
  const first = await catalog.discover(frontier, { kind: "type", limit: 2 });
  expect(first.symbols.map((symbol) => symbol.id)).toEqual(["atlas:Guard", "atlas:Scout"]);
  const second = await catalog.discover(frontier, { kind: "type", limit: 2, cursor: first.next ?? "" });
  expect(second.symbols.map((symbol) => symbol.id)).toEqual(["base:Actor", "base:chair"]);
  expect(second.next).toBeUndefined();
  expect((await catalog.discover(orbital, { search: "guard", limit: 10 })).symbols.map((symbol) => symbol.id)).toEqual(["orbit:Guard"]);
  await expect(catalog.discover(orbital, { kind: "type", limit: 2, cursor: first.next ?? "" })).rejects.toMatchObject({ path: "/cursor" });
  await expect(catalog.discover(frontier, { limit: 0 })).rejects.toMatchObject({ path: "/limit" });
  await expect(catalog.discover(frontier, { limit: 1, search: "x".repeat(257) })).rejects.toMatchObject({ path: "/search" });
  await expect(catalog.discover(frontier, { kind: "type", limit: 2, cursor: (first.next ?? "").replace(/:[0-9]+$/, ":99") })).rejects.toMatchObject({ path: "/cursor" });
});

it("rejects unavailable pins, namespace collisions, invalid references and type cycles", async () => {
  await expect(Catalog.open(pins, [base, atlas])).rejects.toMatchObject({ code: "PackageUnavailable", path: "/pins/2" });
  await expect(Catalog.open([...pins, { namespace: base.namespace, version: base.version, digest: base.digest }], packs)).rejects.toMatchObject({ code: "InvalidRequirement" });
  await expect(Catalog.open(pins, [...packs, base])).rejects.toMatchObject({ code: "InvalidRequirement" });
  const badDefinitions: readonly SymbolDefinition[][] = [
    [{ id: "foreign:X", kind: "type", label: "X" }],
    [{ id: "orbit:X", kind: "type", label: "" }],
    [{ id: "orbit:X", kind: "type", label: "X" }, { id: "orbit:X", kind: "type", label: "X" }],
    [{ id: "orbit:X", kind: "type", label: "X", parents: ["orbit:X"] }],
    [{ id: "orbit:X", kind: "type", label: "X", parents: ["missing:Y"] }],
    [{ id: "orbit:X", kind: "type", label: "X", aliases: ["a", "a"] }],
    [{ id: "orbit:X", kind: "property", label: "X", parents: ["base:Actor"] }],
    [{ id: "orbit:X", kind: "type", label: "X", outputs: ["base:Actor"] }],
  ];
  for (const symbols of badDefinitions) {
    await expect(Catalog.open(pins, [base, atlas, { ...orbit, symbols }])).rejects.toMatchObject({ code: "InvalidRequirement" });
  }
  await expect(Catalog.open([{ namespace: "base", version: "*", digest: base.digest }], packs)).rejects.toMatchObject({ path: "/pins/0/version" });
  await expect(Catalog.open([{ namespace: "base", version: base.version, digest: "bad" }], packs)).rejects.toMatchObject({ path: "/pins/0/digest" });
});


it("rejects malformed authored identity metadata before installing a catalog", async () => {
  const bad: readonly SymbolDefinition[][] = [
    [{ id: "orbit:bad", kind: "type", label: "Bad", design: { type: "base:Actor", edition: "v1" } }],
    [{ id: "orbit:bad", kind: "design", label: "Bad", design: { type: "base:Actor", edition: "v1", artifactDigest: "not-a-digest" } }],
    [{ id: "orbit:bad", kind: "design", label: "Bad", design: { type: "missing:Type", edition: "v1" } }],
    [{ id: "orbit:bad", kind: "type", label: "Bad", subject: { design: "orbit:missing" } }],
    [{ id: "orbit:bad", kind: "subject", label: "Bad", subject: { design: "orbit:missing" } }],
  ];
  for (const symbols of bad) await expect(Catalog.open(pins, [base, atlas, { ...orbit, symbols }])).rejects.toMatchObject({ code: "InvalidRequirement" });
});
