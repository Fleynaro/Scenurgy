import { expect, it } from "vitest";
import {
  author,
  canonicalJson,
  Catalog,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type { GenerationDraft, SymbolDefinition } from "@scenurgy/contracts";
import {
  capacity,
  density,
  distribution,
  and,
  count,
  defaultTo,
  defineRule,
  ensureExists,
  entity,
  forEach,
  logicSymbols,
  memberOf,
  not,
  or,
  prefer,
  projectRule,
  quantity,
  relation,
  require,
  ruleGuide,
  scope,
  when,
} from "@scenurgy/rule-sdk";
import {
  count as measureCount,
  equality,
  expandConstructiveAlternatives,
  expandConstructiveGoals,
  expandLocalRules,
  ExpressionEvaluator,
  known,
  LogicalSession,
  unknown,
} from "@scenurgy/solver";
import type { ExpandedConstructiveGoals, OperationEvaluator } from "@scenurgy/solver";
import { WorldJournal } from "@scenurgy/world";

const id = (key: string) => parseDurableId(key, "");
const dock = entity("dock", "port:Dock");
const craft = ensureExists("port:rescue", "port:Craft", { owner: dock, via: "port:assign" });
const crew = memberOf(craft, "port:crew", entity("person", "port:Crew"));
const description = {
  id: "port:dispatch",
  name: "Rescue dispatch",
  description: "A ready rescue craft needs two qualified crew members.",
  source: "rules/rescue.rules.ts",
};
const dispatch = defineRule({
  ...description,
  match: dock,
  when: when("port:alert", dock),
  then: [
    craft,
    require("assign", "port:assign", dock, craft),
    require("staffing", "port:equals", count(crew), 2),
    forEach(crew, [require("qualified", "port:licensed", crew)]),
    require("lifeboats", "port:equals", capacity(crew, "lifeboats", "port:capacity"), 4),
    require("crowding", "port:equals", density(crew, 8, "port:density"), 0.25),
    require("training", "port:equals", distribution(
      crew,
      "training",
      "medical",
      "port:share",
    ), 0.5),
    require("reach", "port:within", dock, craft, quantity(300, "cm")),
    defaultTo("facing", "port:faces", craft, dock),
    prefer("speed", { tier: 2, weight: 3 }, "port:rapid", craft),
  ],
});

const west = entity("west", "port:Dock");
const stationed = memberOf(west, "port:assign", entity("stationed", "port:Craft"));
const watch = defineRule({
  id: "port:watch",
  name: "Harbour watch",
  description: "Give a lower-tier preference to craft facing the watch.",
  match: stationed,
  then: [prefer("watch", { tier: 3, weight: 1 }, "port:faces", stationed, west)],
});

const E = { kind: "entity" } as const,
  B = { kind: "boolean" } as const,
  N = { kind: "number" } as const;
const symbols: readonly SymbolDefinition[] = [
  { id: "port:setting", kind: "setting", label: "Harbour" },
  ...["Craft", "Dock", "Crew"].map((type) => ({
    id: "port:" + type,
    kind: "type" as const,
    label: type,
  })),
  { id: "port:Launch", kind: "type", label: "Launch", parents: ["port:Craft"] },
  ...["alert", "licensed", "rapid"].map((name) => ({
    id: "port:" + name,
    kind: "operation" as const,
    label: name,
    signature: { args: [E], result: B },
  })),
  ...["assign", "crew", "faces"].map((name) => ({
    id: "port:" + name,
    kind: "operation" as const,
    label: name,
    signature: { args: [E, E], result: B, relation: { traversal: "direct" as const } },
  })),
  { id: "port:equals", kind: "operation", label: "Equal", signature: { args: [N, N], result: B } },
  {
    id: "port:within",
    kind: "operation",
    label: "Distance",
    signature: { args: [E, E, { kind: "number", dimension: "length" }], result: B },
  },
  {
    id: "port:capacity",
    kind: "operation",
    label: "Capacity",
    signature: { args: [{ kind: "collection" }, { kind: "text" }], result: N },
  },
  {
    id: "port:density",
    kind: "operation",
    label: "Crew per square metre",
    signature: { args: [{ kind: "collection" }, N], result: N },
  },
  {
    id: "port:share",
    kind: "operation",
    label: "Crew qualification share",
    signature: { args: [{ kind: "collection" }, { kind: "text" }, { kind: "text" }], result: N },
  },
  dispatch.symbol,
  watch.symbol,
];

/** @param assigned - Authored suppliers to retain. @param reverse - Flip the authored relation.
 * @param active - Omit the positive trigger for the negative control.
 * @param override - Select an independently authorized hard replacement.
 * @param installed - Program and registration installed together before admission.
 * @param extra - Additional admitted roots and jointly installed demand programs.
 * @returns A public gateway command under a pinned installation. */
async function fixture(
  assigned: readonly string[] = [],
  reverse = false,
  active = true,
  override = false,
  installed = dispatch,
  extra: Partial<Pick<GenerationDraft, "entities" | "constraints">> & {
    readonly rules?: readonly (typeof dispatch)[];
  } = {},
) {
  const packs = [
    {
      namespace: "port",
      version: "1.0.0",
      digest: "a".repeat(64),
      symbols: [
        ...symbols.map((s) => (s.id === dispatch.symbol.id ? installed.symbol : s)),
        ...(extra.rules ?? []).map((program) => program.symbol),
      ],
    },
    { namespace: "logic", version: "1.0.0", digest: "b".repeat(64), symbols: logicSymbols },
  ];
  const catalog = await Catalog.open(packs, packs);
  const world = id("port:world"),
    timeline = id("port:timeline"),
    seed = parseWorldSeed(418);
  const context = { setting: "port:setting", continuity: id("port:story") };
  const space = { frame: id("port:frame"), min: [0, 0, 0], max: [30, 4, 12] } as const;
  const gateway = new GenerationGateway(catalog, {
    world,
    timeline,
    catalogId: catalog.lock,
    context,
    scope: space,
    allowPartial: false,
    seed,
    replaceableEffects: [{ rule: description.id, effect: "facing" }],
  });
  const main = author.ref("west");
  const draft: GenerationDraft = {
    schemaVersion: 1,
    op: "World.Generate",
    world,
    timeline,
    catalog: catalog.lock,
    commandId: "port:launch",
    context,
    scope: { ...space, unit: "m" },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: [
      { id: "west", type: "port:Dock", reuse: "new" },
      ...(extra.entities ?? []),
      ...assigned.map((name) => ({ id: name, type: "port:Launch", reuse: "new" as const })),
    ],
    constraints: [
      ...(active ? [author.require("alert", "port:alert", main)] : []),
      ...(extra.constraints ?? []),
      ...assigned.map((name) =>
        author.require(
          "supply." + name,
          "port:assign",
          ...(reverse ? [author.ref(name), main] : [main, author.ref(name)]),
        ),
      ),
    ],
    ...(override && {
      overrides: [
        {
          id: "urgent",
          rule: description.id,
          effect: "facing",
          selector: { ref: "first" },
          replacement: author.require("turn", "port:rapid", author.ref("first")),
        },
      ],
    }),
  };
  const admission = await gateway.admitDraft(draft);
  if (admission.kind !== "Admitted") throw Error("Missing admitted rescue request");
  const journal = new WorldJournal({
    world,
    timeline,
    seed,
    catalog: catalog.lock,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  });
  const ir = admission.ir;
  const programs = [installed, ...(extra.rules ?? [])].map((program) => program.constructive);
  const prepare = () =>
    expandConstructiveGoals(ir, catalog, programs, {
      genesisTypes: ["port:Launch", "port:Crew"],
    });
  /** @param closure - Solver-issued receipt. @param complete - Whether all crew are known.
   * @param eligible - Whether the second crew member is qualified. @param facing - Whether normal orientation holds.
   * @param rapid - Whether the scoped replacement would hold if its guard fired.
   * @returns Real bounded solver outcome. No journal writes are authorized by a witness. */
  function solve(
    closure: ExpandedConstructiveGoals,
    complete = true,
    eligible = true,
    facing = true,
    rapid = true,
  ) {
    const { head, view } = journal.snapshot();
    const operations = new Map<string, OperationEvaluator>([
      ["port:alert", () => known(true)],
      ["port:assign", () => known(true)],
      [
        "port:crew",
        ([ship, pilot]) =>
          known(ship?.kind === "known" && pilot?.kind === "known" && ship.value !== pilot.value),
      ],
      ["port:equals", equality],
      ["logic:count", measureCount],
      [
        "port:licensed",
        ([person]) => known(eligible || (person?.kind === "known" && person.value === "pilot")),
      ],
      ["port:rapid", () => known(rapid)],
      ["port:faces", () => known(facing)],
      [
        "port:capacity",
        ([members, resource]) =>
          resource?.kind === "known" &&
          resource.value === "lifeboats" &&
          members?.kind === "known" &&
          typeof members.value === "object" &&
          "members" in members.value &&
          members.value.complete
            ? known(members.value.members.length * 2)
            : unknown("Open crew"),
      ],
      [
        "port:density",
        ([members, area]) =>
          area?.kind === "known" &&
          typeof area.value === "number" &&
          members?.kind === "known" &&
          typeof members.value === "object" &&
          "members" in members.value &&
          members.value.complete
            ? known(members.value.members.length / area.value)
            : unknown("Open crew"),
      ],
      [
        "port:share",
        ([members, attribute, bin]) =>
          attribute?.kind === "known" &&
          attribute.value === "training" &&
          bin?.kind === "known" &&
          bin.value === "medical" &&
          members?.kind === "known" &&
          typeof members.value === "object" &&
          "members" in members.value &&
          members.value.complete
            ? known(
                members.value.members.filter((name) => name === "medic").length /
                  members.value.members.length,
              )
            : unknown("Open crew"),
      ],
      ["port:within", () => known(true)],
    ]);
    const session = new LogicalSession(
      closure.ir,
      head,
      view,
      catalog,
      closure.ir.entities.map((role) => ({
        role: role.id,
        existing: [],
        existingComplete: true,
        fresh: [{ id: id("fresh:" + role.id), types: [role.type] }],
        freshComplete: true,
      })),
      {
        catalogRules: {
          catalog: catalog.lock,
          programs: [projectRule(watch, symbols, context)],
          constructive: closure,
          complete: true,
        },
        operations,
        environment: (roles) => ({
          roles,
          shapes: {},
          read: () => unknown("Unobserved"),
          members: (owner, via) => ({
            members:
              owner !== roles.west && via === "port:crew"
                ? ["pilot", "medic"]
                : owner === roles.west && via === "port:assign" && roles.first
                  ? [roles.first]
                  : [],
            complete,
          }),
        }),
      },
    );
    return session.step(2000);
  }
  return { catalog, ir, prepare, solve, journal, programs };
}

it("measures a group on the same derived identity, preserves a weighted preference and tries a scoped default", async () => {
  const { prepare, solve, journal } = await fixture();
  const result = prepare();
  if (result.kind !== "Expanded") throw Error(result.reason);
  const supplied = result.ir.entities.find((role) => role.type === "port:Craft");
  expect(supplied).toBeDefined();
  expect(result.ir.constraints.find((c) => c.strength === "soft")).toMatchObject({
    strength: "soft",
    tier: 2,
    weight: 3,
    expression: { op: "port:rapid", args: [{ ref: supplied?.id }] },
  });
  expect(result.ir.constraints.find((c) => c.strength === "default")).toMatchObject({
    expression: { op: "port:faces" },
  });
  expect(result.ir.constraints.find((c) => c.expression.kind === "quantifier")).toMatchObject({
    expression: { collection: { owner: supplied?.id } },
  });
  const witness = solve(result);
  expect(witness.kind).toBe("Witness");
  expect(witness).toHaveProperty("ranking");
  expect(solve(result, false)).toMatchObject({ kind: "Unresolved" });
  expect(solve(result, true, false)).toMatchObject({ kind: "Refuted" });
  expect(solve(result, true, true, false)).toMatchObject({
    kind: "Witness",
    defaultDefeat: { rule: dispatch.symbol.id, effect: "facing" },
  });
  expect(journal.head().revision).toBe(0);
});

it("tracks both alternative suppliers independently and never borrows a reversed assignment", async () => {
  const { catalog, ir, prepare } = await fixture(["first", "other"]);
  expect(prepare()).toMatchObject({ kind: "Unresolved", reason: "AmbiguousSlot" });
  const branches = expandConstructiveAlternatives(
    ir,
    catalog,
    [dispatch.constructive],
    { genesisTypes: [] },
    3,
  );
  expect(branches.alternatives).toHaveLength(2);
  const selected = branches.alternatives.map((branch) => {
    expect(branch.ir.entities).toEqual(ir.entities);
    const rapid = branch.ir.constraints.find((c) => c.strength === "soft")?.expression;
    if (rapid?.kind !== "call" || rapid.args[0]?.kind !== "role")
      throw Error("Missing selected preference");
    const member = rapid.args[0].ref;
    const each = branch.ir.constraints.find((c) => c.expression.kind === "quantifier")?.expression;
    expect(each).toMatchObject({ collection: { owner: member } });
    return member;
  });
  expect(selected.sort()).toEqual(["first", "other"]);
  const reversed = await fixture(["first"], true);
  const result = expandConstructiveGoals(reversed.ir, reversed.catalog, [dispatch.constructive], {
    genesisTypes: [],
  });
  // A reverse assignment is no proof. A denied fresh role can only be sought among existing entities.
  if (result.kind !== "Expanded") throw Error(result.reason);
  expect(result.ir.entities.find((role) => role.type === "port:Craft")).toMatchObject({
    reuse: "existing-only",
  });
  const idle = await fixture([], false, false);
  expect(idle.prepare()).toMatchObject({ kind: "Expanded", ir: idle.ir });
});

it("applies a scoped replacement to an authored supplier and validates every effect before matching", async () => {
  const { catalog, ir, prepare, solve } = await fixture(["first"], false, true, true);
  const result = prepare();
  if (result.kind !== "Expanded") throw Error(result.reason);
  expect(solve(result, true, true, false)).toMatchObject({
    kind: "Witness",
    ranking: {
      score: {
        tiers: [
          { tier: 2, score: 1 },
          { tier: 3, score: 0 },
        ],
      },
    },
  });
  expect(solve(result, true, true, false)).not.toHaveProperty("defaultDefeat");
  const invalid = {
    ...dispatch.constructive,
    derive:
      dispatch.constructive.derive?.map((c) => (c.id === "speed" ? { ...c, args: [3] } : c)) ?? [],
  };
  expect(() => expandConstructiveGoals(ir, catalog, [invalid], { genesisTypes: [] })).toThrow();
  expect(() =>
    expandConstructiveGoals(ir, catalog, [{ ...dispatch.constructive, derive: [] }], {
      genesisTypes: [],
    }),
  ).toThrow();
  expect(
    expandConstructiveGoals(ir, catalog, [dispatch.constructive], {
      genesisTypes: ["port:Launch", "port:Crew"],
      maxWork: result.work - 1,
    }),
  ).toMatchObject({ kind: "Unresolved", reason: "BudgetExceeded" });
});

it("keeps guarded membership three-valued after JSON round trip and reports all nested dependencies", () => {
  const ship = entity("launch", "port:Launch");
  const person = memberOf(ship, "port:crew", entity("sailor", "port:Crew"));
  const guard = and(
    when("port:alert", ship),
    or(when("port:rapid", ship), not(when("port:licensed", person))),
  );
  const declaration = defineRule({
    ...description,
    match: person,
    when: guard,
    then: [require("crew", "port:licensed", person)],
  });
  const projected = projectRule(declaration, [...symbols, ...logicSymbols], {
    setting: "port:setting",
  });
  expect(JSON.parse(canonicalJson(declaration))).toEqual(declaration);
  expect(Object.isFrozen(projected.derive)).toBe(true);
  expect(ruleGuide([declaration])[description.id]).toMatchObject({
    owners: { launch: "port:Launch" },
    operations: [
      "logic:and",
      "logic:not",
      "logic:or",
      "port:alert",
      "port:crew",
      "port:licensed",
      "port:rapid",
    ],
  });
  const environment = {
    roles: { launch: "A" },
    shapes: {},
    read: () => unknown("Missing"),
    members: () => ({ members: ["X"], complete: true }),
  };
  const ops = new Map<string, OperationEvaluator>([
    ["port:alert", () => known(true)],
    ["port:rapid", () => known(false)],
  ]);
  expect(expandLocalRules([projected], environment, new ExpressionEvaluator(ops))).toMatchObject({
    kind: "Expanded",
    pending: [{ reason: "UnknownGuard" }],
    supports: [],
  });
  ops.set("port:licensed", () => known(false));
  expect(expandLocalRules([projected], environment, new ExpressionEvaluator(ops))).toMatchObject({
    kind: "Expanded",
    pending: [],
    supports: [{ rule: description.id, effect: "crew" }],
  });
  expect(() => ruleGuide([declaration, declaration])).toThrow("Duplicate");
});

it("rejects dangling references, shadowed binders, reversed qualifying edges and malformed effects", () => {
  expect(() =>
    defineRule({ ...description, match: dock, then: [require("missing", "port:rapid", craft)] }),
  ).toThrow("Unbound");
  expect(() =>
    defineRule({
      ...description,
      match: dock,
      then: [craft, require("edge", "port:assign", craft, dock)],
    }),
  ).toThrow("assignment");
  expect(() =>
    defineRule({
      ...description,
      match: memberOf(dock, "port:crew", entity("dock", "port:Crew")),
      then: [require("x", "port:alert", dock)],
    }),
  ).toThrow("distinct");
  expect(() =>
    defineRule({
      ...description,
      match: dock,
      then: [require("a", "port:alert", dock), require("a", "port:rapid", dock)],
    }),
  ).toThrow("duplicate");
  expect(() => prefer("rank", { tier: -1, weight: 2 }, "port:rapid", dock)).toThrow("tier");
  expect(() =>
    defineRule({
      ...description,
      match: scope("port:dispatch"),
      when: when("port:alert", dock),
      then: [craft],
    }),
  ).toThrow("observations");
  expect(() => density(crew, 0, "port:density")).toThrow("area");
  expect(() => capacity(crew, "", "port:capacity")).toThrow("resource");
  expect(() => distribution(crew, "training", "", "port:share")).toThrow("category");
  const supplied = memberOf(dock, "port:assign", entity("boat", "port:Craft"));
  const keeper = ensureExists("port:keeper", "port:Crew", { owner: supplied });
  const nested = defineRule({
    ...description,
    match: relation(supplied),
    then: [keeper, require("staff", "port:crew", supplied, keeper)],
  });
  expect(nested.constructive.slot?.owner).toBe("member");
  expect(nested.constructive.require).toEqual([
    { operation: "port:crew", args: ["member", "slot"] },
  ]);
});

it("creates dependent suppliers in one activation and uses both in hard, preferred and default predicates", async () => {
  const pilot = ensureExists("port:pilot", "port:Crew", {
    owner: craft,
    reuse: "new",
    via: "port:crew",
  });
  const assignment = require("assign", "port:assign", dock, craft);
  const aboard = require("crew", "port:crew", craft, pilot);
  const settings = {
    ...description,
    match: dock,
    when: when("port:alert", dock),
  };
  const effects = [
    assignment,
    aboard,
    defaultTo("facing", "port:faces", pilot, craft),
    prefer("distance", { tier: 2, weight: 1 }, "port:within", craft, pilot, quantity(4, "m")),
  ];
  // The child declaration precedes its parent. Both positive effects also come first.
  const complete = defineRule({ ...settings, then: [...effects, pilot, craft] });
  expect(complete).toEqual(defineRule({ ...settings, then: [craft, pilot, ...effects] }));
  expect(complete.constructive).toMatchObject({
    id: description.id,
    slot: { key: "port:rescue", owner: "owner" },
    additionalSlots: [{ key: "port:pilot", owner: "slot" }],
    require: [
      { operation: "port:assign", args: ["owner", "slot"] },
      { operation: "port:crew", args: ["slot", "slot.2"] },
    ],
  });
  const { prepare, solve, catalog, ir, journal } = await fixture([], false, true, false, complete);
  const result = prepare();
  if (result.kind !== "Expanded") throw Error(result.reason);
  expect(result.ir.entities).toHaveLength(3);
  const ship = result.ir.entities.find((e) => e.type === "port:Craft")?.id;
  const driver = result.ir.entities.find((e) => e.type === "port:Crew")?.id;
  expect(ship).toBeDefined();
  expect(driver).toBeDefined();
  expect(ship).not.toBe(driver);
  const expressions = result.ir.constraints.map((c) => c.expression);
  const args = (op: string) =>
    expressions.filter((t) => t.kind === "call").find((t) => t.op === op)?.args;
  expect(args("port:crew")).toMatchObject([{ ref: ship }, { ref: driver }]);
  expect(args("port:faces")).toMatchObject([{ ref: driver }, { ref: ship }]);
  expect(args("port:within")).toMatchObject([
    { ref: ship },
    { ref: driver },
    { value: { value: 4 } },
  ]);
  expect(solve(result)).toMatchObject({ kind: "Witness" });
  expect(solve(result, true, true, false)).toMatchObject({
    kind: "Witness",
    defaultDefeat: { rule: description.id, effect: "facing" },
  });
  const denied = expandConstructiveGoals(ir, catalog, [complete.constructive], {
    genesisTypes: ["port:Launch"],
  });
  expect(denied).toMatchObject({ kind: "Unresolved", reason: "GenesisDenied" });
  expect(denied).not.toHaveProperty("ir");
  expect(journal.head().revision).toBe(0);
  const next = complete.constructive.additionalSlots?.[0];
  if (!next) throw Error("Expected a dependent supplier");
  expect(() =>
    expandConstructiveGoals(
      ir,
      catalog,
      [{ ...complete.constructive, additionalSlots: [{ ...next, owner: "slot.2" }] }],
      { genesisTypes: [] },
    ),
  ).toThrow("cyclic");
  expect(() => defineRule({ ...settings, then: [pilot] })).toThrow("Unbound");
  const reused = await fixture(["alpha", "beta"], false, true, false, complete);
  const alternatives = expandConstructiveAlternatives(
    reused.ir,
    reused.catalog,
    [complete.constructive],
    { genesisTypes: ["port:Crew"] },
    3,
  );
  expect(alternatives.alternatives).toHaveLength(2);
  const suppliers = alternatives.alternatives.map((branch) => {
    const assigned = branch.ir.constraints
      .map((c) => c.expression)
      .filter((e) => e.kind === "call")
      .find((e) => e.op === "port:crew");
    const selected = assigned?.args[0];
    if (selected?.kind !== "role") throw Error("Missing selected owner");
    const child = branch.ir.entities.find((e) => e.type === "port:Crew")?.id;
    expect(branch.ir.entities).toHaveLength(4);
    expect(branch.ir.constraints.find((c) => c.strength === "default")).toMatchObject({
      expression: { args: [{ ref: child }, { ref: selected.ref }] },
    });
    expect(reused.solve(branch)).toMatchObject({ kind: "Witness" });
    return selected.ref;
  });
  expect(suppliers.sort()).toEqual(["alpha", "beta"]);
});

it("distinguishes an intentional type-only match from a missing, malformed or negated trigger", async () => {
  const declaration = {
    ...description,
    match: dock,
    then: [craft, require("dispatch", "port:assign", dock, craft)],
  };
  const unguarded = defineRule(declaration);
  const idle = await fixture([], false, false, false, unguarded);
  const mandatory = idle.prepare();
  if (mandatory.kind !== "Expanded") throw Error(mandatory.reason);
  expect(mandatory.ir.entities).toHaveLength(2);
  for (const invalid of [null, false, "", 0]) {
    expect(() => {
      Reflect.apply(defineRule, undefined, [{ ...declaration, when: invalid }]);
    }).toThrow("condition");
  }
  expect(() => defineRule({ ...declaration, when: when("port:alert") })).toThrow("positive unary");
  const disabled = await fixture([], false, false, false, dispatch, {
    constraints: [
      author.require("negative", "logic:not", author.call("port:alert", author.ref("west"))),
    ],
  });
  expect(disabled.prepare()).toMatchObject({ kind: "Expanded", ir: disabled.ir });
});

it("keeps overrides dormant whenever the guarded demand is missing or only preferred", async () => {
  for (const constraints of [
    [],
    [
      {
        id: "wish",
        op: "port:alert",
        args: [author.ref("west")],
        strength: "soft" as const,
        tier: 1,
        weight: 2,
      },
    ],
  ]) {
    const { prepare, ir, solve } = await fixture(["first"], false, false, true, dispatch, {
      constraints,
    });
    const result = prepare();
    if (result.kind !== "Expanded") throw Error(result.reason);
    expect(result.ir).toBe(ir);
    expect(solve(result, true, true, false, false)).toMatchObject({ kind: "Witness" });
  }
});

const pilot = ensureExists("port:pilot", "port:Crew", {
  owner: craft,
  via: "port:crew",
});
const voyage = defineRule({
  ...description,
  match: dock,
  when: when("port:alert", dock),
  then: [
    pilot,
    craft,
    require("assign", "port:assign", dock, craft),
    require("aboard", "port:crew", craft, pilot),
    defaultTo("facing", "port:faces", pilot, craft),
    prefer("sight", { tier: 2, weight: 1 }, "port:faces", pilot, craft),
  ],
});

it("reuses the exact dependent edge and respects hard opposition to its default and preference", async () => {
  const captain = author.ref("captain"),
    first = author.ref("first");
  const extra = {
    entities: [{ id: "captain", type: "port:Crew", reuse: "new" as const }],
    constraints: [
      author.require("aboard", "port:crew", first, captain),
      author.require("pinned", "logic:not", author.call("port:faces", captain, first)),
    ],
  };
  // The authored default target is the second slot. An exception on the first must not capture it.
  const assigned = await fixture(["first"], false, true, true, voyage, extra);
  const result = assigned.prepare();
  if (result.kind !== "Expanded") throw Error(result.reason);
  expect(result.ir.entities).toEqual(assigned.ir.entities);
  expect(result.ir.constraints).toHaveLength(assigned.ir.constraints.length + 2);
  for (const effect of result.ir.constraints.filter((c) => c.strength !== "hard")) {
    expect(effect.expression).toMatchObject({
      op: "port:faces",
      args: [{ ref: "captain" }, { ref: "first" }],
    });
  }
  expect(assigned.solve(result, true, true, false, false)).toMatchObject({
    kind: "Witness",
    defaultDefeat: { rule: description.id, effect: "facing" },
    ranking: {
      score: {
        tiers: [
          { tier: 2, score: 0 },
          { tier: 3, score: 0 },
        ],
      },
    },
  });
  expect(assigned.solve(result)).toMatchObject({ kind: "Refuted" });
  // Now only the dependent edge is supplied. Branch search can select its original
  // ship, but must never transfer that edge to a newly supplied ship.
  const partial = await fixture([], false, true, false, voyage, {
    ...extra,
    entities: [...extra.entities, { id: "first", type: "port:Launch", reuse: "new" }],
  });
  const branches = expandConstructiveAlternatives(
    partial.ir,
    partial.catalog,
    partial.programs,
    {
      genesisTypes: ["port:Launch", "port:Crew"],
    },
    5,
  );
  expect(branches.reason).toBeUndefined();
  expect(branches.alternatives).toHaveLength(3);
  const shared = branches.alternatives.find((b) => b.ir.entities.length === 3);
  if (!shared) throw Error("Missing branch with both supplied roles");
  expect(shared.ir.constraints).toHaveLength(partial.ir.constraints.length + 3);
  expect(shared.ir.constraints.find((c) => c.strength === "default")?.expression).toMatchObject({
    args: [{ ref: "captain" }, { ref: "first" }],
  });
  for (const branch of branches.alternatives) {
    const orientation = branch.ir.constraints.find((c) => c.strength === "default")?.expression;
    if (orientation?.kind !== "call") throw Error("Missing paired default");
    const [driver, ship] = orientation.args;
    expect(
      branch.ir.constraints.some(
        ({ expression }) =>
          expression.kind === "call" &&
          expression.op === "port:crew" &&
          canonicalJson(expression.args) === canonicalJson([ship, driver]),
      ),
    ).toBe(true);
  }
});

it("propagates only positive obligations in either rule order and reports active recursive demands", async () => {
  const captain = entity("captain", "port:Crew");
  const enrollment = (id: string) =>
    defineRule({
      ...description,
      id,
      match: captain,
      when: when("port:licensed", captain),
      then: [require("ready", "port:rapid", captain)],
    });
  const recursion = defineRule({
    ...description,
    id: "port:review",
    match: captain,
    when: when("port:rapid", captain),
    then: [require("review", "port:licensed", captain)],
  });
  for (const strength of ["hard", "soft", "default"] as const) {
    const predicate = when("port:licensed", pilot);
    const activation = defineRule({
      ...description,
      match: dock,
      when: when("port:alert", dock),
      then: [
        craft,
        pilot,
        require("assign", "port:assign", dock, craft),
        require("crew", "port:crew", craft, pilot),
        strength === "hard"
          ? require("certify", predicate)
          : strength === "soft"
            ? prefer("certify", { tier: 1, weight: 2 }, predicate)
            : defaultTo("certify", predicate),
      ],
    });
    for (const id of ["port:boarding", "port:zBoarding"]) {
      const subsequent = enrollment(id);
      const { catalog, ir, prepare, programs } = await fixture([], false, true, false, activation, {
        rules: [subsequent],
      });
      const result = prepare();
      if (result.kind !== "Expanded") throw Error(result.reason);
      expect(
        expandConstructiveGoals(ir, catalog, [...programs].reverse(), {
          genesisTypes: ["port:Launch", "port:Crew"],
        }),
      ).toEqual(result);
      expect(
        result.ir.constraints.some(
          ({ expression }) => expression.kind === "call" && expression.op === "port:rapid",
        ),
      ).toBe(strength === "hard");
    }
    const cyclic = await fixture([], false, true, false, activation, {
      rules: [enrollment("port:boarding"), recursion],
    });
    if (strength === "hard") {
      expect(cyclic.prepare()).toMatchObject({ kind: "Unresolved", reason: "UnsupportedCycle" });
      expect(cyclic.prepare()).not.toHaveProperty("ir");
    } else expect(cyclic.prepare()).toMatchObject({ kind: "Expanded" });
  }
});
