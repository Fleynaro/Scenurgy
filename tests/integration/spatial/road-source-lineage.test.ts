import { expect, it, vi } from "vitest";
import { canonicalHash, canonicalJson, parseWorldSeed, parseDurableId } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import * as site from "@scenurgy/settlement-pack";
import * as frontier from "@scenurgy/settlement-pack/frontier";
import {
  siteContext,
  siteDraft,
  siteGeneration,
  installSiteProviders,
  habitatSitePack,
  restoreSite,
} from "@scenurgy/settlement-pack/specialists";
import {
  openRoadSource,
  roadSourceCurrent,
  inheritedRoadOrigin,
  type RoadSourceScope,
} from "../../../apps/client/rendering/site/transport/source";
import { placeForeignBody } from "../generation/occupied-fixture";
const signal = new AbortController().signal;
const id = (name: string) => parseDurableId("cut:" + name, "");
const profiles = [
  { seed: 1077719, pitch: 6.25, east: false },
  { seed: 3908327, pitch: 4.875, east: true },
] as const;
/** @param journal - Host writer. @param role - Unused command identity.
 * Spend a real command cursor without consuming an event revision. A valid
 * origin cannot be found by equating these two coordinates. */
async function cancel(journal: WorldJournal, role: string) {
  const { world, timeline, catalog, writerEpoch } = journal.head();
  const intent = {
    world,
    timeline,
    catalog,
    commandId: id(role),
    hash: await canonicalHash({ role }),
  };
  const opened = journal.begin(intent, {
    world,
    timeline,
    continuity: siteContext.continuity,
    roles: [],
    subjectGenesis: [],
    genesisTypes: [],
    destroyIds: [],
  });
  if (opened.kind !== "Attempt") throw Error("Missing cancellable read");
  journal.cancelCommand(intent, { ...intent, writerEpoch });
}
/** @param profile - Rotate two roads on the same page and vary the actual land.
 * @returns Recoverable control prefixes with the same terrain and different
 * command cursors. The saved root is never used as its own continuation. */
async function make(profile: (typeof profiles)[number], name = "coast") {
  const kit = await installSiteProviders([habitatSitePack]);
  const genesis = {
    world: id(name),
    timeline: id("original"),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(profile.seed),
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const journal = new WorldJournal(genesis);
  await cancel(journal, "discard");
  const { east } = profile;
  const at = (i: number, k: number): site.Cell => (east ? [18 - k, i] : [i, k]);
  const draft = siteDraft(genesis, {
    size: 19,
    cellSize: profile.pitch,
    style: { hue: 133, period: 0.3, richness: 0.5 },
    relief: 0,
    rivers: 0,
    lakes: 0,
    vegetation: 0,
    samples: [],
    items: [],
    links: [],
    courses: [9, 14].map((i) => ({
      id: "lane" + String(i),
      layer: "road",
      vertices: [at(i, 0), at(i, 5)],
    })),
  });
  const committed = await (
    await siteGeneration(journal, undefined, { installation: kit })
  ).handle(canonicalJson(draft), signal);
  if (committed.kind !== "Committed") throw Error(canonicalJson(committed));
  const [entity] = journal.read().byType(site.siteRoot, undefined, 2);
  if (!entity) throw Error("No active terrain");
  const birth = journal.birthBatch(entity.id);
  if (!birth) throw Error("No event receipt");
  const { world, timeline, catalog } = genesis;
  const selector = (i: number): RoadSourceScope => ({
    world,
    timeline,
    catalog,
    sourceRevision: birth.revision,
    owner: entity.id,
    cell: east ? [2, 1] : [1, -1],
    port: ["road", ...at(i, 0), ...(east ? [1, 0] : [0, -1])].join(":"),
  });
  const scope = selector(9);
  const saved = journal.captureRootCheckpoint();
  await cancel(journal, "again");
  const next = journal.captureRootCheckpoint();
  const recover = (snapshot = saved) => WorldJournal.recover(genesis, structuredClone(snapshot));
  const parent = recover();
  const rootRead = await openRoadSource(parent, kit, scope, signal);
  if (rootRead.kind !== "Ready") throw Error(rootRead.reason);
  return {
    kit,
    scope,
    genesis,
    birth,
    saved,
    next,
    parent,
    recover,
    peer: selector(14),
    root: rootRead.source,
  };
}
const denied = { kind: "Rejected", reason: "Scope" };
it.each(profiles)(
  "requires an explicit current child authority to read original roads, seed $seed",
  async (profile) => {
    const { kit, scope, birth, parent, root } = await make(profile);
    // The cold checkpoint store verifies its bytes, recovers the root and
    // forks a distinct writer. Exercise precisely those two journal operations.
    const child = parent.fork(id("resume"));
    const live = { ...scope, timeline: child.head().timeline };
    const original = child.inheritedReceipt(birth.timeline, birth.outcome.commandId);
    expect(original).toMatchObject({ kind: "Committed", cursor: 2, outcome: { revision: 1 } });
    expect(child.receipt(birth.outcome.commandId)).toBeUndefined();
    expect((await restoreSite(child, undefined, kit)).plan.size).toBe(19);
    expect(roadSourceCurrent(root, child, kit)).toBe(false);
    await expect(openRoadSource(child, kit, scope, signal)).resolves.toEqual(denied);
    await expect(openRoadSource(child, kit, live, signal)).resolves.toEqual(denied);

    const proof = inheritedRoadOrigin(child, kit, live);
    if (!proof) throw Error("No authority for genuine parent");
    expect(proof).toEqual({ sourceTimeline: birth.timeline, sourceRevision: 1, commandCursor: 2 });
    const read = await openRoadSource(child, kit, live, signal, {}, proof);
    if (read.kind !== "Ready") throw Error(read.reason);
    expect(read.source.timeline).toBe(child.head().timeline);
    expect(read.source.sourceTimeline).toBe(parent.head().timeline);
    expect(read.source.mouth).toEqual(root.mouth);
    expect(read.source.survey).toBe(root.survey);
    expect(roadSourceCurrent(read.source, parent, kit)).toBe(false);
    expect(roadSourceCurrent(read.source, child, kit)).toBe(true);
    // Freeze the two published v1 identities measured before continuation
    // support. The new host timeline must not change the old Site's address.
    expect(root.survey).toBe(
      profile.east
        ? "50e7904947928ea4d39fa7c066771df89b1ef1f0325267bb1e99d542f92ca4c6"
        : "958fcca9fe01dd09de531665e06731bcfa9e7b68bac6bcdf9a3d7d34c10b0406",
    );
    for (const owner of [root.landId, root.owner]) {
      const issued = read.source.surface(owner, "path"),
        original = root.surface(owner, "path");
      if (issued.kind !== "Surface" || original.kind !== "Surface")
        throw Error("Missing road stock");
      expect(issued).toEqual(original);
      expect(issued.collision.positions.buffer).not.toBe(original.collision.positions.buffer);
    }
    const pending = openRoadSource(child, kit, live, signal, {}, proof);
    child.acquireWriter();
    await expect(pending).resolves.toEqual({ kind: "Rejected", reason: "Stale" });
    expect(roadSourceCurrent(read.source, child, kit)).toBe(false);
    await expect(openRoadSource(child, kit, live, signal, {}, proof)).resolves.toEqual(denied);
    const again = inheritedRoadOrigin(child, kit, live);
    const reopened = await openRoadSource(child, kit, live, signal, {}, again);
    if (reopened.kind !== "Ready") throw Error(reopened.reason);
    expect(reopened.source.survey).toBe(root.survey);
  },
);

it("does not transfer a proof to a sibling, equal-looking recovered writer, foreign World or another dry outlet", async () => {
  const { kit, scope, parent, root, peer } = await make(profiles[0]);
  const a = parent.fork(id("first")),
    b = parent.fork(id("second"));
  const sibling = WorldJournal.recoverFork(parent, { head: a.head(), batches: [], receipts: [] });
  expect(a.read()).toBe(b.read());
  expect(a.head()).toEqual(sibling.head());
  const outside = await make(profiles[0], "inland");
  const foreign = outside.parent.fork(a.head().timeline);
  const first = { ...scope, timeline: a.head().timeline },
    second = { ...scope, timeline: b.head().timeline };
  const proof = inheritedRoadOrigin(a, kit, first);
  if (!proof) throw Error("Missing origin");
  expect(inheritedRoadOrigin(a, kit, scope)).toBeUndefined();
  expect(inheritedRoadOrigin(parent, kit, scope)).toBeUndefined();
  const signed = vi.spyOn(frontier, "buildFrontierBlock"),
    survey = vi.spyOn(site, "buildSiteGeometry");
  try {
    await expect(openRoadSource(b, kit, second, signal, {}, proof)).resolves.toEqual(denied);
    await expect(openRoadSource(sibling, kit, first, signal, {}, proof)).resolves.toEqual(denied);
    await expect(
      openRoadSource(foreign, kit, { ...first, world: foreign.head().world }, signal, {}, proof),
    ).resolves.toEqual(denied);
    // None of the visible fields are secret. Copying them or the complete
    // selector cannot convey the authority, even in the same live scope.
    await expect(openRoadSource(a, kit, first, signal, {}, { ...proof })).resolves.toEqual(denied);
    await expect(
      openRoadSource(a, kit, { ...first, port: peer.port }, signal, {}, proof),
    ).resolves.toEqual(denied);
    await expect(
      openRoadSource(a, kit, { ...first, cell: [-3, 1] }, signal, {}, proof),
    ).resolves.toEqual(denied);
    await expect(
      openRoadSource(a, await installSiteProviders([habitatSitePack]), first, signal, {}, proof),
    ).resolves.toEqual(denied);
    await cancel(a, "receiptOnly");
    expect(a.read()).toBe(b.read());
    expect(a.head().revision).toBe(b.head().revision);
    await expect(openRoadSource(a, kit, first, signal, {}, proof)).resolves.toEqual(denied);
    expect(signed).not.toHaveBeenCalled();
    expect(survey).not.toHaveBeenCalled();
  } finally {
    signed.mockRestore();
    survey.mockRestore();
  }
  // Both siblings can deliberately authorize their own reads. The second
  // outlet uses the very same page but its distinct literal mouth is retained.
  const read = await openRoadSource(
    b,
    kit,
    second,
    signal,
    {},
    inheritedRoadOrigin(b, kit, second),
  );
  if (read.kind !== "Ready") throw Error(read.reason);
  expect(read.source.survey).toBe(root.survey);
  const other = { ...peer, timeline: a.head().timeline };
  const fresh = await openRoadSource(a, kit, other, signal, {}, inheritedRoadOrigin(a, kit, other));
  if (fresh.kind !== "Ready") throw Error(fresh.reason);
  expect(fresh.source.cell).toEqual(read.source.cell);
  expect(fresh.source.mouth.id).toBe(peer.port);
  expect(fresh.source.mouth.retainedRim).not.toEqual(read.source.mouth.retainedRim);
  expect(fresh.source.survey).not.toBe(read.source.survey);
});

it("recovers a nested continuation with the exact parent cursor and never waives its real page occupancy", async () => {
  const { kit, parent, recover, next, birth, scope, root } = await make(profiles[1]);
  const latest = recover(next);
  const first = latest.fork(id("child"));
  await placeForeignBody(
    first,
    siteContext.continuity,
    id("elsewhere"),
    id("airfield"),
    [30, 0, -65],
    [2, 2, 2],
  );
  const tail = {
    head: first.head(),
    batches: first.batches(latest.head().nextSequence - 1, 10),
    receipts: first.commandReceipts(latest.head().commandCursor, 10),
  };
  // Same actual site, revision, event and immutable bindings, but the earlier
  // parent lacks one receipt. Only WorldJournal performs continuation recovery.
  expect(parent.head().revision).toBe(latest.head().revision);
  expect(parent.head().commandCursor + 1).toBe(latest.head().commandCursor);
  expect(() => WorldJournal.recoverFork(parent, tail)).toThrow("parent cursors");
  const child = WorldJournal.recoverFork(latest, structuredClone(tail));
  const nested = child.fork(id("grandchild"));
  const reopened = WorldJournal.recoverFork(child, {
    head: nested.head(),
    batches: [],
    receipts: [],
  });
  expect(reopened.inheritedReceipt(child.head().timeline, birth.outcome.commandId)).toBeUndefined();
  expect(reopened.inheritedReceipt(birth.timeline, birth.outcome.commandId)?.cursor).toBe(2);
  const fresh = { ...scope, timeline: reopened.head().timeline };
  const adoption = inheritedRoadOrigin(reopened, kit, fresh);
  const issue = await openRoadSource(reopened, kit, fresh, signal, {}, adoption);
  if (issue.kind !== "Ready") throw Error(issue.reason);
  expect(issue.source.sourceTimeline).toBe(birth.timeline);
  expect(issue.source.survey).toBe(root.survey);
  await placeForeignBody(
    reopened,
    siteContext.continuity,
    id("pier"),
    issue.source.frame,
    [2, 0, 8],
    [2, 7, 2],
  );
  expect(roadSourceCurrent(issue.source, reopened, kit)).toBe(false);
  const nextProof = inheritedRoadOrigin(reopened, kit, fresh);
  if (!nextProof) throw Error("Lost genuine historical receipt");
  await expect(openRoadSource(reopened, kit, fresh, signal, {}, nextProof)).resolves.toEqual({
    kind: "Rejected",
    reason: "Occupied",
  });
  expect(latest.captureRootCheckpoint()).toEqual(next);
});

it("does not turn a read-only continuation into permission to publish a new Site", async () => {
  const kit = await installSiteProviders([]);
  const genesis = {
    world: id("cliff"),
    timeline: id("base"),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(715623),
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const parent = new WorldJournal(genesis);
  await cancel(parent, "quit");
  const child = WorldJournal.recover(genesis, parent.captureRootCheckpoint()).fork(id("founder"));
  const timeline = child.head().timeline;
  const draft = siteDraft(
    { ...genesis, timeline },
    {
      size: 15,
      cellSize: 5.5,
      style: { hue: 29, period: 0.66, richness: 0.28 },
      vegetation: 0,
      relief: 0,
      lakes: 0,
      rivers: 0,
      samples: [],
      items: [],
      links: [],
      courses: [
        {
          id: "railside",
          layer: "road",
          vertices: [
            [0, 5],
            [4, 5],
          ],
        },
      ],
    },
  );
  const before = child.snapshot();
  const host = await siteGeneration(child, undefined, { installation: kit });
  await expect(host.handle(canonicalJson(draft), signal)).rejects.toMatchObject({
    code: "Unauthorized",
  });
  expect(child.head()).toBe(before.head);
  expect(child.read()).toBe(before.view);
  const scope: RoadSourceScope = {
    world: genesis.world,
    timeline,
    catalog: kit.metadata.lock,
    owner: parseDurableId("site:surface", ""),
    sourceRevision: 1,
    port: "road:0:5:-1:0",
    cell: [-1, 0],
  };
  expect(inheritedRoadOrigin(child, kit, scope)).toBeUndefined();
  await expect(openRoadSource(child, kit, scope, signal)).resolves.toEqual(denied);
});
