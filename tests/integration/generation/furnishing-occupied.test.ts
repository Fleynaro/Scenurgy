import {
  author,
  canonicalHash,
  canonicalJson,
  parseDurableId,
  parseSymbol,
} from "@scenurgy/contracts";
import { floorPolicy as p } from "@scenurgy/interior-pack";
import {
  furnishingGeneration,
  furnishingCapability,
  floorContext,
  installedFurnishing,
  publishedFloorOwners,
  restoreFurnishing,
} from "@scenurgy/interior-pack/specialists";
import { occupiedAssetBounds, WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { placeForeignBody, placeRemoteClaims } from "./occupied-fixture";
import { floorFixture } from "./floor-fixture";

const signal = new AbortController().signal;
const owner = (id: string) => parseDurableId(id, "");

it("adds measured seating to an occupied desk, preserves its former neighbor and rebinds after replay", async () => {
  const { base, genesis, journal, operations } = await floorFixture();
  const host = await furnishingGeneration(journal, operations);
  const first = await host.handle(
    {
      ...base,
      entities: [
        { id: "desk", type: p.station, reuse: "new" },
        { id: "neighbor", type: p.member, reuse: "new" },
      ],
    },
    signal,
  );
  expect(first.kind).toBe("Committed");
  const before = journal.snapshot(),
    desk = owner("layout:desk"),
    other = owner("layout:neighbor");
  const target = { id: "target", type: p.station, reuse: "existing-only" as const, worldRef: desk };
  const next = {
    ...base,
    commandId: "test:extend-floor",
    expectedRevision: 1,
    entities: [target, { id: "neighbor", type: p.member, reuse: "new" as const }],
    constraints: [
      author.require("use", p.seatedUse, author.ref("target")),
      author.require("pair", p.assigned, author.ref("target"), author.ref("neighbor")),
    ],
  };
  const result = await host.handle(next, signal);
  expect(result).toMatchObject({
    kind: "Committed",
    outcome: { revision: 2, bindings: { target: desk } },
  });
  if (result.kind !== "Committed") throw Error("Missing occupied-floor witness");
  const added = result.outcome.bindings.neighbor;
  if (!added) throw Error("Missing new seat");
  expect(added).not.toBe(other);
  expect(journal.read().asset(desk)).toBe(before.view.asset(desk));
  expect(journal.read().asset(other)).toBe(before.view.asset(other));
  expect(
    journal
      .read()
      .relations(desk, p.assigned, "out", undefined, 8)
      .map((edge) => edge.to),
  ).toEqual([added]);
  const batch = journal.batchAtRevision(2);
  expect(batch?.events.filter((e) => e.kind === "Entity.Genesis").map((e) => e.entity.id)).toEqual([
    added,
  ]);
  expect(batch?.events.filter((e) => e.kind === "Asset.Bind").map((e) => e.binding.owner)).toEqual([
    added,
  ]);
  expect(
    publishedFloorOwners(journal, result.outcome)
      .map((r) => r.owner)
      .sort(),
  ).toEqual([added, desk, other].sort());
  const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
  const refuseMovement = {
    ...operations,
    propose: () => {
      throw Error("Replay or pure reuse attempted movement");
    },
  };
  expect(
    (await restoreFurnishing(cold, refuseMovement, signal)).map((r) => r.owner).sort(),
  ).toEqual([added, desk, other].sort());
  const read = await furnishingGeneration(cold, refuseMovement, { genesisTypes: [] });
  const reuse = {
    ...next,
    expectedRevision: 2,
    commandId: "test:check-extended-floor",
    entities: [target, { id: "neighbor", type: p.member, reuse: "existing-only", worldRef: added }],
  };
  const view = cold.read();
  expect(await read.handle(reuse, signal)).toMatchObject({
    kind: "Committed",
    outcome: { revision: 2 },
  });
  expect(cold.read()).toBe(view);
  expect(canonicalJson(cold.batches(undefined, 8))).toBe(
    canonicalJson(journal.batches(undefined, 8)),
  );
  expect(await read.handle(next, signal)).toMatchObject({ kind: "GenerationFinalized" });
  expect(cold.head().commandCursor).toBe(3);
  await expect(
    read.handle({ ...reuse, commandId: "test:stale-floor", expectedRevision: 1 }, signal),
  ).rejects.toMatchObject({ code: "StaleRevision" });
  expect(cold.head().commandCursor).toBe(3);
}, 30000);

it("keeps unselected bodies in the collision survey when a new role is pinned to a tight subvolume", async () => {
  const { base, journal, operations } = await floorFixture();
  const host = await furnishingGeneration(journal, operations);
  await host.handle(
    { ...base, entities: [{ id: "bench", type: p.station, reuse: "new" }] },
    signal,
  );
  const before = journal.snapshot(),
    original = before.view.asset(owner("layout:bench"));
  if (!original) throw Error("Missing obstacle");
  const { min, max } = occupiedAssetBounds(original);
  const inside = {
    ...base.scope,
    min: [min[0] + 0.01, 0, min[2] + 0.01] as const,
    max: [max[0] - 0.01, 2, max[2] - 0.01] as const,
  };
  const result = await host.handle(
    {
      ...base,
      commandId: "test:overlap-floor",
      scope: inside,
      entities: [{ id: "second", type: p.member, reuse: "new" }],
    },
    signal,
  );
  expect(result.kind).toBe("Unresolved");
  expect(journal.snapshot()).toEqual(before);
  const distant = { ...base.scope, min: [-3.8, 0, -3.8] as const, max: [-2, 2, -2] as const };
  expect(
    await host.handle(
      {
        ...base,
        commandId: "test:separate-floor",
        scope: distant,
        entities: [{ id: "second", type: p.member, reuse: "new" }],
      },
      signal,
    ),
  ).toMatchObject({ kind: "Committed", outcome: { revision: 2 } });
  expect(journal.read().asset(owner("layout:bench"))).toBe(original);
}, 30000);

it.each(["distant", "panel", "unrelated-provider"] as const)(
  "extends a recovered floor while preserving an independently published %s body",
  async (caseName) => {
    const edition = await installedFurnishing();
    const { journal, genesis, base, operations } = await floorFixture(edition);
    const host = await installedWorldGeneration({}, [furnishingCapability(edition, operations)]);
    const frame = owner(base.scope.frame),
      other = owner(caseName === "unrelated-provider" ? "layout:seat" : "fixture:barrier");
    await placeForeignBody(
      journal,
      floorContext.continuity,
      other,
      frame,
      caseName === "distant" ? [20000, 0, 0] : [0, 0, -2],
      caseName === "panel" ? [0, 1, 4] : [0.1, 1, 4],
      caseName === "unrelated-provider" ? parseSymbol(p.member, "") : undefined,
    );
    const cold = WorldJournal.recover(genesis, journal.captureRootCheckpoint()),
      before = cold.snapshot();
    const request = {
      ...base,
      commandId: "test:furnish-around-foreign",
      scope: { ...base.scope, min: [-3.5, 0, -3.5] as const, max: [-1, 2, -1] as const },
      entities: [{ id: "seat", type: p.member, reuse: "new" }],
    };
    if (caseName !== "distant") {
      const obstructed = {
        ...request,
        commandId: "test:inside-barrier",
        scope: { ...base.scope, min: [-0.34, 0, -0.45] as const, max: [0.34, 2, 0.45] as const },
      };
      expect(await host.handle(cold, obstructed, signal)).toMatchObject({ kind: "Unresolved" });
      expect(cold.snapshot()).toEqual(before);
    }
    const result = await host.handle(cold, request, signal);
    expect(result).toMatchObject({ kind: "Committed", outcome: { revision: 2 } });
    if (result.kind !== "Committed" || !result.outcome.bindings.seat)
      throw Error("Missing bounded seat");
    expect(result.outcome.bindings.seat).not.toBe(other);
    expect(cold.read().asset(other)).toBe(before.view.asset(other));
    expect(
      (await restoreFurnishing(cold, operations, signal, edition)).map((role) => role.owner),
    ).toEqual([result.outcome.bindings.seat]);
  },
  30000,
);

it("returns unresolved when a retained chair has a historical edge to an unmeasured station", async () => {
  const edition = await installedFurnishing();
  const { journal, genesis, base, operations } = await floorFixture(edition);
  const host = await installedWorldGeneration({}, [furnishingCapability(edition, operations)]);
  const seated = await host.handle(
    journal,
    { ...base, entities: [{ id: "seat", type: p.member, reuse: "new" }] },
    signal,
  );
  if (seated.kind !== "Committed" || !seated.outcome.bindings.seat)
    throw Error("Missing measured seat");
  const station = owner("holdout:remote-station"),
    seat = seated.outcome.bindings.seat;
  const { world, timeline, catalog, revision } = journal.head();
  const edge = { from: station, to: seat, relation: p.assigned };
  const attempt = journal.begin(
    {
      world,
      timeline,
      catalog,
      commandId: owner("holdout:join"),
      expectedRevision: revision,
      hash: await canonicalHash(edge),
    },
    {
      world,
      timeline,
      continuity: floorContext.continuity,
      roles: [],
      subjectGenesis: [],
      destroyIds: [],
      genesisTypes: [p.station],
      relationWrites: [edge],
    },
  );
  if (attempt.kind !== "Attempt") throw Error("Missing independent relation grant");
  journal.commit(
    await journal.prepare(
      attempt.attempt,
      {
        bindings: {},
        events: [
          { kind: "Entity.Genesis", entity: { id: station, types: [p.station] } },
          { kind: "Relation.Add", edge },
        ],
      },
      ({ after }) => after.relations(seat, p.assigned, "in", undefined, 2).length === 1,
    ),
  );
  const cold = WorldJournal.recover(genesis, journal.captureRootCheckpoint()),
    previous = cold.snapshot();
  expect(
    await host.handle(
      cold,
      {
        ...base,
        commandId: "holdout:extend",
        entities: [{ id: "seat", type: p.member, reuse: "existing-only", worldRef: seat }],
      },
      signal,
    ),
  ).toMatchObject({ kind: "Unresolved", reason: "IncompleteContext" });
  expect(cold.snapshot()).toEqual(previous);
}, 30000);

it("leaves room for cold readback before adding a body to a fully occupied frame index", async () => {
  const edition = await installedFurnishing();
  const { journal, base, operations } = await floorFixture(edition);
  const host = await installedWorldGeneration({}, [furnishingCapability(edition, operations)]);
  await placeRemoteClaims(journal, floorContext.continuity, owner(base.scope.frame), 100);
  const before = journal.snapshot();
  expect(
    await host.handle(
      journal,
      { ...base, entities: [{ id: "station", type: p.station, reuse: "new" }] },
      signal,
    ),
  ).toMatchObject({ kind: "Unresolved", reason: "BudgetExceeded" });
  expect(journal.snapshot()).toEqual(before);
}, 30000);
