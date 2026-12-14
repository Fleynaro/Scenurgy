import { author, canonicalJson, parseDurableId, GenerationGateway } from "@scenurgy/contracts";
import type { GenerationDraft } from "@scenurgy/contracts";
import { expandConstructiveGoals } from "@scenurgy/solver";
import { floorPolicy as p } from "@scenurgy/interior-pack";
import {
  floorAuthority,
  furnishingCapability,
  furnishingGeneration,
  installedFurnishing,
  publishedFloorOwners,
  restoreFurnishing,
} from "@scenurgy/interior-pack/specialists";
import { expect, it } from "vitest";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { floorFixture } from "./floor-fixture";

const stop = new AbortController().signal;
const worldId = (key: string) => parseDurableId("layout:" + key, "");
const surface = (id: string) => ({ id, type: p.surface, reuse: "new" as const });
const use = (id: string) => author.require("use." + id, p.seatedUse, author.ref(id));

it("derives only the seated uses, projects stock rules onto their new members and restores the same World", async () => {
  const edition = await installedFurnishing();
  const { journal, operations, base } = await floorFixture(edition);
  const host = await installedWorldGeneration({}, [furnishingCapability(edition, operations)]);
  const draft: GenerationDraft = {
    ...base,
    entities: [surface("zeta"), surface("idle"), surface("alpha")],
    constraints: [use("zeta"), use("alpha"), { ...use("alpha"), id: "otherSupport" }],
    rules: [
      {
        id: "local:finish",
        match: { type: p.seating, as: "visitor", via: p.assigned, within: { ref: "alpha" } },
        derive: [author.require("colour", p.wood, author.variable("visitor"), "walnut")],
      },
    ],
  };
  const original = canonicalJson(draft);
  const result = await host.handle(journal, draft, stop);
  expect(result).toMatchObject({ kind: "Committed", outcome: { revision: 1 } });
  if (result.kind !== "Committed") throw Error("Missing goal receipt");
  expect(canonicalJson(draft)).toBe(original);
  const owners = publishedFloorOwners(journal, result.outcome);
  expect(owners.filter((r) => r.type === p.station)).toHaveLength(3);
  expect(owners.filter((r) => r.type === p.member)).toHaveLength(2);
  const members = (key: string) =>
    journal
      .read()
      .relations(worldId(key), p.assigned, "out", undefined, 8)
      .map((edge) => edge.to);
  expect(members("idle")).toEqual([]);
  expect(members("zeta")).toHaveLength(1);
  expect(members("alpha")).toHaveLength(1);
  expect(members("zeta")).not.toEqual(members("alpha"));
  expect(await host.handle(journal, original, stop)).toMatchObject({ kind: "GenerationFinalized" });
  expect(journal.batches(undefined, 8)).toHaveLength(1);
  const roles = await restoreFurnishing(
    journal,
    {
      ...operations,
      propose: () => {
        throw Error("Unexpected replanning");
      },
    },
    stop,
  );
  expect(roles.find((r) => r.station === "alpha")).toMatchObject({ params: { wood: "walnut" } });
  expect(roles.find((r) => r.station === "zeta")).toMatchObject({ params: { wood: "oak" } });
});

it("keeps a pinned directed use without duplicating the seat and fits an offset subvolume", async () => {
  const { journal, operations, base } = await floorFixture();
  const draft: GenerationDraft = {
    ...base,
    scope: { ...base.scope, min: [0, 0, 0], max: [4, 1.5, 4] },
    entities: [{ id: "kept", type: p.member, reuse: "new" }, surface("bench")],
    constraints: [
      use("bench"),
      author.require("link", p.assigned, author.ref("bench"), author.ref("kept")),
    ],
  };
  const host = await furnishingGeneration(journal, operations);
  const result = await host.handle(draft, stop);
  expect(result).toMatchObject({ kind: "Committed" });
  if (result.kind !== "Committed") throw Error("Missing publication");
  expect(result.outcome.bindings).toEqual({ bench: "layout:bench", kept: "layout:kept" });
  for (const owner of Object.values(result.outcome.bindings)) {
    const pos = journal.read().asset(owner)?.pose.position;
    expect(pos?.[0]).toBeGreaterThan(0);
    expect(pos?.[2]).toBeGreaterThan(0);
  }
  // A later existing-only query must not borrow evidence from another part of the room.
  expect(
    await host.handle(
      {
        ...draft,
        commandId: "test:neighbour",
        scope: { ...draft.scope, min: [-4, 0, -4], max: [0, 2, 0] },
        entities: draft.entities.map((r) => ({ ...r, reuse: "existing-only" })),
      },
      stop,
    ),
  ).toMatchObject({ kind: "Unresolved" });
  expect(journal.head().revision).toBe(1);
});

it.each([
  [{ genesisTypes: [p.station] }, "GenesisDenied"],
  [{ maxBranches: 0 }, "BudgetExceeded"],
] as const)(
  "refuses unmet creation or work grants before calling a specialist %j",
  async (limits, reason) => {
    const { journal, operations, base } = await floorFixture();
    const host = await furnishingGeneration(
      journal,
      {
        ...operations,
        measure: () => {
          throw Error("No geometry allowed");
        },
      },
      limits,
    );
    expect(
      await host.handle({ ...base, entities: [surface("desk")], constraints: [use("desk")] }, stop),
    ).toEqual({ kind: "Unresolved", reason });
    expect(journal.head().revision).toBe(0);
    expect(journal.batches(undefined, 1)).toEqual([]);
    expect(journal.commandReceipts(undefined, 1)).toEqual([]);
  },
);

it("checks the requested height against independent triangles and leaves no inferred entities on failure", async () => {
  const { journal, operations, base } = await floorFixture();
  const host = await furnishingGeneration(journal, operations);
  const draft = { ...base, entities: [surface("desk")], constraints: [use("desk")] };
  expect(
    await host.handle({ ...draft, scope: { ...base.scope, max: [4, 0.42, 4] } }, stop),
  ).toEqual({ kind: "Unresolved", reason: "RejectedAssignment" });
  expect(journal.read().byType(p.member, undefined, 8)).toEqual([]);
  expect(journal.batches(undefined, 1)).toEqual([]);
});

it("reopens the original player lock without an implicit migration", async () => {
  const edition = await installedFurnishing(true);
  expect(edition.metadata.lock).toBe(
    "28e5bc24bd7a6da4805508d3f022d279cf4588fbd95dddc31cb7bcab6b18cfce",
  );
  const { base, journal, operations } = await floorFixture(edition);
  const host = await furnishingGeneration(journal, operations);
  expect(
    await host.handle({ ...base, entities: [{ id: "old", type: p.member, reuse: "new" }] }, stop),
  ).toMatchObject({ kind: "Committed" });
  expect((await restoreFurnishing(journal, operations, stop)).map((r) => r.owner)).toEqual([
    "layout:old",
  ]);
});

it("finds a measured use again from a new abstract root without moving or creating stock", async () => {
  const { base, journal, operations } = await floorFixture();
  const first = await furnishingGeneration(journal, operations);
  expect(
    await first.handle(
      { ...base, entities: [surface("counter")], constraints: [use("counter")] },
      stop,
    ),
  ).toMatchObject({ kind: "Committed" });
  const second = await furnishingGeneration(
    journal,
    {
      ...operations,
      propose: () => {
        throw Error("Unexpected placement on an occupied floor");
      },
    },
    { genesisTypes: [] },
  );
  const found = await second.handle(
    {
      ...base,
      commandId: "test:find",
      entities: [{ id: "renamed", type: p.surface }],
      constraints: [use("renamed")],
    },
    stop,
  );
  expect(found).toMatchObject({
    kind: "Committed",
    outcome: { revision: 1, bindings: { renamed: "layout:counter" } },
  });
  if (found.kind !== "Committed") throw Error("Missing reuse receipt");
  expect(Object.values(found.outcome.bindings).sort()).toEqual(
    [
      ...journal.read().byType(p.station, undefined, 8),
      ...journal.read().byType(p.member, undefined, 8),
    ]
      .map((row) => row.id)
      .sort(),
  );
  expect(journal.batches(undefined, 8)).toHaveLength(1);
  expect(journal.commandReceipts(undefined, 8)).toHaveLength(2);
});

it("accepts multiple explicit directed witnesses without inventing a third seat", async () => {
  const { base, journal, operations } = await floorFixture();
  const host = await furnishingGeneration(journal, operations);
  const members = ["left", "right"];
  const result = await host.handle(
    {
      ...base,
      entities: [surface("desk"), ...members.map((id) => ({ id, type: p.seating }))],
      constraints: [
        use("desk"),
        ...members.map((id) =>
          author.require("edge." + id, p.assigned, author.ref("desk"), author.ref(id)),
        ),
      ],
    },
    stop,
  );
  expect(result).toMatchObject({ kind: "Committed" });
  expect(journal.read().byType(p.member, undefined, 8)).toHaveLength(2);
  expect(
    journal
      .read()
      .relations(worldId("desk"), p.assigned, "out", undefined, 8)
      .map((r) => r.to)
      .sort(),
  ).toEqual(members.map(worldId));
});

it("constructs both roles from one area requirement, proves the exact pair and reuses it without a genesis grant", async () => {
  const edition = await installedFurnishing();
  const { journal, operations, base } = await floorFixture(edition);
  const host = await installedWorldGeneration({}, [furnishingCapability(edition, operations)]);
  const draft = {
    ...base,
    entities: [],
    constraints: [author.require("equip", p.seatedWork), author.require("another", p.seatedWork)],
  };
  // Inspect the pinned derivation, then compare it to what the public transaction
  // actually binds. No generated IDs or stock choices are supplied to the writer.
  const admission = await new GenerationGateway(
    edition.metadata,
    floorAuthority(journal.head()),
  ).admitDraft(draft);
  if (admission.kind !== "Admitted") throw Error("Unexpected admission");
  const graph = expandConstructiveGoals(admission.ir, edition.metadata, edition.goals, {
    genesisTypes: edition.stock.map((row) => row.type),
  });
  if (graph.kind !== "Expanded") throw Error("Unexpected unresolved goal");
  const root = graph.provenance.find((n) => n.roots.length === 2);
  expect(root?.roots).toEqual(["another", "equip"]);
  const node = (kind: "constraint" | "role", rule: string) =>
    graph.provenance.find((n) => n.kind === kind && n.supports.some((edge) => edge.rule === rule));
  const work = node("constraint", p.provideSurface);
  expect(work?.supports[0]?.source.id).toBe(root?.id);
  expect(node("role", p.provideSurface)?.supports[0]?.source.id).toBe(root?.id);
  expect(node("role", p.equip)?.supports[0]?.source.id).toBe(work?.id);
  expect(node("constraint", p.equip)?.supports[0]?.source.id).toBe(work?.id);
  const result = await host.handle(journal, draft, stop);
  expect(result).toMatchObject({ kind: "Committed" });
  if (result.kind !== "Committed") throw Error("Missing publication");
  const owners = publishedFloorOwners(journal, result.outcome);
  expect(owners).toHaveLength(2);
  expect(Object.keys(result.outcome.bindings).sort()).toEqual(
    graph.ir.entities.map((row) => row.id),
  );
  const surface = owners.find((row) => row.type === p.station);
  const seat = owners.find((row) => row.type === p.member);
  if (!surface || !seat) throw Error("Missing stock");
  expect(
    journal
      .read()
      .relations(surface.owner, p.assigned, "out", undefined, 8)
      .map((e) => e.to),
  ).toEqual([seat.owner]);
  const existing = await furnishingGeneration(journal, operations, { genesisTypes: [] });
  const reused = await existing.handle({ ...draft, commandId: "test:again" }, stop);
  expect(reused).toMatchObject({
    kind: "Committed",
    outcome: { revision: 1, bindings: result.outcome.bindings },
  });
  expect(journal.batches(undefined, 4)).toHaveLength(1);
});

it("refuses an empty scope and cannot infer missing work surfaces without permission", async () => {
  const { journal, operations, base } = await floorFixture();
  const host = await furnishingGeneration(journal, operations, { genesisTypes: [p.member] });
  expect(await host.handle(base, stop)).toMatchObject({
    kind: "Unresolved",
    reason: "Unsupported",
  });
  expect(
    await host.handle(
      { ...base, commandId: "test:denied", constraints: [author.require("equip", p.seatedWork)] },
      stop,
    ),
  ).toMatchObject({ kind: "Unresolved", reason: "GenesisDenied" });
  expect(journal.commandReceipts(undefined, 1)).toEqual([]);
});

it("lets declared uses discharge an area goal without an extra station or an arbitrary owner", async () => {
  const { journal, operations, base } = await floorFixture();
  const host = await furnishingGeneration(journal, operations);
  const result = await host.handle(
    {
      ...base,
      entities: [surface("east"), surface("west")],
      constraints: [use("west"), author.require("equip", p.seatedWork), use("east")],
    },
    stop,
  );
  expect(result).toMatchObject({ kind: "Committed" });
  expect(journal.read().byType(p.station, undefined, 8)).toHaveLength(2);
  expect(journal.read().byType(p.member, undefined, 8)).toHaveLength(2);
  for (const owner of ["east", "west"])
    expect(journal.read().relations(worldId(owner), p.assigned, "out", undefined, 8)).toHaveLength(
      1,
    );
});

it("keeps the physical evidence unpublished if expanded predicates exceed the logical budget", async () => {
  const { base, journal, operations } = await floorFixture();
  const host = await furnishingGeneration(journal, operations);
  const constraints = Array.from({ length: 999 }, (_, i) =>
    author.require("request." + String(i), p.seatedWork),
  );
  expect(await host.handle({ ...base, constraints }, stop)).toEqual({
    kind: "Unresolved",
    reason: "BudgetExceeded",
  });
  expect(journal.batches(undefined, 1)).toEqual([]);
  expect(journal.commandReceipts(undefined, 1)).toEqual([]);
});
