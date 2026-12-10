import { expect, it } from "vitest";
import { author, Catalog, canonicalJson, GenerationGateway, parseDurableId, parseWorldSeed, permitsPendingGroup } from "@scenurgy/contracts";
import type { AdmissionInstrumentation, AdmissionPhase, AdmissionSpan, CatalogPack, CommitmentGroupDraft, GenerationAuthority, GenerationDraft, OperandKind, SymbolDefinition } from "@scenurgy/contracts";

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
  pack("atlas", [{ id: "atlas:frontier", kind: "setting", label: "Frontier" },
    { id: "atlas:orbit", kind: "setting", label: "Orbit" },
    type("atlas:Courier"),
    { id: "atlas:kestrel-v1", kind: "design", label: "Kestrel", settings: ["atlas:frontier"], design: { type: "atlas:Courier", edition: "v1", artifactDigest: "b".repeat(64) } },
    { id: "atlas:kestrel-v2", kind: "design", label: "Kestrel II", settings: ["atlas:frontier"], design: { type: "atlas:Courier", edition: "v2" } },
    { id: "atlas:kestrel-one", kind: "subject", label: "Kestrel One", settings: ["atlas:frontier"], subject: { design: "atlas:kestrel-v1" } },
    { id: "atlas:orbital", kind: "design", label: "Orbital", settings: ["atlas:orbit"], design: { type: "atlas:Courier", edition: "v1" } },
  ]),
  pack("land", [type("land:ForestedValley"), type("land:River"), prop("land:centerline", ["land:River"], "geometry"), prop("land:density", ["land:ForestedValley"], "field"), { id: "land:treeDensity", kind: "fieldChannel", label: "Tree density", fieldChannel: { dimension: "density", min: 0, max: 1 } }]),
  pack("urban", [type("urban:Settlement"), type("urban:House"), type("urban:Bridge"), prop("urban:topology", ["urban:House"], "graph"),
    prop("urban:footprint", ["urban:Settlement", "urban:House"], "geometry"),
    prop("urban:floorCount", ["urban:House"], "number"),
    prop("urban:roofFinish", ["urban:House"], "symbol"),
    { id: "urban:roofRule", kind: "rule", label: "Roof policy", effects: [{ id: "finish", replaceable: true, strength: "default" }, { id: "support", replaceable: false, strength: "invariant" }] }, { id: "urban:terracotta", kind: "value", label: "Terracotta" },
    { id: "urban:futureDoorState", kind: "property", label: "Future door state", property: { appliesTo: ["urban:House"], domain: { kind: "boolean" }, owner: "action" } },
    { id: "urban:width", kind: "property", label: "Width", property: { appliesTo: ["urban:House"], domain: { kind: "number", dimension: "length" }, owner: "generation" } }, prop("urban:deckMidpoint", ["urban:Bridge"], "geometry")]),
  pack("base", [
    { id: "base:locatedIn", kind: "operation", label: "Located in", signature: { args: [{ kind: "entity" }, { kind: "entity" }], result: { kind: "boolean" }, relation: { traversal: "direct", inverse: "base:contains" } } },
    { id: "base:contains", kind: "operation", label: "Contains", signature: { args: [{ kind: "entity" }, { kind: "entity" }], result: { kind: "boolean" }, relation: { traversal: "direct", inverse: "base:locatedIn" } } },
    prop("base:entrance", ["urban:House"], "geometry"), { id: "base:walker", kind: "profile", label: "Walker" }]),
  pack("core", [
    ...(["forall", "exists"] as const).map((binder): SymbolDefinition => ({ id: "core:" + binder, kind: "operation", label: binder, signature: { args: [{ kind: "collection" }, { kind: "boolean" }], result: { kind: "boolean" }, binder } })),
    op("core:count", ["collection"], "number"), { id: "core:eq", kind: "operation", label: "Typed equality", signature: { args: [{ kind: "variable", name: "T", allowed: ["number", "boolean", "text", "symbol", "field", "graph"] }, { kind: "variable", name: "T", allowed: ["number", "boolean", "text", "symbol", "field", "graph"] }], result: { kind: "boolean" } } }, op("core:distinct", ["entity", "entity"])]),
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
const role = author.ref;
const shape = author.shape;
const constraint = author.require;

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
    constraint("c6", "core:eq", author.call("core:count", { membersOf: "town", via: "base:contains", type: "urban:House" }), 12),
    constraint("c7", "core:eq", role("hall", ["urban:floorCount"]), 2),
    constraint("c8", "spatial:inside", role("lodge", ["urban:footprint"]), shape("lodgeSite")),
    constraint("c9", "core:distinct", role("hall"), role("lodge")),
    constraint("c10", "spatial:at", role("bridge", ["urban:deckMidpoint"]), shape("crossing")),
    constraint("c11", "spatial:crosses", role("bridge"), role("river")),
    constraint("c12", "spatial:connectedPathVia", role("hall", ["base:entrance"]), role("bridge"), role("lodge", ["base:entrance"]), { profile: "base:walker" }),
  ],
} satisfies GenerationDraft;

/**
 * @param allowLocalRules - Permit request-local declarative rules.
 * @param allowOverride - Enable the replaceable roof finish fixture.
 * @param instrumentation - Optional diagnostic observer.
 * @param scope - Host bounds expressed as canonical metres.
 * @param partial - Trusted permissions for deferring specific optional groups.
 * @returns Gateway with independent fixture metadata and no provider code.
 */
async function gateway(allowLocalRules = false, allowOverride = false, instrumentation?: AdmissionInstrumentation,
  scope = authority.scope, partial: Pick<GenerationAuthority,"allowPartial"|"partialGroups"> = {allowPartial:false}): Promise<GenerationGateway> {
  const catalog = await Catalog.open(packs.map(({ namespace, version, digest }) => ({ namespace, version, digest })), packs);
  return new GenerationGateway(catalog, { ...authority, ...partial, scope, allowLocalRules, replaceableEffects: allowOverride ? [{ rule: "urban:roofRule", effect: "finish" }] : [] }, instrumentation);
}

it("admits all twelve fixture constraints via one JSON and TS boundary", async () => {
  const g = await gateway();
  const a = await g.admit(JSON.stringify(fixture));
  const b = await g.admitDraft({ ...fixture, seed: "41017", entities: [...fixture.entities].reverse(), constraints: [...fixture.constraints].reverse() });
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

it("admits the same continuous sketch and hash at the exact metric authority limit", async () => {
  const bounds = { frame: authority.scope.frame, min: [-0.35, -0.35, -0.35] as const, max: [0.35, 0.35, 0.35] as const };
  const restricted = await gateway(false, false, undefined, bounds);
  const broad = await gateway();
  const draft = {
    ...fixture, scope: { ...bounds, unit: "m" }, entities: [], constraints: [],
    // Half a millimetre is valid continuous geometry. Changing scope's unit
    // must never rescale the inherited-frame position or snap it to a grid.
    shapes: { marker: { kind: "point", position: [0.0005, 0, 0] } },
  } satisfies GenerationDraft;
  const baseline = await restricted.admitDraft(draft);
  expect(baseline).toMatchObject({ kind: "Admitted", ir: { scope: bounds, shapes: draft.shapes } });
  for (const [unit, edge] of [["m", 0.35], ["cm", 35], ["mm", 350]] as const) {
    const converted: GenerationDraft = {
      ...draft, scope: { frame: bounds.frame, unit, min: [-edge, -edge, -edge], max: [edge, edge, edge] },
    };
    expect(await restricted.admitDraft(converted)).toEqual(baseline);
    expect(await restricted.admit(JSON.stringify(converted))).toEqual(baseline);
    expect(await broad.admit(JSON.stringify(converted))).toEqual(baseline);
  }
  // A real millimetre of excess remains a violation in either direction.
  for (const outside of [{ min: [-351, -350, -350], max: [350, 350, 350] }, { min: [-350, -350, -350], max: [350, 351, 350] }]) {
    await expect(restricted.admit({
      ...draft, scope: { frame: bounds.frame, unit: "mm", ...outside },
    })).rejects.toMatchObject({ code: "InvalidRequirement", path: "/scope" });
  }
  const wire = JSON.stringify(draft);
  // Both tokens collapse to 0.35 in ordinary JSON.parse. An exact source
  // comparison must first reject the out-of-grant value, then reject an
  // in-grant value whose canonical spelling would move the hard bound.
  await expect(restricted.admit(wire.replace('"max":[0.35', '"max":[0.35000000000000001')))
    .rejects.toMatchObject({ code: "InvalidRequirement", path: "/scope", message: "Scope exceeds authority" });
  await expect(restricted.admit(wire.replace('"max":[0.35', '"max":[0.349999999999999999')))
    .rejects.toMatchObject({ code: "InvalidRequirement", path: "/scope/max/0" });
});

it("uses a quantity's original wire token before applying a decimal scale", async () => {
  const g = await gateway();
  const make = (value: number, unit: string): GenerationDraft => ({
    ...fixture, constraints: [constraint("width", "core:eq", role("hall", ["urban:width"]), { value, unit })],
  });
  const wire = JSON.stringify(make(0, "cm")).replace('"value":0', '"value":10000000000000001');
  // The exact value in metres is 100000000000000.01. Its nearest binary64
  // differs from the result of rounding the centimetres first.
  const oneRounding = Number("100000000000000.01");
  expect(oneRounding).not.toBe(Number("10000000000000001") * 0.01);
  expect(await g.admit(wire)).toEqual(await g.admitDraft(make(oneRounding, "m")));
  await expect(g.admit(JSON.stringify(make(0, "m")).replace('"value":0', '"value":1e-400')))
    .rejects.toMatchObject({ code: "InvalidRequirement", path: "/constraints/0/args/1/value" });
});

it("canonicalizes commitment groups under explicit authority without removing unlisted roots", async () => {
  const groups = [
    { id: "route", policy: "requiredNow", roles: ["town", "bridge"], constraints: ["c12", "c11"] },
    { id: "rooms", policy: "guaranteedLater", roles: ["hall"], constraints: ["c7"] },
    { id: "lodge", policy: "optionalLater", roles: ["lodge"], constraints: ["c8"] },
  ] satisfies readonly CommitmentGroupDraft[];
  const permission = { allowPartial: true, partialGroups: [{ id: "lodge", roles: ["lodge"], constraints: ["c8"] }] };
  const g = await gateway(false, false, undefined, authority.scope, permission);
  const request: GenerationDraft = { ...fixture, commit: { ...fixture.commit, allowPartial: true, groups } };
  const admitted = await g.admitDraft(request);
  if (admitted.kind !== "Admitted") throw new Error("Expected named commitment policies");
  const definitions = admitted.ir.commit.groups;
  expect(definitions?.map(group => group.id)).toEqual(["lodge", "rooms", "route"]);
  expect(definitions?.[2]?.roles).toEqual(["bridge", "town"]);
  expect(definitions?.[2]?.constraints).toEqual(["c11", "c12"]);
  expect(definitions?.map(group => permitsPendingGroup(group, permission))).toEqual([true, false, false]);
  // Membership and group order are set semantics. All original hard roots
  // remain in the common solve, including roots with no explicit group.
  const reordered = [...groups].reverse().map(group => ({
    ...group, roles: [...group.roles].reverse(), constraints: [...group.constraints].reverse(),
  }));
  expect(await g.admit(JSON.stringify({ ...request, commit: { ...request.commit, groups: reordered } }))).toEqual(admitted);
  expect(admitted.ir.constraints.map(c => c.id)).toContain("c1");
  const changedPolicy = await g.admitDraft({ ...request, commit: { ...request.commit, groups: groups.map(group =>
    group.id === "rooms" ? { ...group, policy: "requiredNow" } : group,
  ) } });
  if (changedPolicy.kind !== "Admitted") throw new Error("Expected second policy admission");
  expect(changedPolicy.hash).not.toBe(admitted.hash);
  expect(await g.admitDraft({ ...fixture, commit: { ...fixture.commit, groups: [] } })).toEqual(await g.admitDraft(fixture));

  // A broad flag or the same name attached to different roots must not
  // authorize keeping work pending. Neither case changes the admitted intent.
  const broad = await gateway(false, false, undefined, authority.scope, { allowPartial: true });
  await expect(broad.admitDraft(request)).rejects.toMatchObject({ path: "/commit/allowPartial" });
  await expect(g.admitDraft({ ...request, commit: { ...request.commit, groups: [] } })).rejects.toMatchObject({ path: "/commit/allowPartial" });
  await expect(g.admitDraft({ ...request, commit: { ...request.commit, groups: groups.map(group =>
    group.id === "lodge" ? { ...group, roles: ["lodge", "river"] } : group,
  ) } })).rejects.toMatchObject({ path: "/commit/allowPartial" });
});

it("diagnoses unknown, duplicate and non-hard commitment roots at their source pointers", async () => {
  const g = await gateway();
  const first = { id: "first", policy: "requiredNow", roles: ["hall"], constraints: ["c7"] } as const;
  const other = { id: "other", policy: "guaranteedLater", roles: ["lodge"], constraints: ["c8"] } as const;
  // Each malformed variant changes one property. Preserve the original wire
  // pointer even though valid groups and memberships are later sorted.
  for (const [groups, path] of [
    [[{ ...first, policy: "sometime" }], "/commit/groups/0/policy"],
    [[{ ...first, roles: [], constraints: [] }], "/commit/groups/0"],
    [[{ ...first, roles: ["unknown"] }], "/commit/groups/0/roles/0"],
    [[{ ...first, constraints: ["unknown"] }], "/commit/groups/0/constraints/0"],
    [[{ ...first, roles: ["hall", "hall"] }], "/commit/groups/0/roles/1"],
    [[first, { ...other, id: "first" }], "/commit/groups/1/id"],
    [[first, { ...other, roles: ["hall"] }], "/commit/groups/1/roles/0"],
    [[first, { ...other, constraints: ["c7"] }], "/commit/groups/1/constraints/0"],
  ] as const) {
    await expect(g.admit({ ...fixture, commit: { ...fixture.commit, groups } })).rejects.toMatchObject({ path });
  }
  const soft = { ...fixture.constraints[6], strength: "soft", tier: 0, weight: 1 };
  await expect(g.admit({
    ...fixture, constraints: [soft], commit: { ...fixture.commit, groups: [first] },
  })).rejects.toMatchObject({ path: "/commit/groups/0/constraints/0" });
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
  const requirements = (value: number | { readonly value: number; readonly unit: string }) => ({ ...fixture, constraints: [constraint("width", "core:eq", role("hall", ["urban:width"]), value)] });
  expect(await g.admit(requirements({ value: 100, unit: "cm" }))).toEqual(await g.admit(requirements({ value: 1, unit: "m" })));
  await expect(g.admit(requirements({ value: 1, unit: "kg" }))).rejects.toMatchObject({ path: "/constraints/0/args/1" });
  await expect(g.admit(requirements(1))).rejects.toMatchObject({ path: "/constraints/0/args/1" });
  const bool = await g.admit({ ...fixture, constraints: [constraint("flag", "core:eq", false, false)] });
  expect(bool.kind).toBe("Admitted");
  await expect(g.admit({ ...fixture, constraints: [constraint("flag", "core:eq", false, 0)] })).rejects.toMatchObject({ path: "/constraints/0/args/1" });
});


it("admits the documented local roof rule and keeps its variable lexically scoped", async () => {
  const g = await gateway(true);
  const localRule = {
    id: "local:town-roofs", match: { type: "urban:House", as: "h", within: { ref: "town" }, via: "base:contains" },
    derive: [{ id: "prefer-terracotta", strength: "soft", tier: 1, weight: 2, op: "core:eq",
      args: [author.variable("h", ["urban:roofFinish"]), { symbol: "urban:terracotta" }] }],
  } as const;
  const draft = { ...fixture, rules: [localRule] };
  const admitted = await g.admitDraft(draft);
  expect(await g.admit(JSON.stringify(draft))).toEqual(admitted);
  if (admitted.kind !== "Admitted") throw new Error("Expected admission");
  expect(admitted.ir.rules[0]).toMatchObject({
    id: "local:town-roofs", binding: "h", collection: { owner: "town", type: "urban:House" },
    derive: [{ id: "prefer-terracotta", strength: "soft", expression: { args: [{ kind: "variable", binding: "h" }, { value: "urban:terracotta" }] } }],
  });
  await expect((await gateway()).admit(draft)).rejects.toMatchObject({ path: "/rules" });
  await expect(g.admit({ ...draft, constraints: [constraint("outside", "core:eq", author.variable("h", ["urban:floorCount"]), 2)] })).rejects.toMatchObject({ path: "/constraints/0/args/0/var" });
  await expect(g.admit({ ...draft, rules: [{ ...localRule, id: "urban:global" }] })).rejects.toMatchObject({ path: "/rules/0/id" });
  await expect(g.admit({ ...draft, rules: [{ ...localRule, match: { ...localRule.match, as: "hall" } }] })).rejects.toMatchObject({ path: "/rules/0/match/as" });
  await expect(g.admit({ ...draft, rules: [{ ...localRule, guard: 1 }] })).rejects.toMatchObject({ path: "/rules/0/guard" });
  await expect(g.admit({ ...draft, rules: [{ ...localRule, derive: [] }] })).rejects.toMatchObject({ path: "/rules/0/derive" });
  await expect(g.admit({ ...draft, rules: [localRule, localRule] })).rejects.toMatchObject({ path: "/rules/1/id" });
});

it("represents forall and exists as symbolic bounded collection predicates, not eager booleans", async () => {
  const g = await gateway();
  const members = { membersOf: "town", via: "base:contains", type: "urban:House" };
  const predicate = author.call("core:eq", author.variable("house", ["urban:floorCount"]), 2);
  const quantifier = constraint("all", "core:forall", members, { as: "house", where: predicate });
  const result = await g.admitDraft({ ...fixture, constraints: [quantifier] });
  if (result.kind !== "Admitted") throw new Error("Expected admission");
  expect(result.ir.constraints[0]?.expression).toMatchObject({ kind: "quantifier", mode: "forall", binding: "house", collection: { owner: "town" }, predicate: { kind: "call" } });
  expect(await g.admitDraft({ ...fixture, constraints: [constraint("some", "core:exists", members, { as: "house", where: predicate })] })).not.toEqual(result);
  await expect(g.admit({ ...fixture, constraints: [constraint("bad", "core:forall", members, { as: "house", where: 1 })] })).rejects.toMatchObject({ path: "/constraints/0/args/1/where" });
  await expect(g.admit({ ...fixture, constraints: [constraint("bad", "core:forall", members, { as: "hall", where: true })] })).rejects.toMatchObject({ path: "/constraints/0/args/1/as" });
  await expect(g.admit({ ...fixture, constraints: [constraint("bad", "core:forall", { ...members, membersOf: "house" }, { as: "house", where: predicate })] })).rejects.toMatchObject({ path: "/constraints/0/args/0/membersOf" });
});


it("canonicalizes sparse field cells and graph topology without materializing omitted cells", async () => {
  const g = await gateway();
  const field = { kind: "field", channel: "land:treeDensity", unit: "1/m2", origin: [0, 0], cellSize: 8,
    samples: [[0, 0, 0], [1, 0, 0.04]], interpolation: "cellConstant", bounds: [0, 0, 4, 4] } as const;
  const graph = { kind: "graph", directed: false, nodes: ["a", "b", "c"], edges: [{ id: "ab", from: "a", to: "b" }, { id: "bc", from: "b", to: "c" }] } as const;
  const request = { ...fixture, shapes: { density: field, rooms: graph },
    constraints: [constraint("density", "core:eq", role("valley", ["land:density"]), shape("density")),
      constraint("rooms", "core:eq", role("hall", ["urban:topology"]), shape("rooms"))] };
  const admitted = await g.admitDraft(request);
  if (admitted.kind !== "Admitted") throw new Error("Expected admission");
  expect(admitted.ir.shapes.density).toMatchObject({ samples: [[0, 0, 0], [1, 0, 0.04]] });
  const reordered = { ...request, shapes: { density: { ...field, samples: [...field.samples].reverse() },
    rooms: { ...graph, nodes: [...graph.nodes].reverse(), edges: [...graph.edges].reverse().map((edge) => ({ ...edge, from: edge.to, to: edge.from })) } } };
  expect(await g.admitDraft(reordered)).toEqual(admitted);
  expect(await g.admit({ ...request, shapes: { ...request.shapes, density: { ...field, samples: [[1, 0, 0.04]] } } })).not.toEqual(admitted);
  await expect(g.admit({ ...request, shapes: { ...request.shapes, density: { ...field, samples: [[1, 0, 0], [1, 0, 1]] } } })).rejects.toMatchObject({ path: "/shapes/density/samples/1" });
  await expect(g.admit({ ...request, shapes: { ...request.shapes, density: { ...field, samples: [[4, 0, 1]] } } })).rejects.toMatchObject({ path: "/shapes/density/samples/0" });
  await expect(g.admit({ ...request, shapes: { ...request.shapes, density: { ...field, samples: [[1, 0, -1]] } } })).rejects.toMatchObject({ path: "/shapes/density/samples/0/2" });
  const wire = JSON.stringify(request);
  // These raw tokens round to closed bounds in binary64. A fractional cell
  // index and a value outside the channel range must both fail on source data.
  await expect(g.admit(wire.replace("[1,0,0.04]", "[0.99999999999999999,0,0.04]")))
    .rejects.toMatchObject({ path: "/shapes/density/samples/1/0" });
  await expect(g.admit(wire.replace("[1,0,0.04]", "[1,0,1.00000000000000001]")))
    .rejects.toMatchObject({ path: "/shapes/density/samples/1/2" });
  await expect(g.admit({ ...request, shapes: { ...request.shapes, density: { ...field, unit: "kg" } } })).rejects.toMatchObject({ path: "/shapes/density/unit" });
  await expect(g.admit({ ...request, shapes: { ...request.shapes, rooms: { ...graph, edges: [{ id: "ax", from: "a", to: "x" }] } } })).rejects.toMatchObject({ path: "/shapes/rooms/edges/0/to" });
  await expect(g.admit({ ...request, shapes: { ...request.shapes, rooms: { ...graph, nodes: ["a", "a"] } } })).rejects.toMatchObject({ path: "/shapes/rooms/nodes/1" });
});


it("admits a scoped catalog-effect replacement only when both the manifest and host permit it", async () => {
  const g = await gateway(false, true);
  const override = { id: "special-roof", rule: "urban:roofRule", effect: "finish", selector: { ref: "hall" },
    replacement: constraint("finish", "core:eq", role("hall", ["urban:roofFinish"]), { symbol: "urban:terracotta" }) };
  const draft = { ...fixture, overrides: [override] };
  const admitted = await g.admitDraft(draft);
  expect(await g.admit(JSON.stringify(draft))).toEqual(admitted);
  if (admitted.kind !== "Admitted") throw new Error("Expected admission");
  expect(admitted.ir.overrides[0]).toMatchObject({ rule: "urban:roofRule", effect: "finish", selector: { role: "hall" } });
  await expect((await gateway()).admit(draft)).rejects.toMatchObject({ path: "/overrides/0/effect" });
  await expect(g.admit({ ...draft, overrides: [{ ...override, effect: "support" }] })).rejects.toMatchObject({ path: "/overrides/0/effect" });
  await expect(g.admit({ ...draft, overrides: [{ ...override, effect: "missing" }] })).rejects.toMatchObject({ path: "/overrides/0/effect" });
  await expect(g.admit({ ...draft, overrides: [{ ...override, selector: { ref: "missing" } }] })).rejects.toMatchObject({ path: "/overrides/0/selector/ref" });
  await expect(g.admit({ ...draft, overrides: [override, { ...override, id: "another" }] })).rejects.toMatchObject({ path: "/overrides/1" });
});


it("records nested diagnostic phases and closes every path without changing admission", async () => {
  const events: string[] = [];
  const make = (name: AdmissionPhase): AdmissionSpan => {
    events.push("start:" + name);
    return { child: make, finish: (outcome, reason) => { events.push("end:" + name + ":" + outcome + ":" + (reason ?? "")); } };
  };
  const g = await gateway(false, false, { start: make });
  const result = await g.admitDraft(fixture);
  expect(result).toEqual(await (await gateway()).admitDraft(fixture));
  expect(events).toEqual([
    "start:gateway.admit", "start:gateway.decode", "end:gateway.decode:ok:",
    "start:gateway.normalize", "end:gateway.normalize:ok:",
    "start:gateway.hash", "end:gateway.hash:ok:", "end:gateway.admit:ok:",
  ]);
  events.length = 0;
  await expect(g.admit({ ...fixture, seed: 1 })).rejects.toMatchObject({ path: "/seed" });
  expect(events).toEqual(["start:gateway.admit", "start:gateway.decode", "end:gateway.decode:ok:",
    "start:gateway.normalize", "end:gateway.normalize:error:InvalidRequirement", "end:gateway.admit:error:InvalidRequirement"]);
  const broken = await gateway(false, false, { start: () => { throw new Error("Export failed"); } });
  expect(await broken.admitDraft(fixture)).toEqual(result);
  const brokenFinish = await gateway(false, false, { start: () => ({
    child: () => { throw new Error("Child failed"); }, finish: () => { throw new Error("Finish failed"); },
  }) });
  expect(await brokenFinish.admitDraft(fixture)).toEqual(result);
  await expect(brokenFinish.admit({ ...fixture, seed: 1 })).rejects.toMatchObject({ path: "/seed" });
});


it("freezes admitted IR and snapshots host authority without freezing caller objects", async () => {
  const catalog = await Catalog.open(packs.map(({ namespace, version, digest }) => ({ namespace, version, digest })), packs);
  const mutable = structuredClone(authority);
  const g = new GenerationGateway(catalog, mutable);
  Object.defineProperty(mutable, "seed", { value: parseWorldSeed(9), enumerable: true });
  const result = await g.admitDraft(fixture);
  if (result.kind !== "Admitted") throw new Error("Expected admission");
  expect(result.ir.effectiveSeed).toBe("41017");
  expect(Object.isFrozen(result.ir)).toBe(true);
  expect(Object.isFrozen(result.ir.constraints)).toBe(true);
  expect(Object.isFrozen(result.ir.constraints[0]?.expression)).toBe(true);
  expect(Object.isFrozen(result.ir.shapes.riverGuide)).toBe(true);
  expect(Object.isFrozen(result.ir.context)).toBe(true);
  expect(Object.isFrozen(mutable)).toBe(false);
  expect(Object.isFrozen(fixture)).toBe(false);
});


it("distinguishes repeatable exact designs from named subjects and rejects incompatible settings/types", async () => {
  const g = await gateway();
  const named = { id: "ship", type: "atlas:Courier", subject: "atlas:kestrel-one" };
  const draft = { ...fixture, entities: [named, { id: "copy", type: "atlas:Courier", reuse: "new", design: "atlas:kestrel-v1" }], constraints: [] } satisfies GenerationDraft;
  const result = await g.admitDraft(draft);
  expect(await g.admitDraft({ ...draft, entities: [{ ...named, design: "atlas:kestrel-v1" }, { id: "copy", type: "atlas:Courier", reuse: "new", design: "atlas:kestrel-v1" }] })).toEqual(result);
  if (result.kind !== "Admitted") throw new Error("Expected admission");
  expect(result.ir.entities).toEqual([
    { id: "copy", type: "atlas:Courier", reuse: "new", design: "atlas:kestrel-v1" },
    { id: "ship", type: "atlas:Courier", reuse: "bind-compatible", design: "atlas:kestrel-v1", subject: "atlas:kestrel-one" },
  ]);
  await expect(g.admit({ ...draft, entities: [{ ...named, design: "atlas:kestrel-v2" }] })).rejects.toMatchObject({ path: "/entities/0/design" });
  await expect(g.admit({ ...draft, entities: [{ ...named, type: "urban:House" }] })).rejects.toMatchObject({ path: "/entities/0/subject" });
  await expect(g.admit({ ...draft, entities: [{ id: "ship", type: "atlas:Courier", design: "atlas:orbital" }] })).rejects.toMatchObject({ path: "/entities/0/design" });
});
