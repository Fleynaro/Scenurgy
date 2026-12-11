import { expect, it } from "vitest";
import { AssetRegistry } from "@scenurgy/asset-runtime";
import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { GenerationDraft } from "@scenurgy/contracts";
import { measureStaticPlacement } from "@scenurgy/generation";
import {
  FloorPlacement,
  linkInteriorChair,
  linkInteriorTable,
  floorPolicy as p,
} from "@scenurgy/interior-pack";
import { WorldJournal } from "@scenurgy/world";
import {
  emptyFloorDraft,
  floorContext,
  furnishingGeneration,
  installedFurnishing,
  publishedFloorOwners,
  restoreFurnishing,
} from "@scenurgy/world-host/furnishing";
import type { FloorOperations } from "@scenurgy/world-host/furnishing";
const id = (s: string) => parseDurableId(s, "");
const signal = new AbortController().signal;

/** Real CPU reference bodies and probes in the test process. Only the browser transport
 * is substituted. No measurement or role interpretation is scripted in this positive path. */
async function fixture() {
  const { pin, metadata } = await installedFurnishing();
  const registry = new AssetRegistry(metadata, [linkInteriorChair(pin), linkInteriorTable(pin)]);
  const genesis = {
    world: id("test:floor"),
    timeline: id("test:original"),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
    seed: parseWorldSeed(41001),
    catalog: metadata.lock,
  };
  const journal = new WorldJournal(genesis);
  const operations: FloorOperations = {
    propose: (plan, stop) => Promise.resolve(new FloorPlacement().propose(plan, { signal: stop })),
    measure: async ({ type, provider, operation, placement }, stop) => {
      const asset = registry.open(type, provider, floorContext),
        control = { signal: stop };
      const recipe = await asset.prepare(operation, control);
      if (recipe.kind !== "Witness") throw Error("Missing stock");
      const built = await asset.build(
        { level: 0, prepared: recipe.value, token: operation.token, budget: operation.budget },
        control,
      );
      if (built.kind !== "Witness") throw Error("Missing reference geometry");
      const proof = measureStaticPlacement(
        recipe.value,
        built.value,
        { ...placement, frame: operation.frame, scope: operation.scope },
        control,
      );
      return proof.kind === "Witness"
        ? { kind: "Witness", recipe: recipe.value, placement: proof }
        : proof;
    },
  };
  const base = emptyFloorDraft(genesis);
  return { genesis, base, journal, operations };
}

const role = (name: string, type: string) => ({ id: name, type, reuse: "new" as const });
const link = (a: string, b: string) =>
  author.require("assign" + b, p.assigned, author.ref(a), author.ref(b));
const reverse = (a: string, b: string) => ({
  id: "reverse",
  rule: p.useRule,
  effect: "orientation",
  selector: { ref: b },
  replacement: author.require("exception", p.away, author.ref(a), author.ref(b)),
});

it("publishes two stations, their own assignments, a reversed member and a spare in one cold-readable batch", async () => {
  const { genesis, base, journal, operations } = await fixture();
  // Explicit assignments cross alphabetical order and do not include the nearby spare.
  const draft: GenerationDraft = {
    ...base,
    entities: [
      role("east", p.station),
      role("first", p.member),
      role("second", p.member),
      role("west", p.station),
      role("spare", p.member),
    ],
    constraints: [
      link("west", "first"),
      link("east", "second"),
      author.require("contrast", p.wood, author.ref("first"), "walnut"),
    ],
    overrides: [reverse("west", "first")],
  };
  const host = await furnishingGeneration(journal, operations);
  const query = (owner: string, direction: "in" | "out", revision = 1) => ({
    schemaVersion: 1,
    op: "World.Query",
    world: genesis.world,
    timeline: genesis.timeline,
    catalog: genesis.catalog,
    revision,
    selector: { kind: "members", owner: "layout:" + owner, relation: p.assigned, direction },
  });
  // Discovery grants vocabulary only. Before publication there is no scope
  // in which a caller can learn even the presence of these draft names.
  expect(
    await host.handle(
      {
        schemaVersion: 1,
        op: "Catalog.Discover",
        catalog: genesis.catalog,
        setting: floorContext.setting,
        kind: "operation",
        limit: 10,
      },
      signal,
    ),
  ).toMatchObject({ kind: "Discovery" });
  await expect(host.handle(query("west", "out", 0), signal)).rejects.toMatchObject({
    code: "Unauthorized",
  });
  const reply = await host.handle(canonicalJson(draft), signal);
  expect(reply).toMatchObject({ kind: "Committed", outcome: { revision: 1 } });
  expect(await host.handle(draft, signal)).toMatchObject({ kind: "GenerationFinalized" });
  if (reply.kind !== "Committed") throw Error("Missing initial publication");
  const owners = publishedFloorOwners(journal, reply.outcome);
  expect(owners.map((row) => row.owner)).toEqual([
    "layout:east",
    "layout:first",
    "layout:second",
    "layout:spare",
    "layout:west",
  ]);
  // Copying the receipt content cannot transfer the in-process optimization
  // across a World recovery, import or lost-writer boundary.
  expect(() => publishedFloorOwners(journal, structuredClone(reply.outcome))).toThrow(
    "publication",
  );
  const checkpoint = journal.head();
  // The same host now admits exactly the direct edges certified at the
  // writer barrier, not all chairs in the same frame. A reverse read on an
  // unassigned user is a proven empty scope, not a failure or uncertainty.
  const west = await host.handle(query("west", "out"), signal);
  expect(west).toMatchObject({
    kind: "Query",
    entities: [{ id: "layout:first" }],
    completeness: { kind: "closed" },
  });
  expect(await host.handle(query("second", "in"), signal)).toMatchObject({
    entities: [{ id: "layout:east" }],
    completeness: { kind: "closed" },
  });
  expect(await host.handle(query("spare", "in"), signal)).toMatchObject({
    entities: [],
    completeness: { kind: "closed" },
  });
  await expect(host.handle(query("west", "in"), signal)).rejects.toMatchObject({
    code: "Unauthorized",
  });
  await expect(host.handle(query("missing", "out"), signal)).rejects.toMatchObject({
    code: "Unauthorized",
  });
  await expect(host.handle(query("first", "in", 0), signal)).rejects.toMatchObject({
    code: "StaleRevision",
  });
  expect(journal.head()).toBe(checkpoint);
  const cold = WorldJournal.recover(
    genesis,
    structuredClone({
      head: journal.head(),
      batches: journal.batches(undefined, 10),
      receipts: journal.commandReceipts(undefined, 10),
    }),
  );
  expect(() => publishedFloorOwners(cold, reply.outcome)).toThrow("publication");
  const reader = await furnishingGeneration(cold, operations);
  expect(await reader.handle(query("west", "out"), signal)).toEqual(west);
  const roles = await restoreFurnishing(
    cold,
    {
      ...operations,
      propose: () => {
        throw Error("Replay must not re-solve");
      },
    },
    signal,
  );
  expect(roles).toHaveLength(5);
  expect(roles.find((r) => r.role === "first")).toMatchObject({
    station: "west",
    reversed: true,
    params: { wood: "walnut" },
  });
  expect(roles.find((r) => r.role === "second")).toMatchObject({
    station: "east",
    reversed: false,
    params: { wood: "oak" },
  });
  expect(roles.find((r) => r.role === "spare")?.station).toBeUndefined();
  expect(cold.head().revision).toBe(1);
  journal.acquireWriter();
  expect(() => publishedFloorOwners(journal, reply.outcome)).toThrow("publication");
});

it("runs a six-place request through the same catalog and keeps lexical role names private", async () => {
  const { journal, operations, base } = await fixture();
  const users = ["a", "b", "c", "d", "e", "f"];
  const draft = {
    ...base,
    entities: [...users.map((k) => role(k, p.member)), role("meeting", p.station)].reverse(),
    constraints: [
      ...users.map((k) => link("meeting", k)),
      author.require("family", p.style, author.ref("meeting"), "trestle"),
    ],
  };
  expect(
    await (await furnishingGeneration(journal, operations)).handle(draft, signal),
  ).toMatchObject({ kind: "Committed" });
  const rows = journal.read().relations(id("layout:meeting"), p.assigned, "out", undefined, 10);
  expect(rows).toHaveLength(6);
});

it("refuses competing owners, a misdirected override and colliding but individually supported stock", async () => {
  const { journal, operations, base } = await fixture();
  const draft = {
    ...base,
    entities: [role("a", p.station), role("b", p.station), role("one", p.member)],
    constraints: [link("a", "one")],
  };
  const host = await furnishingGeneration(journal, operations);
  expect(
    await host.handle(
      { ...draft, constraints: [...draft.constraints, { ...link("b", "one"), id: "again" }] },
      signal,
    ),
  ).toMatchObject({ kind: "Unresolved", reason: "Unsupported" });
  expect(
    await host.handle(
      { ...draft, commandId: "request:two", overrides: [reverse("b", "one")] },
      signal,
    ),
  ).toMatchObject({ kind: "Unresolved", reason: "Unsupported" });
  // Every foot touches the floor separately, yet the two bodies would occupy the same space.
  const bad = await furnishingGeneration(journal, {
    ...operations,
    propose: (plan) =>
      Promise.resolve({
        kind: "Proposed",
        poses: new Map(
          plan.items.map((item) => [item.key, { position: [0, 0, 0], rotation: [0, 0, 0, 1] }]),
        ),
      }),
  });
  expect(await bad.handle({ ...draft, commandId: "request:three" }, signal)).toMatchObject({
    kind: "Unresolved",
    reason: "RejectedAssignment",
  });
  expect(journal.head().revision).toBe(0);
  expect(journal.read().byType(p.member, undefined, 10)).toHaveLength(0);
});

it("rebinds a different director vocabulary to measured existing uses without replanning or rewriting the floor", async () => {
  const { journal, operations, base } = await fixture();
  const create = await furnishingGeneration(journal, operations);
  const result = await create.handle(
    {
      ...base,
      entities: [
        role("west", p.station),
        role("east", p.station),
        role("a", p.member),
        role("b", p.member),
      ],
      constraints: [
        link("west", "a"),
        link("east", "b"),
        author.require("color", p.wood, author.ref("b"), "walnut"),
      ],
    },
    signal,
  );
  expect(result.kind).toBe("Committed");
  const snapshot = journal.snapshot();
  const host = await furnishingGeneration(journal, {
    ...operations,
    propose() {
      throw Error("Retained roles must not trigger planning");
    },
  });
  const request = {
    ...base,
    commandId: "test:reuse",
    expectedRevision: 1,
    entities: [
      { id: "desk", type: p.station, reuse: "existing-only" },
      { id: "chosen", type: p.member, reuse: "existing-only" },
    ],
    constraints: [
      link("desk", "chosen"),
      author.require("tone", p.wood, author.ref("chosen"), "walnut"),
    ],
  };
  // Looking for the dark user also determines which station we want. No
  // literal original role name or nearest-spatial-neighbour hint is supplied.
  const receipt = await host.handle(request, signal);
  expect(receipt).toMatchObject({
    kind: "Committed",
    outcome: { revision: 1, bindings: { desk: "layout:east", chosen: "layout:b" } },
  });
  expect(journal.read()).toBe(snapshot.view);
  expect(journal.head().commandCursor).toBe(snapshot.head.commandCursor + 1);
  expect(journal.batches(undefined, 10)).toHaveLength(1);
  expect(await host.handle(request, signal)).toMatchObject({ kind: "GenerationFinalized" });
  // A pinned incompatible table must not move an existing seat or overwrite
  // the old relation. Only the successful command above gets a new receipt.
  const conflict = {
    ...request,
    commandId: "test:conflict",
    entities: [
      { id: "desk", type: p.station, reuse: "existing-only", worldRef: "layout:west" },
      { id: "chosen", type: p.member, reuse: "existing-only" },
    ],
  };
  expect(await host.handle(conflict, signal)).toMatchObject({ kind: "Unresolved" });
  expect(journal.head().commandCursor).toBe(snapshot.head.commandCursor + 1);
  expect(journal.read()).toBe(snapshot.view);
});

/** A single local rule covers a set whose membership the caller can change without
 * rewriting the program. The binder is local to the rule and does not name an entity. */
const family = (owner: string, value: string) => ({
  id: "local:coordinated",
  match: { within: { ref: owner }, via: p.assigned, type: p.member, as: "item" },
  derive: [
    author.require("finish", p.wood, author.variable("item"), value),
    author.require("shape", p.style, author.variable("item"), "upholstered"),
  ],
});

it.each([false, true])(
  "selects a construction set by functional membership, swapped = %s",
  async (swap) => {
    const { base, journal, operations } = await fixture();
    const owner = swap ? "cabinet" : "writing";
    const sibling = swap ? "writing" : "cabinet";
    const entities = [
      role("cabinet", p.station),
      role("writing", p.station),
      ...["one", "two", "three", "spare"].map((name) => role(name, p.member)),
    ];
    const selected = swap ? ["three"] : ["one", "two"];
    // Bind each member to the same station in both runs. Changing the rule's owner,
    // rather than the placement or role names, must change exactly which stock is built.
    const draft: GenerationDraft = {
      ...base,
      entities: swap ? entities.reverse() : entities,
      constraints: [
        link("writing", "two"),
        link("cabinet", "three"),
        link("writing", "one"),
        author.require("untouched", p.wood, author.ref(sibling), "oak"),
        author.require("isolated", p.wood, author.ref("spare"), "oak"),
      ],
      rules: [family(owner, "walnut")],
    };
    const host = await furnishingGeneration(journal, operations);
    expect(await host.handle(draft, signal)).toMatchObject({ kind: "Committed" });
    const restored = await restoreFurnishing(journal, operations, signal);
    // Inspect actual committed construction parameters read back from the World.
    // The spare has no incoming assignment, even if physically near this table.
    for (const name of selected) {
      const row = restored.find((r) => r.role === name);
      expect(row?.station).toBe(owner);
      expect(row?.params).toMatchObject({ wood: "walnut", style: "upholstered" });
    }
    for (const row of restored.filter((r) => r.role === "spare" || r.station === sibling)) {
      expect(row.params).toMatchObject({ wood: "oak", style: "ladder" });
    }
  },
);

it("refuses incompatible local stock requirements and foreign membership without publishing or probing", async () => {
  const { base, journal, operations } = await fixture();
  const host = await furnishingGeneration(journal, {
    ...operations,
    measure: () => {
      throw Error("Unexpected stock work before parameters agreed");
    },
  });
  const rule = family("writing", "walnut");
  const draft: GenerationDraft = {
    ...base,
    entities: [role("writing", p.station), role("one", p.member)],
    constraints: [
      link("writing", "one"),
      author.require("isolated", p.wood, author.ref("one"), "oak"),
    ],
    rules: [rule],
  };
  expect(await host.handle(draft, signal)).toMatchObject({
    kind: "Unresolved",
    reason: "RejectedAssignment",
  });
  // A required access relationship cannot substitute for a surveyed design group.
  // An unsupported effect remains unsupported even when no members are assigned.
  for (const [suffix, other] of [
    ["access", { ...rule, match: { ...rule.match, via: p.needs } }],
    ["stock", family("writing", "marble")],
  ] as const) {
    const query = { ...draft, commandId: "test:" + suffix, constraints: [], rules: [other] };
    expect(await host.handle(query, signal)).toMatchObject({
      kind: "Unresolved",
      reason: "Unsupported",
    });
  }
  expect(journal.head().revision).toBe(0);
  expect(journal.batches(undefined, 1)).toEqual([]);
});

it("checks the actual delivered stock even if both reference passes agree on the same wrong timber", async () => {
  const { base, journal, operations } = await fixture();
  const before = journal.snapshot();
  let changed = 0;
  const host = await furnishingGeneration(journal, {
    ...operations,
    measure: (job, stop) => {
      if (job.type !== p.member) return operations.measure(job, stop);
      expect(job.operation.params).toMatchObject({ wood: "walnut", style: "upholstered" });
      changed++;
      // Simulate a consistently misconfigured builder. Both passes return
      // legitimate recipes, real supported geometry and exactly matching
      // parameters. Merely comparing them to each other would accept the lie.
      return operations.measure(
        {
          ...job,
          operation: { ...job.operation, params: { wood: "oak", style: "upholstered" } },
        },
        stop,
      );
    },
  });
  const intent: GenerationDraft = {
    ...base,
    entities: [role("desk", p.station), role("visitor", p.member)],
    constraints: [link("desk", "visitor")],
    rules: [family("desk", "walnut")],
  };
  // There is no individual wood root on the visitor. The unmodified local
  // rule must run against actual measured stock and reject the assignment.
  expect(await host.handle(intent, signal)).toMatchObject({
    kind: "Unresolved",
    reason: "RejectedAssignment",
  });
  expect(changed).toBe(2);
  expect(journal.read()).toBe(before.view);
  expect(journal.head()).toEqual(before.head);
  expect(journal.batches(undefined, 1)).toEqual([]);
});
