import { expect, it } from "vitest";
import {
  author,
  Catalog,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type {
  ConstraintDraft,
  GenerationDraft,
  GenerationIR,
  RoleDraft,
  SymbolDefinition,
} from "@scenurgy/contracts";
import {
  expandConstructiveAlternatives,
  expandConstructiveGoals,
  known,
  LogicalSession,
  unknown,
} from "@scenurgy/solver";
import type {
  ConstructiveExpansion,
  ConstructiveOptions,
  ConstructiveRule,
  ExpandedConstructiveGoals,
  OperationEvaluator,
} from "@scenurgy/solver";
import { WorldJournal } from "@scenurgy/world";

const v = (id: string) => parseDurableId(id, "");
const E = { kind: "entity" } as const,
  B = { kind: "boolean" } as const;
const eq = (root: string) => author.require(root, "spec:equipped", author.ref("place"));
const assign = (id: string, owner: string, member: string) =>
  author.require(id, "spec:assigned", author.ref(owner), author.ref(member));
const furnish: ConstructiveRule = {
  id: "spec:furnish",
  match: { kind: "role", type: "spec:Surface", operation: "spec:equipped" },
  slot: {
    key: "spec:seatAt",
    owner: "owner",
    type: "spec:Seat",
    reuse: "new",
    satisfiedBy: { operation: "spec:assigned", ownerArgument: 0 },
  },
  require: [{ operation: "spec:assigned", args: ["owner", "slot"] }],
};
const independent: ConstructiveRule = {
  ...furnish,
  id: "spec:accessible",
  match: { kind: "role", type: "spec:Surface", operation: "spec:accessibleUse" },
};
const access: ConstructiveRule = {
  id: "spec:access",
  match: {
    kind: "relation",
    operation: "spec:assigned",
    ownerType: "spec:Surface",
    memberType: "spec:Seat",
  },
  slot: {
    key: "spec:clearanceAt",
    owner: "member",
    type: "spec:Clearance",
    reuse: "bind-compatible",
  },
  require: [{ operation: "spec:clears", args: ["member", "slot"] }],
};
const measure: ConstructiveRule = {
  id: "spec:measure",
  match: { kind: "role", type: "spec:Clearance" },
  require: [{ operation: "spec:measured", args: ["owner"] }],
};
const rules = [furnish, independent, access, measure];
const terms = (ir: GenerationIR) =>
  ir.constraints
    .map((c) => c.expression)
    .filter((t) => t.kind === "call")
    .map((t) => [t.op, ...t.args.map((a) => (a.kind === "role" ? a.ref : null))]);
const grants: ConstructiveOptions = { genesisTypes: ["spec:Bench", "spec:Clearance"] };
const root: RoleDraft = { id: "place", type: "spec:Desk", reuse: "new" };
const other: ConstraintDraft = author.require(
  "otherSource",
  "spec:accessibleUse",
  author.ref("place"),
);

/** Build through the production catalog and gateway. Candidate scopes and observations stay independent. */
async function fixture(
  programs: readonly ConstructiveRule[] = rules,
  extra: readonly SymbolDefinition[] = [],
) {
  const symbols: SymbolDefinition[] = [
    ...extra,
    { id: "spec:setting", kind: "setting", label: "Fixture" },
    ...["Surface", "Seat", "Clearance", "Desk", "Bench"].map((type) => ({
      id: "spec:" + type,
      kind: "type" as const,
      label: type,
      ...(type === "Desk" && { parents: ["spec:Surface"] }),
      ...(type === "Bench" && { parents: ["spec:Seat"] }),
    })),
    ...["equipped", "accessibleUse", "measured"].map((op) => ({
      id: "spec:" + op,
      kind: "operation" as const,
      label: op,
      signature: { args: [E], result: B },
    })),
    ...["assigned", "clears"].map((op) => ({
      id: "spec:" + op,
      kind: "operation" as const,
      label: op,
      signature: { args: [E, E], result: B, relation: { traversal: "direct" as const } },
    })),
    {
      id: "spec:pair",
      kind: "operation",
      label: "Observed pair",
      signature: { args: [E, E], result: B },
    },
    ...[...new Set(programs.map((r) => r.id))].map((id) => ({
      id,
      kind: "rule" as const,
      label: id,
      effects: [{ id: "construct", strength: "invariant" as const, replaceable: false }],
    })),
  ];
  const pin = { namespace: "spec", version: "1.0.0", digest: "a".repeat(64) };
  const catalog = await Catalog.open([pin], [{ ...pin, symbols }]);
  const world = v("world"),
    timeline = v("timeline"),
    seed = parseWorldSeed("3", "");
  const journal = new WorldJournal({
    world,
    timeline,
    catalog: catalog.lock,
    seed,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  });
  const context = { setting: "spec:setting", continuity: v("story") },
    scope = { frame: v("room"), min: [0, 0, 0], max: [5, 5, 4] } as const;
  const gateway = new GenerationGateway(catalog, {
    world,
    timeline,
    seed,
    catalogId: catalog.lock,
    context,
    scope,
    allowPartial: false,
  });
  async function admit(
    entities: readonly RoleDraft[] = [root],
    constraints: readonly ConstraintDraft[] = [eq("root")],
  ) {
    const draft: GenerationDraft = {
      schemaVersion: 1,
      op: "World.Generate",
      commandId: "goal:example",
      world,
      timeline,
      catalog: catalog.lock,
      context,
      scope: { ...scope, unit: "m" },
      commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
      entities,
      constraints,
    };
    const result = await gateway.admitDraft(draft);
    if (result.kind !== "Admitted") throw Error("Admission expected");
    return result.ir;
  }
  return { catalog, admit, journal };
}
function expanded(result: ConstructiveExpansion) {
  if (result.kind !== "Expanded") throw Error(result.reason);
  return result;
}

it("closes typed roles and relations through three stages and preserves independent supports on a rebuild", async () => {
  const { catalog, admit } = await fixture();
  const roots = [eq("repeated"), eq("root"), other];
  const initial = await admit([root], roots);
  const result = expanded(expandConstructiveGoals(initial, catalog, rules, grants));
  expect(result.ir.entities).toHaveLength(3);
  const seat = result.ir.entities.find((r) => r.type === "spec:Seat"),
    clearance = result.ir.entities.find((r) => r.type === "spec:Clearance");
  expect(terms(result.ir)).toEqual(
    expect.arrayContaining([
      ["spec:assigned", "place", seat?.id],
      ["spec:clears", seat?.id, clearance?.id],
      ["spec:measured", clearance?.id],
    ]),
  );
  const seatNode = result.provenance.find((n) => n.kind === "role" && n.id === seat?.id);
  expect(seatNode?.supports.map((s) => s.rule)).toEqual(["spec:accessible", "spec:furnish"]);
  expect(result.provenance.find((n) => n.id === "repeated")?.roots).toEqual(["repeated", "root"]);
  const clearanceGoal = result.provenance.find((n) => n.kind === "role" && n.id === clearance?.id);
  expect(clearanceGoal?.supports).toEqual([
    {
      rule: access.id,
      source: {
        kind: "constraint",
        id: result.ir.constraints.find(
          (c) => c.expression.kind === "call" && c.expression.op === "spec:assigned",
        )?.id,
      },
    },
  ]);
  expect(
    expandConstructiveGoals(
      await admit([root], [...roots].reverse()),
      catalog,
      [...rules].reverse(),
      grants,
    ),
  ).toEqual(result);
  const rebuilt = expanded(
    expandConstructiveGoals(await admit([root], [other]), catalog, rules, grants),
  );
  expect(rebuilt.ir.entities).toEqual(result.ir.entities);
  expect(rebuilt.provenance.find((n) => n.id === seat?.id)?.supports.map((s) => s.rule)).toEqual([
    "spec:accessible",
  ]);
  expect(initial.entities).toEqual([root]);
  expect(initial.constraints).toHaveLength(3);
});

it("respects type and positive hard-root guards, direct orientation and independent owner slots", async () => {
  const { catalog, admit } = await fixture();
  const roles = [root, { ...root, id: "sibling" }, { id: "unrelated", type: "spec:Bench" }];
  const result = expanded(
    expandConstructiveGoals(
      await admit(roles, [
        eq("root"),
        author.require("second", "spec:equipped", author.ref("sibling")),
        author.require("wrongType", "spec:equipped", author.ref("unrelated")),
        assign("wrongDirection", "unrelated", "place"),
      ]),
      catalog,
      rules,
      grants,
    ),
  );
  const assigned = terms(result.ir).filter((t) => t[0] === "spec:assigned");
  expect(assigned).toHaveLength(3);
  expect(new Set(assigned.map((x) => x[2])).size).toBe(3);
  const soft = await admit([root], [{ ...eq("root"), strength: "soft", tier: 1, weight: 5 }]);
  expect(expanded(expandConstructiveGoals(soft, catalog, rules, grants)).ir).toBe(soft);
  const bare = await admit([root], []);
  expect(expanded(expandConstructiveGoals(bare, catalog, rules, grants)).ir).toBe(bare);
});

it("reuses a pinned compatible explicit assignment, refuses ambiguous choices and respects fresh authority", async () => {
  const { catalog, admit } = await fixture([furnish]);
  const seat = {
    id: "myBench",
    type: "spec:Bench",
    reuse: "existing-only",
    worldRef: "bench:unique",
  } as const;
  const roles = [root, seat];
  const ir = await admit(roles, [eq("root"), assign("selected", "place", "myBench")]);
  const covered = expanded(expandConstructiveGoals(ir, catalog, [furnish], { genesisTypes: [] }));
  expect(covered.ir).toBe(ir);
  const wrong = await admit(roles, [eq("root"), assign("wrong", "myBench", "place")]);
  expect(
    expandConstructiveGoals(wrong, catalog, [furnish], { genesisTypes: ["spec:Desk"] }),
  ).toMatchObject({ kind: "Unresolved", reason: "GenesisDenied" });
  const ambiguous = await admit(
    [...roles, { id: "second", type: "spec:Seat" }],
    [eq("root"), assign("a", "place", "myBench"), assign("b", "place", "second")],
  );
  const several = expanded(
    expandConstructiveGoals(ambiguous, catalog, [furnish], { genesisTypes: [] }),
  );
  expect(several.ir).toBe(ambiguous);
  expect(
    several.provenance
      .find((n) => n.id === "root")
      ?.authoredBindings?.map((b) => [b.role, b.edge.id]),
  ).toEqual([
    ["myBench", "a"],
    ["second", "b"],
  ]);
  const choose: ConstructiveRule = {
    ...furnish,
    require: [...(furnish.require ?? []), { operation: "spec:measured", args: ["slot"] }],
  };
  expect(expandConstructiveGoals(ambiguous, catalog, [choose], grants)).toMatchObject({
    kind: "Unresolved",
    reason: "AmbiguousSlot",
  });
  if (!furnish.slot) throw Error("Fixture slot expected");
  const mixed = { ...furnish, slot: { ...furnish.slot, reuse: "bind-compatible" as const } };
  const fresh = await admit();
  expect(
    expanded(
      expandConstructiveGoals(fresh, catalog, [mixed], { genesisTypes: [] }),
    ).ir.entities.find((r) => r.type === "spec:Seat")?.reuse,
  ).toBe("existing-only");
});

it("keeps colliding request names distinct from generated identities and charges the exact work boundary", async () => {
  const { catalog, admit } = await fixture([furnish]);
  const first = expanded(expandConstructiveGoals(await admit(), catalog, [furnish], grants));
  const seat = first.ir.entities.find((r) => r.type === "spec:Seat"),
    edge = first.ir.constraints.find(
      (c) => c.expression.kind === "call" && c.expression.op === "spec:assigned",
    );
  if (!seat || !edge) throw Error("Expected derived roots");
  const ir = await admit(
    [root, { id: seat.id, type: "spec:Clearance" }],
    [eq("root"), author.require(edge.id, "spec:measured", author.ref(seat.id))],
  );
  const result = expanded(expandConstructiveGoals(ir, catalog, [furnish], grants));
  expect(result.ir.entities).toHaveLength(3);
  expect(result.ir.constraints).toHaveLength(3);
  expect(result.ir.entities.find((r) => r.type === "spec:Seat")?.id).not.toBe(seat.id);
  expect(
    result.ir.constraints.find(
      (c) => c.expression.kind === "call" && c.expression.op === "spec:assigned",
    )?.id,
  ).not.toBe(edge.id);
  expect(
    expandConstructiveGoals(ir, catalog, [furnish], { ...grants, maxWork: result.work }),
  ).toEqual(result);
  expect(
    expandConstructiveGoals(ir, catalog, [furnish], { ...grants, maxWork: result.work - 1 }),
  ).toEqual({ kind: "Unresolved", reason: "BudgetExceeded", work: result.work - 1 });
  expect(expandConstructiveGoals(ir, catalog, [furnish], { ...grants, maxRoles: 2 })).toMatchObject(
    { kind: "Unresolved", reason: "BudgetExceeded" },
  );
  expect(
    expandConstructiveGoals(ir, catalog, [furnish], { ...grants, signal: AbortSignal.abort() }),
  ).toEqual({ kind: "Unresolved", reason: "Cancelled", work: 0 });
});

it("resolves a real short-name hash collision without sharing another owner's seat or assignment", async () => {
  const { catalog, admit } = await fixture([furnish]);
  // Both full (owner, spec:seatAt) keys fold to 4031603226 in the pinned local name codec.
  const names = ["deskA0LjYfWIAD", "deskBADLwyifhA"];
  const ir = await admit(
    names.map((id) => ({ ...root, id })),
    names.map((id, i) => author.require("place" + String(i), "spec:equipped", author.ref(id))),
  );
  const result = expanded(expandConstructiveGoals(ir, catalog, [furnish], grants));
  const edges = terms(result.ir).filter((t) => t[0] === "spec:assigned");
  expect(edges.map((t) => t[1]).sort()).toEqual(names);
  expect(new Set(edges.map((t) => t[2])).size).toBe(2);
  expect(result.ir.entities.filter((role) => role.type === "spec:Seat")).toHaveLength(2);
  const generatedEdge = result.ir.constraints.find(
    (c) => c.expression.kind === "call" && c.expression.op === "spec:assigned",
  );
  if (!generatedEdge) throw Error("Missing generated assignment");
  // Reserve the same constraint ID independently, keeping both operand IDs fixed.
  const shadow = author.require(generatedEdge.id, "spec:measured", author.ref(names[0] ?? ""));
  const repeated = await admit(
    names.map((id) => ({ ...root, id })),
    [
      ...names.map((id, i) => author.require("place" + String(i), "spec:equipped", author.ref(id))),
      shadow,
    ],
  );
  const again = expanded(expandConstructiveGoals(repeated, catalog, [furnish], grants));
  expect(again.ir.constraints.find((c) => c.id === generatedEdge.id)?.expression).toMatchObject({
    op: "spec:measured",
  });
  expect(terms(again.ir).filter((t) => t[0] === "spec:assigned")).toEqual(
    expect.arrayContaining(edges),
  );
});

it("bounds increasing constructive chains on the same catalog and yields all intermediate requirements", async () => {
  const steps = Array.from({ length: 17 }, (_, i) => "spec:step" + String(i));
  const chain: ConstructiveRule[] = steps.slice(1).map((op, i) => ({
    id: "spec:derive" + String(i),
    match: { kind: "role", type: "spec:Surface", operation: steps[i] ?? "" },
    slot: { key: "spec:nextSite", owner: "owner", type: "spec:Surface", reuse: "existing-only" },
    require: [{ operation: op, args: ["slot"] }],
  }));
  const { catalog, admit } = await fixture(
    chain,
    steps.map((id) => ({ id, label: id, kind: "operation", signature: { args: [E], result: B } })),
  );
  const ir = await admit([root], [author.require("open", steps[0] ?? "", author.ref(root.id))]);
  for (const length of [0, 1, 4, 8, 16]) {
    const program = chain.slice(0, length);
    const success = expanded(
      expandConstructiveGoals(ir, catalog, program, { genesisTypes: [], maxRoles: 1 + length }),
    );
    expect(success.ir.entities).toHaveLength(1 + length);
    expect(success.ir.constraints).toHaveLength(1 + length);
    expect(success.provenance.filter((n) => n.supports.length)).toHaveLength(2 * length);
    const over = expandConstructiveGoals(ir, catalog, program, {
      genesisTypes: [],
      maxWork: success.work - 1,
    });
    expect(over).toEqual({ kind: "Unresolved", reason: "BudgetExceeded", work: success.work - 1 });
  }
});

it("classifies active generative and positive cycles without leaking a partial graph", async () => {
  const recursive: ConstructiveRule = {
    id: "spec:recur",
    match: { kind: "role", type: "spec:Surface" },
    slot: { key: "spec:child", owner: "owner", type: "spec:Surface", reuse: "existing-only" },
  };
  const a: ConstructiveRule = {
    id: "spec:a",
    match: { kind: "role", type: "spec:Surface", operation: "spec:equipped" },
    require: [{ operation: "spec:accessibleUse", args: ["owner"] }],
  };
  const b: ConstructiveRule = {
    id: "spec:b",
    match: { kind: "role", type: "spec:Surface", operation: "spec:accessibleUse" },
    require: [{ operation: "spec:equipped", args: ["owner"] }],
  };
  const { catalog, admit } = await fixture([recursive, a, b]);
  const ir = await admit();
  for (const program of [[recursive], [a, b]]) {
    const result = expandConstructiveGoals(ir, catalog, program, grants);
    expect(result).toMatchObject({ kind: "Unresolved", reason: "UnsupportedCycle" });
    expect(result).not.toHaveProperty("ir");
  }
});

it("rejects unbound, unregistered and non-direct pack programs at their typed boundary", async () => {
  const { catalog, admit } = await fixture();
  const ir = await admit();
  for (const program of [
    [furnish, furnish],
    [
      {
        ...furnish,
        match: {
          kind: "relation",
          operation: "spec:pair",
          ownerType: "spec:Desk",
          memberType: "spec:Bench",
        },
      },
    ],
    [{ ...furnish, match: { kind: "role", type: "spec:Desk", operation: "spec:missing" } }],
    [{ ...furnish, slot: undefined, require: [{ operation: "spec:measured", args: ["member"] }] }],
    [furnish, { ...independent, slot: { ...furnish.slot, type: "spec:Clearance" } }],
  ])
    expect(() =>
      expandConstructiveGoals(ir, catalog, program as readonly ConstructiveRule[], grants),
    ).toThrow();
});

it("runs all derived predicates in a real logical session, with missing evidence and receipt tampering kept distinct", async () => {
  const { catalog, admit, journal } = await fixture([furnish]);
  const ir = await admit();
  const closure = expanded(expandConstructiveGoals(ir, catalog, [furnish], grants));
  function solve(
    projection: ExpandedConstructiveGoals | undefined,
    current: GenerationIR,
    measured?: boolean,
  ) {
    const { head, view } = journal.snapshot();
    const operations = new Map<string, OperationEvaluator>([["spec:equipped", () => known(true)]]);
    if (measured !== undefined) operations.set("spec:assigned", () => known(measured));
    const session = new LogicalSession(
      current,
      head,
      view,
      catalog,
      current.entities.map((r) => ({
        role: r.id,
        existing: [],
        existingComplete: true,
        fresh: [{ id: v("fresh:" + r.id), types: [r.type] }],
        freshComplete: true,
      })),
      {
        catalogRules: {
          catalog: catalog.lock,
          programs: [],
          complete: true,
          ...(projection && { constructive: projection }),
        },
        operations,
        environment: (roles) => ({
          roles,
          shapes: {},
          read: () => unknown("Unmeasured"),
          members: () => ({ members: [], complete: false }),
        }),
      },
    );
    return session.step(500);
  }
  expect(solve(closure, closure.ir)).toMatchObject({ kind: "Unresolved" });
  expect(solve(closure, closure.ir, false)).toMatchObject({ kind: "Refuted" });
  expect(
    solve(closure, { ...closure.ir, overrides: [...closure.ir.overrides] }, true),
  ).toMatchObject({ kind: "Witness" });
  expect(solve(undefined, closure.ir, true)).toMatchObject({
    kind: "Unresolved",
    reasons: ["CatalogRuleProjectionIncomplete"],
  });
  const incomplete = expanded(expandConstructiveGoals(ir, catalog, [], grants));
  expect(solve(incomplete, incomplete.ir, true)).toMatchObject({
    kind: "Unresolved",
    reasons: ["CatalogRuleProjectionIncomplete"],
  });
  expect(() => solve({ ...closure }, closure.ir, true)).toThrow("does not cover");
  expect(() => solve(closure, ir, true)).toThrow("does not cover");
  expect(journal.head().revision).toBe(0);
});

it("closes a nullary request from an empty role list, sharing one scoped slot without aliasing a role", async () => {
  const scoped: ConstructiveRule = {
    id: "spec:equipScope",
    match: { kind: "scope", operation: "spec:work" },
    slot: {
      owner: "scope",
      key: "spec:seatAt",
      type: "spec:Surface",
      reuse: "new",
      satisfiedBy: { operation: "spec:equipped" },
    },
    require: [{ operation: "spec:equipped", args: ["slot"] }],
  };
  const second = { ...scoped, id: "spec:similarScope" };
  const policy = [scoped, second, furnish];
  const { catalog, admit } = await fixture(policy, [
    {
      kind: "operation",
      id: "spec:work",
      label: "Equip this scope",
      signature: { args: [], result: B },
    },
  ]);
  const ask = author.require("use", "spec:work");
  const ir = await admit([], [ask]);
  const fresh = { genesisTypes: ["spec:Desk", "spec:Bench"] };
  const result = expanded(expandConstructiveGoals(ir, catalog, policy, fresh));
  const surface = result.ir.entities.find((r) => r.type === "spec:Surface");
  const seat = result.ir.entities.find((r) => r.type === "spec:Seat");
  expect(result.ir.entities).toHaveLength(2);
  expect(terms(result.ir)).toEqual(
    expect.arrayContaining([
      ["spec:work"],
      ["spec:equipped", surface?.id],
      ["spec:assigned", surface?.id, seat?.id],
    ]),
  );
  expect(
    result.provenance
      .find((n) => n.kind === "role" && n.id === surface?.id)
      ?.supports.map((s) => s.rule),
  ).toEqual(["spec:equipScope", "spec:similarScope"]);
  expect(expandConstructiveGoals(ir, catalog, policy, { genesisTypes: [] })).toMatchObject({
    kind: "Unresolved",
    reason: "GenesisDenied",
  });
  // The same slot key is legal for a scope and a real role. The type and unit of identity
  // are independent, including when a director happens to choose the local ID "scope".
  const named = await admit(
    [{ ...root, id: "scope" }],
    [ask, author.require("specific", "spec:equipped", author.ref("scope"))],
  );
  const covered = expanded(expandConstructiveGoals(named, catalog, policy, fresh));
  expect(covered.ir.entities).toHaveLength(2);
  expect(covered.provenance.find((n) => n.id === "use")?.authoredBindings).toEqual([
    {
      rule: scoped.id,
      slot: "spec:seatAt",
      role: "scope",
      edge: { kind: "constraint", id: "specific" },
    },
    {
      rule: second.id,
      slot: "spec:seatAt",
      role: "scope",
      edge: { kind: "constraint", id: "specific" },
    },
  ]);
  const multiple = await admit(
    [
      { ...root, id: "scope" },
      { ...root, id: "elsewhere" },
    ],
    [
      ask,
      author.require("one", "spec:equipped", author.ref("scope")),
      author.require("two", "spec:equipped", author.ref("elsewhere")),
    ],
  );
  expect(
    expanded(expandConstructiveGoals(multiple, catalog, [scoped], { genesisTypes: [] })).ir,
  ).toBe(multiple);
  const depends: ConstructiveRule = {
    ...scoped,
    require: [...(scoped.require ?? []), { operation: "spec:measured", args: ["slot"] }],
  };
  expect(expandConstructiveGoals(multiple, catalog, [depends], fresh)).toMatchObject({
    kind: "Unresolved",
    reason: "AmbiguousSlot",
  });
  // An implication is one-way unless an installation explicitly certifies
  // a unary operation as the exact membership marker for its interface.
  const bare = await admit([root, { ...root, id: "second" }], [ask]);
  const requiredInterfaces = new Map([["spec:equipped", "spec:Surface"]]);
  const limited = { genesisTypes: [], requiredInterfaces };
  expect(expandConstructiveGoals(bare, catalog, [scoped], limited)).toMatchObject({
    kind: "Unresolved",
    reason: "GenesisDenied",
  });
  const markers = { ...limited, coverDeclaredInterfaces: true };
  const marked = expanded(expandConstructiveGoals(bare, catalog, [scoped], markers));
  expect(marked.ir.entities).toEqual(bare.entities);
  expect(terms(marked.ir)).toContainEqual(["spec:equipped", "place"]);
  expect(terms(marked.ir)).toContainEqual(["spec:equipped", "second"]);
  expect(
    marked.provenance.find((n) => n.id === "use")?.authoredBindings?.map((b) => b.edge),
  ).toEqual([
    { kind: "role", id: "place" },
    { kind: "role", id: "second" },
  ]);
  expect(expandConstructiveGoals(bare, catalog, [depends], markers)).toMatchObject({
    kind: "Unresolved",
    reason: "AmbiguousSlot",
  });
  const soft = await admit([], [{ ...ask, strength: "soft", tier: 1, weight: 1 }]);
  expect(expanded(expandConstructiveGoals(soft, catalog, policy, fresh)).ir).toBe(soft);
  for (const invalid of [
    { ...scoped, match: { kind: "scope", operation: "spec:equipped" } },
    { ...scoped, require: [{ operation: "spec:equipped", args: ["owner"] }] },
    { ...scoped, slot: { ...scoped.slot, owner: "member" } },
    {
      ...scoped,
      slot: { ...scoped.slot, satisfiedBy: { operation: "spec:assigned", ownerArgument: 0 } },
    },
  ])
    expect(() =>
      expandConstructiveGoals(ir, catalog, [invalid as ConstructiveRule], fresh),
    ).toThrow();
});

it("uses guaranteed design and named-subject types in positive guards and authored slot coverage", async () => {
  if (!furnish.slot) throw Error("Missing fixture slot");
  const pinned: ConstructiveRule = {
    ...furnish,
    match: { kind: "role", type: "spec:Desk", operation: "spec:equipped" },
    slot: { ...furnish.slot, type: "spec:Bench" },
  };
  const { catalog, admit } = await fixture(
    [pinned],
    [
      {
        kind: "design",
        id: "spec:Plinth",
        label: "An exact desk design",
        design: { type: "spec:Desk", edition: "v1" },
      },
      {
        kind: "design",
        id: "spec:SeatModel",
        label: "A bench design",
        design: { type: "spec:Bench", edition: "v1" },
      },
      {
        kind: "subject",
        id: "spec:OnlyBench",
        label: "The named bench",
        subject: { design: "spec:SeatModel" },
      },
    ],
  );
  const place = { id: "place", type: "spec:Surface", design: "spec:Plinth" };
  const covered = await admit(
    [place, { id: "stock", type: "spec:Seat", subject: "spec:OnlyBench", reuse: "existing-only" }],
    [eq("use"), assign("pair", "place", "stock")],
  );
  const result = expanded(
    expandConstructiveGoals(covered, catalog, [pinned], { genesisTypes: [] }),
  );
  expect(result.ir).toBe(covered);
  expect(
    result.provenance.find((n) => n.id === "use")?.authoredBindings?.map((b) => b.role),
  ).toEqual(["stock"]);
  expect(
    expandConstructiveGoals(await admit([place]), catalog, [pinned], { genesisTypes: [] }),
  ).toMatchObject({ kind: "Unresolved", reason: "GenesisDenied" });
});

it("grounded aliases may restate an authored assignment without introducing a cyclic support or a false choice", async () => {
  const paired: ConstructiveRule = {
    ...furnish,
    match: {
      kind: "relation",
      operation: "spec:clears",
      ownerType: "spec:Surface",
      memberType: "spec:Surface",
    },
    require: [...(furnish.require ?? []), { operation: "spec:assigned", args: ["member", "slot"] }],
  };
  const { catalog, admit } = await fixture([paired]);
  const use = author.require("self", "spec:clears", author.ref("place"), author.ref("place"));
  for (const names of [["a"], ["a", "b"]]) {
    const ir = await admit(
      [root, ...names.map((id) => ({ id, type: "spec:Bench" }))],
      [use, ...names.map((n) => assign("edge" + n, "place", n))],
    );
    const result = expanded(expandConstructiveGoals(ir, catalog, [paired], { genesisTypes: [] }));
    expect(result.ir).toBe(ir);
    expect(
      result.provenance
        .filter((n) => n.id.startsWith("edge"))
        .every((n) => n.supports.length === 0),
    ).toBe(true);
  }
});

it("checks direct, derived and conjunctive interface requests against the same independent measurement", async () => {
  const lift: ConstructiveRule = {
    id: "spec:lift",
    match: { kind: "role", type: "spec:Surface", operation: "spec:accessibleUse" },
    require: [{ operation: "spec:equipped", args: ["owner"] }],
  };
  const follow: ConstructiveRule = {
    id: "spec:follow",
    match: { kind: "role", type: "spec:Desk", requestedBy: "spec:equipped" },
    require: [{ operation: "spec:measured", args: ["owner"] }],
  };
  const program = [lift, follow];
  const bool = (id: string, connective?: "and" | "or" | "not"): SymbolDefinition => ({
    id,
    kind: "operation",
    label: id,
    signature: {
      args: connective === "not" ? [B] : [B, B],
      result: B,
      ...(connective && { connective }),
    },
  });
  const { catalog, admit, journal } = await fixture(program, [
    bool("spec:all", "and"),
    bool("spec:either", "or"),
    bool("spec:inverse", "not"),
    bool("spec:opaque"),
  ]);
  const plain = eq("use"),
    marker = { op: plain.op, args: plain.args };
  const and = author.require("nested", "spec:all", true, {
    op: "spec:all",
    args: [marker, marker],
  });
  const options = {
    genesisTypes: ["spec:Desk"],
    requiredInterfaces: new Map([["spec:equipped", "spec:Desk"]]),
  };
  const roles = [{ ...root, type: "spec:Surface" }];
  const outcome = (plan: ExpandedConstructiveGoals, evidence?: boolean) => {
    const { head, view } = journal.snapshot();
    return new LogicalSession(
      plan.ir,
      head,
      view,
      catalog,
      [
        {
          role: "place",
          existing: [],
          existingComplete: true,
          freshComplete: true,
          fresh: [{ id: v("probe:desk"), types: ["spec:Desk"] }],
        },
      ],
      {
        catalogRules: { catalog: catalog.lock, programs: [], complete: true, constructive: plan },
        operations: new Map([
          ["spec:accessibleUse", () => known(true)],
          ["spec:equipped", () => known(true)],
          [
            "spec:measured",
            () => (evidence === undefined ? unknown("MissingMeasurement") : known(evidence)),
          ],
        ]),
        environment: (bindings) => ({
          roles: bindings,
          shapes: {},
          read: () => unknown("Unobserved"),
          members: () => ({ members: [], complete: false }),
        }),
      },
    ).step(128).kind;
  };
  for (const constraints of [[other], [plain], [other, plain], [and], [other, and, plain]]) {
    const ir = await admit(roles, constraints);
    const plan = expanded(expandConstructiveGoals(ir, catalog, program, options));
    const checked = terms(plan.ir).filter(([op]) => op === "spec:measured");
    expect(checked).toEqual([["spec:measured", "place"]]);
    expect([outcome(plan, false), outcome(plan), outcome(plan, true)]).toEqual([
      "Refuted",
      "Unresolved",
      "Witness",
    ]);
    expect(expandConstructiveGoals(ir, catalog, [follow, lift], options)).toEqual(plan);
    if (constraints.includes(and)) {
      const goal = plan.ir.constraints.find(
        ({ expression }) => expression.kind === "call" && expression.op === "spec:equipped",
      );
      expect(plan.provenance.find((node) => node.id === goal?.id)?.roots).toContain("nested");
    }
  }
  for (const [op, args, expected] of [
    ["spec:either", [marker, true], "Witness"],
    ["spec:inverse", [marker], "Refuted"],
  ] as const) {
    const ir = await admit(roles, [author.require("conditional", op, ...args)]);
    const plan = expanded(expandConstructiveGoals(ir, catalog, program, options));
    expect(terms(plan.ir).some(([name]) => name === "spec:measured")).toBe(false);
    expect(outcome(plan, false)).toBe(expected);
  }
  for (const expression of [
    author.require("onlyRemaining", "spec:either", false, marker),
    author.require("doubleNegation", "spec:inverse", { op: "spec:inverse", args: [marker] }),
  ]) {
    const plan = expanded(
      expandConstructiveGoals(await admit(roles, [expression]), catalog, program, options),
    );
    expect(outcome(plan, false)).toBe("Refuted");
    expect(terms(plan.ir)).toContainEqual(["spec:measured", "place"]);
  }
  const unchosen = await admit(roles, [
    author.require("eitherActivity", "spec:either", marker, { op: other.op, args: other.args }),
  ]);
  expect(expandConstructiveGoals(unchosen, catalog, program, options)).toMatchObject({
    kind: "Unresolved",
    reason: "UnsupportedExpression",
  });
  const opaque = await admit(roles, [author.require("opaque", "spec:opaque", marker, true)]);
  expect(expandConstructiveGoals(opaque, catalog, program, options)).toMatchObject({
    kind: "Unresolved",
    reason: "UnsupportedExpression",
  });
});

it("revisits both directed endpoints after late narrowing and records every sufficient combination of premises", async () => {
  const lift: ConstructiveRule = {
    id: "spec:lift",
    match: { kind: "role", type: "spec:Surface", operation: "spec:accessibleUse" },
    require: [{ operation: "spec:equipped", args: ["owner"] }],
  };
  const check: ConstructiveRule = {
    id: "spec:pairCheck",
    match: {
      kind: "relation",
      operation: "spec:assigned",
      ownerType: "spec:Desk",
      memberType: "spec:Desk",
    },
    require: [{ operation: "spec:pair", args: ["owner", "member"] }],
  };
  const roleOnly: ConstructiveRule = {
    id: "spec:typedCheck",
    match: { kind: "role", type: "spec:Desk" },
    require: [{ operation: "spec:measured", args: ["owner"] }],
  };
  const program = [check, roleOnly, lift];
  const { catalog, admit } = await fixture(program, [
    {
      id: "spec:licensed",
      kind: "operation",
      label: "Independent interface",
      signature: { args: [E], result: B },
    },
  ]);
  const roles = ["zeta", "alpha"].map((id) => ({ ...root, id, type: "spec:Surface" }));
  const marker = (id: string, op: string, role: string) =>
    author.require(id, "spec:" + op, author.ref(role));
  const edge = assign("aPair", "zeta", "alpha"),
    left = marker("requestA", "accessibleUse", "zeta"),
    right = marker("requestB", "accessibleUse", "alpha"),
    left2 = marker("otherA", "licensed", "zeta"),
    right2 = marker("otherB", "licensed", "alpha");
  const run = async (constraints: readonly ConstraintDraft[]) =>
    expanded(
      expandConstructiveGoals(await admit(roles, constraints), catalog, program, {
        genesisTypes: [],
        requiredInterfaces: new Map([
          ["spec:equipped", "spec:Desk"],
          ["spec:licensed", "spec:Desk"],
        ]),
      }),
    );
  const proof = (plan: ExpandedConstructiveGoals) => {
    const test = plan.ir.constraints.find(
      ({ expression }) => expression.kind === "call" && expression.op === "spec:pair",
    );
    return plan.provenance.find((node) => node.id === test?.id)?.supports;
  };
  const late = await run([edge, left, right]);
  expect(terms(late.ir)).toEqual(
    expect.arrayContaining([
      ["spec:measured", "zeta"],
      ["spec:measured", "alpha"],
      ["spec:pair", "zeta", "alpha"],
    ]),
  );
  const full = await run([edge, left, right, left2, right2]);
  const proofs = proof(full);
  expect(proofs).toHaveLength(4);
  const narrowings = new Map(
    full.ir.constraints.map(({ id, expression }) => [
      id,
      expression.kind === "call" && expression.args[0]?.kind === "role"
        ? expression.args[0].ref
        : undefined,
    ]),
  );
  for (const p of proofs ?? []) {
    expect(p.source.id).toBe("aPair");
    expect(
      [p.via, ...(p.also ?? [])].map((premise) => premise && narrowings.get(premise.id)).sort(),
    ).toEqual(["alpha", "zeta"]);
  }
  expect(proof(await run([edge, left, right, right2]))).toHaveLength(2);
  expect(proof(await run([edge, left2, right2]))).toHaveLength(1);
  expect(proof(await run([edge, left, left2]))).toBeUndefined();
  expect(proof(await run([edge, right, right2]))).toBeUndefined();
  expect(proof(await run([left, right, left2, right2]))).toBeUndefined();
});

it("enumerates authorized role choices, keeps named assignments, and charges complete rebuilds to one budget", async () => {
  if (!furnish.slot) throw Error("Missing fixture slot");
  const reusable: ConstructiveRule = {
    ...furnish,
    slot: { ...furnish.slot, reuse: "bind-compatible" },
  };
  const { catalog, admit } = await fixture([reusable]);
  const roles = [
    root,
    { id: "visitor", type: "spec:Desk" },
    { id: "used", type: "spec:Bench" },
    { id: "free", type: "spec:Bench" },
  ];
  const ir = await admit(roles, [eq("active"), assign("otherOwner", "visitor", "used")]);
  const run = (budget: number, maxWork = 100_000) =>
    expandConstructiveAlternatives(ir, catalog, [reusable], { ...grants, maxWork }, budget);
  const full = run(3);
  expect(full.reason).toBeUndefined();
  expect(full.alternatives).toHaveLength(3);
  expect(full.attempts).toBe(3);
  const cancelled = expandConstructiveAlternatives(
    ir,
    catalog,
    [reusable],
    { ...grants, signal: AbortSignal.abort() },
    3,
  );
  expect(cancelled).toEqual({ alternatives: [], work: 0, attempts: 0, reason: "Cancelled" });
  const selected = full.alternatives.map(
    (plan) =>
      terms(plan.ir).find(([op, owner]) => op === "spec:assigned" && owner === "place")?.[2],
  );
  expect(selected.slice(0, 2)).toEqual(["free", "used"]);
  expect(selected[2]).toMatch(/^role\./u);
  for (const plan of full.alternatives)
    expect(terms(plan.ir)).toContainEqual(["spec:assigned", "visitor", "used"]);
  expect(full.alternatives.map((plan) => plan.ir.entities.length)).toEqual([4, 4, 5]);
  expect(run(1)).toMatchObject({ alternatives: [full.alternatives[0]], reason: "BudgetExceeded" });
  expect(run(0)).toEqual({ alternatives: [], work: 0, attempts: 0, reason: "BudgetExceeded" });
  expect(run(3, full.work)).toEqual(full);
  expect(run(3, full.work - 1)).toMatchObject({ work: full.work - 1, reason: "BudgetExceeded" });
  expect(
    expandConstructiveAlternatives(ir, catalog, [furnish], grants, 5).alternatives,
  ).toHaveLength(1);
  const denied = expandConstructiveAlternatives(ir, catalog, [furnish], { genesisTypes: [] }, 5);
  expect(denied).toMatchObject({ alternatives: [], reason: "GenesisDenied" });
  const explicit = await admit(roles, [eq("active"), assign("chosen", "place", "used")]);
  const fixed = expandConstructiveAlternatives(
    explicit,
    catalog,
    [reusable],
    { genesisTypes: [] },
    4,
  );
  expect(fixed.alternatives).toHaveLength(1);
  expect(fixed.alternatives[0]?.ir).toBe(explicit);
});

it("settles independent late type proofs before charging genesis for an explicitly covered slot", async () => {
  if (!furnish.slot) throw Error("Missing fixture slot");
  const choose: ConstructiveRule = {
    ...furnish,
    slot: { ...furnish.slot, type: "spec:Desk" },
    require: [...(furnish.require ?? []), { operation: "spec:measured", args: ["slot"] }],
  };
  const lift: ConstructiveRule = {
    id: "spec:narrow",
    match: { kind: "role", type: "spec:Surface", operation: "spec:accessibleUse" },
    require: [{ operation: "spec:licensed", args: ["owner"] }],
  };
  const program = [choose, lift];
  const { catalog, admit } = await fixture(program, [
    {
      id: "spec:licensed",
      kind: "operation",
      label: "Has desk interface",
      signature: { args: [E], result: B },
    },
  ]);
  const ir = await admit(
    [root, { id: "later", type: "spec:Surface" }],
    [
      eq("activity"),
      assign("assigned", "place", "later"),
      author.require("zLast", "spec:accessibleUse", author.ref("later")),
    ],
  );
  const plan = expanded(
    expandConstructiveGoals(ir, catalog, program, {
      genesisTypes: [],
      requiredInterfaces: new Map([["spec:licensed", "spec:Desk"]]),
    }),
  );
  expect(plan.ir.entities).toEqual(ir.entities);
  const measured = plan.ir.constraints.find(
    ({ expression }) => expression.kind === "call" && expression.op === "spec:measured",
  );
  const license = plan.ir.constraints.find(
    ({ expression }) => expression.kind === "call" && expression.op === "spec:licensed",
  );
  const support = plan.provenance.find(({ id }) => id === measured?.id)?.supports[0];
  expect(support?.source.id).toBe("activity");
  expect([support?.via?.id, ...(support?.also ?? []).map((p) => p.id)].sort()).toEqual(
    ["assigned", license?.id].sort(),
  );
  expect(
    plan.provenance.find(({ id }) => id === "activity")?.authoredBindings?.[0]?.typeProofs,
  ).toEqual([{ kind: "constraint", id: license?.id }]);
});

it("propagates an existing-only slot policy onto the selected compatible role", async () => {
  if (!furnish.slot) throw Error("Missing fixture slot");
  const exact: ConstructiveRule = { ...furnish, slot: { ...furnish.slot, reuse: "existing-only" } };
  const { catalog, admit } = await fixture([exact]);
  const ir = await admit([
    root,
    { id: "spare", type: "spec:Seat" },
    { id: "newborn", type: "spec:Bench", reuse: "new" },
  ]);
  const { alternatives } = expandConstructiveAlternatives(
    ir,
    catalog,
    [exact],
    { genesisTypes: [] },
    8,
  );
  expect(alternatives).toHaveLength(2);
  expect(alternatives[0]?.ir.entities.find((r) => r.id === "spare")?.reuse).toBe("existing-only");
  expect(ir.entities.find((r) => r.id === "spare")?.reuse).toBe("bind-compatible");
  expect(alternatives[0] && terms(alternatives[0].ir)).toContainEqual([
    "spec:assigned",
    "place",
    "spare",
  ]);
  expect(alternatives[1]?.ir.entities.find((r) => r.id.startsWith("role."))?.reuse).toBe(
    "existing-only",
  );
  for (const plan of alternatives)
    expect(terms(plan.ir)).not.toContainEqual(["spec:assigned", "place", "newborn"]);
});

it("retains an explicitly declared use when a design pin adds a narrower physical type", async () => {
  const follow: ConstructiveRule = {
    id: "spec:useCheck",
    match: { kind: "role", type: "spec:Surface", requestedBy: "spec:equipped" },
    require: [{ operation: "spec:measured", args: ["owner"] }],
  };
  const { catalog, admit } = await fixture(
    [follow],
    [
      {
        id: "spec:instance",
        kind: "design",
        label: "Pinned desk",
        design: { type: "spec:Desk", edition: "v1" },
      },
    ],
  );
  const options = {
    genesisTypes: [],
    requiredInterfaces: new Map([["spec:equipped", "spec:Surface"]]),
  };
  for (const [type, constraints, needed] of [
    ["spec:Surface", [], true],
    ["spec:Desk", [], false],
    ["spec:Desk", [eq("chosen")], true],
  ] as const) {
    const ir = await admit([{ ...root, type, design: "spec:instance" }], constraints);
    const plan = expanded(expandConstructiveGoals(ir, catalog, [follow], options));
    expect(terms(plan.ir).some(([op]) => op === "spec:measured")).toBe(needed);
  }
});

it("prefers an independently derived active use among authorized declarations without activating a second idle role", async () => {
  const source: ConstructiveRule = {
    id: "spec:source",
    match: { kind: "role", type: "spec:Surface", operation: "spec:accessibleUse" },
    require: [{ operation: "spec:equipped", args: ["owner"] }],
  };
  const follow: ConstructiveRule = {
    id: "spec:follow",
    match: { kind: "role", type: "spec:Surface", requestedBy: "spec:equipped" },
    require: [{ operation: "spec:measured", args: ["owner"] }],
  };
  const ask: ConstructiveRule = {
    id: "spec:ask",
    match: { kind: "scope", operation: "spec:work" },
    slot: {
      key: "spec:station",
      owner: "scope",
      type: "spec:Surface",
      reuse: "new",
      satisfiedBy: { operation: "spec:equipped" },
    },
    require: [{ operation: "spec:equipped", args: ["slot"] }],
  };
  const program = [source, follow, ask];
  const { catalog, admit } = await fixture(program, [
    { id: "spec:work", kind: "operation", label: "Work", signature: { args: [], result: B } },
  ]);
  const ir = await admit(
    [
      { ...root, id: "a" },
      { ...root, id: "z" },
    ],
    [
      author.require("scope", "spec:work"),
      author.require("activity", "spec:accessibleUse", author.ref("z")),
    ],
  );
  const result = expandConstructiveAlternatives(
    ir,
    catalog,
    program,
    {
      genesisTypes: [],
      requiredInterfaces: new Map([["spec:equipped", "spec:Surface"]]),
      coverDeclaredInterfaces: true,
    },
    8,
  );
  expect(result.alternatives).toHaveLength(1);
  const plan = result.alternatives[0];
  if (!plan) throw Error("Expected existing active role");
  expect(terms(plan.ir)).toContainEqual(["spec:measured", "z"]);
  expect(terms(plan.ir)).not.toContainEqual(["spec:equipped", "a"]);
});
