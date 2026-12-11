import { expect, it, vi } from "vitest";
import {
  author,
  Catalog,
  canonicalHash,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type {
  GenerationAuthority,
  GenerationDraft,
  GenerationIR,
  RuleOverrideDraft,
} from "@scenurgy/contracts";
import { equality, known, LogicalSession, unknown } from "@scenurgy/solver";
import type { LogicalObservation, LogicalReadPort, RoleScope } from "@scenurgy/solver";
import { WorldJournal } from "@scenurgy/world";

/** @param value - Fixture ID spelling. @returns Durable ID shared by the writer and read adapter. */
const id = (value: string) => parseDurableId(value, "");

/** @returns Committed fixture, pinned rule program and role scopes for deterministic backtracking. */
async function fixture() {
  const pin = { namespace: "fixture", version: "1.0.0", digest: "a".repeat(64) };
  const catalog = await Catalog.open(
    [pin],
    [
      {
        ...pin,
        symbols: [
          { id: "fixture:setting", kind: "setting", label: "Setting" },
          { id: "fixture:Room", kind: "type", label: "Room" },
          { id: "fixture:Seat", kind: "type", label: "Seat" },
          {
            id: "fixture:orientation",
            kind: "property",
            label: "Facing",
            property: {
              appliesTo: ["fixture:Seat"],
              owner: "specialist",
              domain: { kind: "text" },
            },
          },
          {
            id: "fixture:safe",
            kind: "property",
            label: "Support",
            property: {
              appliesTo: ["fixture:Seat"],
              owner: "specialist",
              domain: { kind: "boolean" },
            },
          },
          {
            id: "fixture:contains",
            kind: "operation",
            label: "Contains",
            signature: {
              args: [{ kind: "entity" }, { kind: "entity" }],
              result: { kind: "boolean" },
              relation: { traversal: "direct" },
            },
          },
          {
            id: "fixture:eqText",
            kind: "operation",
            label: "Text equality",
            signature: {
              args: [{ kind: "text" }, { kind: "text" }],
              result: { kind: "boolean" },
            },
          },
          {
            id: "fixture:eqBool",
            kind: "operation",
            label: "Boolean equality",
            signature: {
              args: [{ kind: "boolean" }, { kind: "boolean" }],
              result: { kind: "boolean" },
            },
          },
          {
            id: "fixture:orientationRule",
            kind: "rule",
            label: "Room facing policy",
            effects: [
              { id: "facing", strength: "hard", replaceable: true },
              { id: "support", strength: "invariant", replaceable: false },
            ],
          },
        ],
      },
    ],
  );
  const world = id("world:one"),
    timeline = id("timeline:one"),
    continuity = id("story:one");
  const room = id("room:one"),
    normal = id("seat:a"),
    alternate = id("seat:b");
  const seed = parseWorldSeed(8);
  const journal = new WorldJournal({
    world,
    timeline,
    seed,
    catalog: catalog.lock,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  });
  const edges = [normal, alternate].map((to) => ({ from: room, relation: "fixture:contains", to }));
  const selector = { owner: room, relation: "fixture:contains", direction: "out" } as const;
  const begin = journal.begin(
    { world, timeline, catalog: catalog.lock, commandId: id("cmd:genesis"), hash: "a".repeat(64) },
    {
      world,
      timeline,
      continuity,
      genesisTypes: ["fixture:Room", "fixture:Seat"],
      subjectGenesis: [],
      roles: [],
      destroyIds: [],
      relationWrites: edges,
      closeScopes: [selector],
    },
  );
  if (begin.kind !== "Attempt") throw new Error("Expected fixture write attempt");
  journal.commit(
    await journal.prepare(
      begin.attempt,
      {
        bindings: {},
        events: [
          { kind: "Entity.Genesis", entity: { id: room, types: ["fixture:Room"] } },
          ...[normal, alternate].map((seat) => ({
            kind: "Entity.Genesis" as const,
            entity: { id: seat, types: ["fixture:Seat"] },
          })),
          ...edges.map((edge) => ({ kind: "Relation.Add" as const, edge })),
          {
            kind: "Scope.Close",
            evidence: { scope: selector, witness: await canonicalHash(edges) },
          },
        ],
      },
      (candidate) =>
        candidate.after.relations(room, selector.relation, "out", undefined, 10).length === 2,
    ),
  );
  const { head, view } = journal.snapshot();
  const authority: GenerationAuthority = {
    world,
    timeline,
    catalogId: catalog.lock,
    seed,
    allowPartial: false,
    context: { setting: "fixture:setting", continuity },
    scope: { frame: id("frame:one"), min: [0, 0, 0], max: [5, 4, 5] },
    allowLocalRules: true,
    replaceableEffects: [{ rule: "fixture:orientationRule", effect: "facing" }],
  };
  const gateway = new GenerationGateway(catalog, authority);
  const draft: GenerationDraft = {
    schemaVersion: 1,
    op: "World.Generate",
    commandId: "cmd:layout",
    world,
    timeline,
    catalog: catalog.lock,
    context: authority.context,
    scope: { ...authority.scope, unit: "m" },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: [
      { id: "layout", type: "fixture:Room", reuse: "existing-only" },
      { id: "focus", type: "fixture:Seat", reuse: "existing-only" },
    ],
    constraints: [],
  };
  /** @param candidate - Trusted test draft through the same admission boundary as JSON. @returns Frozen logical request. */
  async function admit(candidate: GenerationDraft): Promise<GenerationIR> {
    const result = await gateway.admitDraft(candidate);
    if (result.kind !== "Admitted") throw new Error("Expected admitted generation request");
    return result.ir;
  }
  // Compile the pack's bounded rule through the authoring schema. Give that
  // detached program its qualified registry ID before installing the projection.
  const compiled = await admit({
    ...draft,
    rules: [
      {
        id: "local:orientationRule",
        match: {
          type: "fixture:Seat",
          as: "seat",
          within: { ref: "layout" },
          via: selector.relation,
        },
        derive: [
          author.require(
            "facing",
            "fixture:eqText",
            author.variable("seat", ["fixture:orientation"]),
            "front",
          ),
          author.require(
            "support",
            "fixture:eqBool",
            author.variable("seat", ["fixture:safe"]),
            true,
          ),
        ],
      },
    ],
  });
  const original = compiled.rules[0];
  if (original === undefined) throw new Error("Expected catalog rule program");
  const programs = [{ ...original, id: "fixture:orientationRule" }];
  const scopes: readonly RoleScope[] = [
    { role: "layout", existing: [room], existingComplete: true, fresh: [], freshComplete: true },
    {
      role: "focus",
      existing: [normal, alternate],
      existingComplete: true,
      fresh: [],
      freshComplete: true,
    },
  ];
  /** @param unsafe - Seat where an independent fixture observation refutes support. @returns Fixed pinned read port. */
  function port(unsafe?: string): LogicalReadPort {
    return {
      catalogRules: { catalog: catalog.lock, complete: true, programs },
      operations: new Map([
        ["fixture:eqText", equality],
        ["fixture:eqBool", equality],
      ]),
      environment: (roles) => ({
        roles,
        shapes: {},
        members: (owner, via) => ({
          members:
            owner === room
              ? view.relations(room, via, "out", undefined, 5).map((edge) => edge.to)
              : [],
          complete: owner === room && view.completeness(selector).kind === "closed",
        }),
        read: (entity, path) => {
          if (path[0] === "fixture:orientation")
            return known(entity === alternate ? "side" : "front");
          if (path[0] === "fixture:safe") return known(entity !== unsafe);
          return unknown("MissingFixtureData");
        },
      }),
    };
  }
  return { journal, catalog, head, view, scopes, port, draft, admit, alternate };
}

/** @param role - Scoped selector. @param direction - Expected facing. @returns An authorized replacement draft. */
function override(role: string, direction: string): RuleOverrideDraft {
  return {
    id: `face-${role}`,
    rule: "fixture:orientationRule",
    effect: "facing",
    selector: { ref: role },
    replacement: author.require(
      `target-${role}`,
      "fixture:eqText",
      author.ref(role, ["fixture:orientation"]),
      direction,
    ),
  };
}

it("rebuilds a hard replacement per actual match and preserves the unmodified invariant", async () => {
  const { catalog, head, view, scopes, port, draft, admit, alternate, journal } = await fixture();
  const intent = await admit({ ...draft, overrides: [override("focus", "side")] });
  const finish = vi.fn<LogicalObservation["finish"]>();
  const session = new LogicalSession(
    intent,
    head,
    view,
    catalog,
    scopes,
    port(),
    undefined,
    undefined,
    {
      instrumentation: { start: () => ({ finish }) },
    },
  );
  let result = session.step(1);
  // The lexically first seat cannot satisfy the replacement and its branch
  // is abandoned. The second branch has to restore the original rule for A.
  for (let slice = 0; result.kind === "Running" && slice < 50; slice++) result = session.step(1);
  expect(result).toMatchObject({ kind: "Witness", assignment: { focus: alternate } });
  const cold = new LogicalSession(intent, head, view, catalog, scopes, port()).step(100);
  expect(cold).toEqual(result);
  const telemetry = finish.mock.calls.find(([, outcome]) => outcome === "Witness")?.[2];
  expect(telemetry?.["scenurgy.solver.overridden_effects"]).toBe(2);
  expect(telemetry?.["scenurgy.solver.override_checks"]).toBeGreaterThan(0);
  const unsafe = new LogicalSession(intent, head, view, catalog, scopes, port(alternate)).step(100);
  if (unsafe.kind !== "Refuted") throw new Error("Expected invariant refutation");
  expect(unsafe.constraints).toContain("catalog/fixture:orientationRule/support");
  const unmodified = await admit(draft);
  expect(
    new LogicalSession(unmodified, head, view, catalog, scopes, port()).step(100),
  ).toMatchObject({
    kind: "Refuted",
    constraints: ["catalog/fixture:orientationRule/facing"],
  });
  expect(journal.snapshot()).toEqual({ head, view });
  await expect(
    admit({ ...draft, overrides: [{ ...override("focus", "side"), effect: "support" }] }),
  ).rejects.toMatchObject({ path: "/overrides/0/effect" });
});

it("intersects replacements on aliased roles and preserves unknown when programs or matching budget are missing", async () => {
  const { catalog, head, view, scopes, port, draft, admit, alternate } = await fixture();
  const focus = override("focus", "side");
  const alias = override("alias", "front");
  const aliased = await admit({
    ...draft,
    entities: [
      ...draft.entities,
      { id: "alias", type: "fixture:Seat", reuse: "existing-only", worldRef: alternate },
    ],
    overrides: [focus, alias],
  });
  const pinned = scopes.map((scope) =>
    scope.role === "focus" ? { ...scope, existing: [alternate] } : scope,
  );
  expect(
    new LogicalSession(
      aliased,
      head,
      view,
      catalog,
      [
        ...pinned,
        {
          role: "alias",
          existing: [alternate],
          existingComplete: true,
          fresh: [],
          freshComplete: true,
        },
      ],
      port(),
    ).step(100),
  ).toMatchObject({
    kind: "Refuted",
    constraints: ["catalog/fixture:orientationRule/facing@face-alias"],
  });
  const intent = await admit({ ...draft, overrides: [focus] });
  const { catalogRules, ...missing } = port();
  expect(catalogRules).toBeDefined();
  expect(new LogicalSession(intent, head, view, catalog, scopes, missing).step(100)).toMatchObject({
    kind: "Unresolved",
    reasons: ["CatalogRuleProjectionIncomplete"],
  });
  // Omitting both the director exception and the installed program cannot
  // make the catalog's advertised hard and invariant effects disappear.
  const plain = await admit(draft);
  expect(new LogicalSession(plain, head, view, catalog, scopes, missing).step(100)).toMatchObject({
    kind: "Unresolved",
    reasons: ["CatalogRuleProjectionIncomplete"],
  });
  const budget = new LogicalSession(
    intent,
    head,
    view,
    catalog,
    scopes,
    port(),
    undefined,
    undefined,
    { maxOverrideChecks: 0 },
  ).step(100);
  if (budget.kind !== "Unresolved") throw new Error("Expected inconclusive override budget result");
  expect(budget.reasons).toContain("CheckReason:OverrideBudget");
});
