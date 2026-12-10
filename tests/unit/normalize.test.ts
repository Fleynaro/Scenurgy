import { expect, it } from "vitest";
import { Catalog, canonicalJson, GenerationGateway, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { CatalogPack, GenerationAuthority, OperandKind, SymbolDefinition } from "@scenurgy/contracts";

const type = (id: string): SymbolDefinition => ({ id, kind: "type", label: id });
const op = (id: string, args: readonly OperandKind[], result: OperandKind = "boolean"): SymbolDefinition => ({
  id, kind: "operation", label: id, signature: { args: args.map((kind) => ({ kind })), result: { kind: result } },
});
const prop = (id: string, appliesTo: readonly string[], kind: OperandKind): SymbolDefinition => ({
  id, kind: "property", label: id, property: { appliesTo, domain: { kind }, owner: "specialist" },
});
const pack = (namespace: string, symbols: readonly SymbolDefinition[]): CatalogPack => ({
  namespace, version: "1.0.0", digest: "a".repeat(64), symbols,
});
const packs = [
  pack("atlas", [{ id: "atlas:frontier", kind: "setting", label: "Frontier" }]),
  pack("land", [type("land:ForestedValley"), type("land:River"), prop("land:centerline", ["land:River"], "geometry")]),
  pack("urban", [type("urban:Settlement"), type("urban:House"), type("urban:Bridge"),
    prop("urban:footprint", ["urban:Settlement", "urban:House"], "geometry"),
    prop("urban:floorCount", ["urban:House"], "number"),
    { id: "urban:futureDoorState", kind: "property", label: "Future door state", property: { appliesTo: ["urban:House"], domain: { kind: "boolean" }, owner: "action" } },
    { id: "urban:width", kind: "property", label: "Width", property: { appliesTo: ["urban:House"], domain: { kind: "number", dimension: "length" }, owner: "generation" } }, prop("urban:deckMidpoint", ["urban:Bridge"], "geometry")]),
  pack("base", [
    { id: "base:locatedIn", kind: "operation", label: "Located in", signature: { args: [{ kind: "entity" }, { kind: "entity" }], result: { kind: "boolean" }, relation: { traversal: "direct", inverse: "base:contains" } } },
    { id: "base:contains", kind: "operation", label: "Contains", signature: { args: [{ kind: "entity" }, { kind: "entity" }], result: { kind: "boolean" }, relation: { traversal: "direct", inverse: "base:locatedIn" } } },
    prop("base:entrance", ["urban:House"], "geometry"), { id: "base:walker", kind: "profile", label: "Walker" }]),
  pack("core", [op("core:count", ["collection"], "number"), { id: "core:eq", kind: "operation", label: "Typed equality", signature: { args: [{ kind: "variable", name: "T", allowed: ["number", "boolean", "text", "symbol"] }, { kind: "variable", name: "T", allowed: ["number", "boolean", "text", "symbol"] }], result: { kind: "boolean" } } }, op("core:distinct", ["entity", "entity"])]),
  pack("spatial", [op("spatial:matches", ["geometry", "geometry", "metric"]), op("spatial:inside", ["geometry", "geometry"]),
    op("spatial:at", ["geometry", "geometry"]), op("spatial:crosses", ["entity", "entity"]),
    op("spatial:connectedPathVia", ["geometry", "entity", "geometry", "profile"]),
    { id: "spatial:orderedPolyline", kind: "metric", aliases: ["orderedPolyline"], label: "Ordered polyline", metric: { dimension: "length" } }]),
];
const id = (value: string): ReturnType<typeof parseDurableId> => parseDurableId(value, "");
const authority: GenerationAuthority = {
  world: id("fixture:world"), timeline: id("fixture:main"), catalogId: "fixture:lock-1",
  context: { setting: "atlas:frontier", continuity: id("fixture:story-1") },
  seed: parseWorldSeed(41017), scope: { frame: id("fixture:surface"), min: [-128, -48, -96], max: [128, 80, 96] },
  allowPartial: false,
};
const role = (ref: string, path?: readonly string[]) => ({ ref, ...(path === undefined ? {} : { path }) });
const shape = (name: string) => ({ shape: name });
const constraint = (id: string, op: string, ...args: readonly unknown[]) => ({ id, op, args });

/** The documented c1–c12 river-town request, not a provider-specific runtime shortcut. */
const fixture = {
  schemaVersion: 1, op: "World.Generate", commandId: "fixture:river-town-1", world: "fixture:world", timeline: "fixture:main",
  expectedRevision: 0, catalog: "fixture:lock-1", seed: 41017, context: authority.context,
  scope: { ...authority.scope, unit: "m" }, commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
  entities: [
    { id: "valley", type: "land:ForestedValley" }, { id: "river", type: "land:River" },
    { id: "town", type: "urban:Settlement" }, { id: "hall", type: "urban:House" },
    { id: "lodge", type: "urban:House" }, { id: "bridge", type: "urban:Bridge" },
  ],
  shapes: {
    riverGuide: { kind: "path", vertices: [[0, 96], [0, -96]] },
    townSite: { kind: "region", vertices: [[20, -64], [112, -64], [112, 72], [20, 72]] },
    lodgeSite: { kind: "region", vertices: [[-108, 0], [-36, 0], [-36, 48], [-108, 48]] },
    crossing: { kind: "point", position: [0, 2, 16] },
  },
  constraints: [
    constraint("c1", "base:locatedIn", role("river"), role("valley")),
    constraint("c2", "base:locatedIn", role("town"), role("valley")),
    constraint("c3", "spatial:matches", role("river", ["land:centerline"]), shape("riverGuide"), { metric: "orderedPolyline", tolerance: 0, unit: "m" }),
    constraint("c4", "spatial:inside", role("town", ["urban:footprint"]), shape("townSite")),
    constraint("c5", "base:locatedIn", role("hall"), role("town")),
    constraint("c6", "core:eq", { op: "core:count", args: [{ membersOf: "town", via: "base:contains", type: "urban:House" }] }, 12),
    constraint("c7", "core:eq", role("hall", ["urban:floorCount"]), 2),
    constraint("c8", "spatial:inside", role("lodge", ["urban:footprint"]), shape("lodgeSite")),
    constraint("c9", "core:distinct", role("hall"), role("lodge")),
    constraint("c10", "spatial:at", role("bridge", ["urban:deckMidpoint"]), shape("crossing")),
    constraint("c11", "spatial:crosses", role("bridge"), role("river")),
    constraint("c12", "spatial:connectedPathVia", role("hall", ["base:entrance"]), role("bridge"), role("lodge", ["base:entrance"]), { profile: "base:walker" }),
  ],
};

/** @returns Gateway with independent fixture metadata, no provider code. */
async function gateway(): Promise<GenerationGateway> {
  const catalog = await Catalog.open(packs.map(({ namespace, version, digest }) => ({ namespace, version, digest })), packs);
  return new GenerationGateway(catalog, authority);
}

it("admits all twelve fixture constraints via one JSON and TS boundary", async () => {
  const g = await gateway();
  const a = await g.admit(JSON.stringify(fixture));
  const b = await g.admit({ ...fixture, seed: "41017", entities: [...fixture.entities].reverse(), constraints: [...fixture.constraints].reverse() });
  expect(a).toEqual(b);
  expect(a.kind).toBe("Admitted");
  if (a.kind !== "Admitted") throw new Error("Expected admitted command");
  expect(a.ir.entities).toHaveLength(6);
  expect(a.ir.constraints).toHaveLength(12);
  expect(a.ir.constraints.every((item) => item.strength === "hard")).toBe(true);
  expect(a.ir.effectiveSeed).toBe("41017");
  const reversed = await g.admit({ ...fixture, shapes: { ...fixture.shapes, riverGuide: { ...fixture.shapes.riverGuide, vertices: [...fixture.shapes.riverGuide.vertices].reverse() } } });
  expect(canonicalJson(reversed)).not.toBe(canonicalJson(a));
  const cm = await g.admit({ ...fixture, scope: { ...fixture.scope, unit: "cm", min: fixture.scope.min.map((n) => n * 100), max: fixture.scope.max.map((n) => n * 100) } });
  expect(cm).toEqual(a);
});

it("rejects unauthorized and malformed data before any generation work", async () => {
  const g = await gateway();
  for (const [request, path] of [
    [{ ...fixture, seed: 1 }, "/seed"],
    [{ ...fixture, writerEpoch: 5 }, "/writerEpoch"],
    [{ ...fixture, context: { ...fixture.context, setting: "unknown" } }, "/context/setting"],
    [{ ...fixture, scope: { ...fixture.scope, unit: "kg" } }, "/scope/unit"],
    [{ ...fixture, scope: { ...fixture.scope, min: [-129, -48, -96] } }, "/scope"],
    [{ ...fixture, commit: { ...fixture.commit, allowPartial: true } }, "/commit/allowPartial"],
    [{ ...fixture, entities: [...fixture.entities, { id: "hall", type: "urban:House" }] }, "/entities/6/id"],
    [{ ...fixture, constraints: [constraint("x", "core:eq", role("hall", ["urban:floorCount"]), false)] }, "/constraints/0/args/1"],
    [{ ...fixture, constraints: [constraint("x", "base:locatedIn", role("missing"), role("valley"))] }, "/constraints/0/args/0/ref"],
    [{ ...fixture, constraints: [constraint("x", "core:eq", role("river", ["urban:floorCount"]), 2)] }, "/constraints/0/args/0/path/0"],
    [{ ...fixture, constraints: [constraint("x", "core:eq", role("hall", ["urban:futureDoorState"]), true)] }, "/constraints/0/args/0/path/0"],
    [{ ...fixture, constraints: [constraint("x", "core:eq", { op: "core:count", args: [{ membersOf: "town", via: "core:distinct", type: "urban:House" }] }, 12)] }, "/constraints/0/args/0/args/0/via"],
    [{ ...fixture, rules: [{ id: "invalid" }] }, "/rules"],
    [{ ...fixture, shapes: { bad: { kind: "region", vertices: [[0, 0], [1, 0], [2, 0]] } } }, "/shapes/bad"],
  ] as const) {
    await expect(g.admit(request)).rejects.toMatchObject({ code: "InvalidRequirement", path });
  }
});

it("uses the same gateway for discovery without exposing inactive scope", async () => {
  const g = await gateway();
  const request = { schemaVersion: 1, op: "Catalog.Discover", catalog: "fixture:lock-1", setting: "atlas:frontier", kind: "operation", limit: 3 };
  const page = await g.admit(request);
  expect(await g.admit(JSON.stringify(request))).toEqual(page);
  if (page.kind !== "Discovery") throw new Error("Expected discovery");
  expect(page.page.symbols).toHaveLength(3);
  expect(page.page.symbols.every((item) => item.signature !== undefined)).toBe(true);
  await expect(g.admit({ ...request, setting: "unknown" })).rejects.toMatchObject({ path: "/setting" });
  await expect(g.admit({ op: "World.Query" })).rejects.toMatchObject({ code: "UnsupportedOperation" });
});


it("unifies polymorphic registered domains without hardcoding the equality operation", async () => {
  const g = await gateway();
  const requirements = (value: unknown) => ({ ...fixture, constraints: [constraint("width", "core:eq", role("hall", ["urban:width"]), value)] });
  expect(await g.admit(requirements({ value: 100, unit: "cm" }))).toEqual(await g.admit(requirements({ value: 1, unit: "m" })));
  await expect(g.admit(requirements({ value: 1, unit: "kg" }))).rejects.toMatchObject({ path: "/constraints/0/args/1" });
  await expect(g.admit(requirements(1))).rejects.toMatchObject({ path: "/constraints/0/args/1" });
  const bool = await g.admit({ ...fixture, constraints: [constraint("flag", "core:eq", false, false)] });
  expect(bool.kind).toBe("Admitted");
  await expect(g.admit({ ...fixture, constraints: [constraint("flag", "core:eq", false, 0)] })).rejects.toMatchObject({ path: "/constraints/0/args/1" });
});
