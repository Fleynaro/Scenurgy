import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { Cell, SiteSketch } from "@scenurgy/settlement-pack";
import {
  habitatSitePack,
  installSiteProviders,
  siteContext,
  siteDraft,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import { sealMeshLayer } from "@scenurgy/generation";
import { WorldJournal, type WorldJournalOptions } from "@scenurgy/world";
import { expect, it } from "vitest";
import { Telemetry } from "@scenurgy/telemetry";
import { ComputePool } from "../../../apps/client/compute/compute-pool";
import { workerRoadSeats } from "../../../apps/client/compute/road-seats";
import { isRoadSeatWork } from "../../../apps/client/compute/road-seats/wire";
import { executeRoadSeatWork } from "../../../apps/client/compute/road-seats/worker";
import { discoverInstalledRoadOutlets } from "../../../apps/client/composition/road-sources";
import { roadPageSite } from "../../../apps/client/composition/site-installation";
import {
  applyReviewedLayeredRoadCrossing,
  probeReviewedLayeredRoadCrossing,
  restoreInstalledRoadCrossing,
  reviewLayeredRoadCrossing,
  roadCrossingDraft,
} from "../../../apps/client/composition/transport/road-crossing";
import { placeForeignBody } from "../generation/occupied-fixture";
import { roadChoiceAppendix } from "../../../apps/client/rendering/site/transport/publication";
import { roadCrossingAmendment } from "../../../apps/client/player/road-crossing-authoring";

const live = new AbortController().signal;
const id = (name: string) => parseDurableId("review-cross:" + name, "");
const profiles = [
  { seed: 2597140, pitch: 6.25, east: false, lateral: 11 },
  { seed: 8701281, pitch: 5, east: true, lateral: 10 },
  { seed: 5710831, pitch: 5, east: true, lateral: 10 },
  { seed: 5710831, pitch: 4.875, east: true, lateral: 10 },
  { seed: 8701281, pitch: 4.875, east: true, lateral: 10 },
] as const;
type Profile = { seed: number; pitch: number; east: boolean; lateral: number; relief?: number };
const unresolved = { seed: 5710831, pitch: 4.875, east: true, lateral: 10, relief: 1 } as const;

async function ordinarySurface(
  profile: Profile,
  roads = true,
  observer?: WorldJournalOptions["instrumentation"],
  extraCourses: NonNullable<SiteSketch["courses"]> = [],
) {
  const kit = roads ? await roadPageSite() : await installSiteProviders([habitatSitePack]);
  const genesis = {
    world: id("junction-demo"),
    timeline: id("original"),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(profile.seed),
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const journal = new WorldJournal(genesis, observer && { instrumentation: observer });
  const point = (progress: number): Cell =>
    profile.east ? [18 - progress, profile.lateral] : [profile.lateral, progress];
  const sketch: SiteSketch = {
    size: 19,
    cellSize: profile.pitch,
    style: { hue: 44, period: 0.7, richness: 0.42 },
    relief: profile.relief ?? 0,
    rivers: 0,
    lakes: 0,
    vegetation: 0,
    samples: [],
    items: [],
    links: [],
    // Only the original surface approach is authored. No placed obstruction,
    // ground sample, absolute pier height or finished crossing enters the writer.
    courses: [...extraCourses, { id: "avenue", layer: "road", vertices: [point(0), point(7)] }],
  };
  const writer = await siteGeneration(journal, undefined, { installation: kit });
  const planted = await writer.handle(canonicalJson(siteDraft(genesis, sketch)), live);
  if (planted.kind !== "Committed") throw Error(canonicalJson(planted));
  return { journal, genesis };
}

async function nominate(journal: WorldJournal) {
  const found = await discoverInstalledRoadOutlets(journal, live);
  if (found.kind !== "Discovered" || found.outlets.length !== 1 || !found.outlets[0])
    throw Error(canonicalJson(found));
  return found.outlets[0];
}

/** Independent triangle interpolation on the retained lower street at the
 * upper deck's midpoint. No slot claim or projected extent certifies overlap. */
function heightAt(mesh: RouteMesh, x: number, z: number) {
  let highest = -Infinity;
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const triangle = [0, 1, 2].map((o) => {
      const j = 3 * Number(mesh.indices[i + o]);
      return [
        Number(mesh.positions[j]),
        Number(mesh.positions[j + 1]),
        Number(mesh.positions[j + 2]),
      ] as const;
    });
    const [a, b, c] = triangle;
    if (!a || !b || !c) throw Error("Missing lower triangle");
    const det = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    if (!det) continue;
    const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / det;
    const v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / det;
    if (Math.min(u, v, 1 - u - v) >= 0)
      highest = Math.max(highest, u * a[1] + v * b[1] + (1 - u - v) * c[1]);
  }
  return highest;
}

it.each(profiles)(
  "publishes and cold opens one measured span on seed $seed at pitch $pitch m",
  async (profile) => {
    const { journal, genesis } = await ordinarySurface(profile);
    const before = journal.captureRootCheckpoint(),
      outlet = await nominate(journal),
      command = roadCrossingDraft(journal, outlet, id("approved"), 44);
    if (!command) throw Error("No linked road command");
    expect(command.entities).toEqual([]);
    expect(command.shapes).toBeUndefined();
    expect(command.constraints).toHaveLength(1);
    const reviewed = await reviewLayeredRoadCrossing(journal, outlet, canonicalJson(command), live);
    if (reviewed.kind !== "Reviewed") throw Error(canonicalJson(reviewed));
    expect(journal.captureRootCheckpoint()).toEqual(before);
    expect(await applyReviewedLayeredRoadCrossing(journal, { ...reviewed }, live)).toEqual({
      kind: "Unresolved",
      reason: "Unsupported",
    });
    const fine = profile.pitch === 4.875;
    // Test both the real worker wire with an exact-only fallback and a legacy
    // cold builder that never needs to hear the planner's prepared result.
    const transport = fine ? footingTransport() : undefined;
    let accepted: Awaited<ReturnType<typeof applyReviewedLayeredRoadCrossing>>;
    try {
      accepted = await applyReviewedLayeredRoadCrossing(journal, reviewed, live, transport);
      if (transport) {
        expect(transport.bytes).toHaveLength(1);
        expect(transport.detached()).toBe(true);
      }
    } finally {
      transport?.close();
    }
    if (accepted.kind !== "Committed") throw Error(canonicalJson(accepted));
    const appendix = journal.read().lastConstraint(reviewed.sourceOwner, roadChoiceAppendix);
    const layout = appendix?.data.layout;
    if (!layout || typeof layout !== "object") throw Error("Missing actual choice record");
    expect(layout).toHaveProperty(
      "version",
      fine ? "settlement:road-choice/v2" : "settlement:road-choice/v1",
    );
    if (fine) {
      const pinned = "fineFoundations" in layout ? layout.fineFoundations : undefined;
      expect(pinned).toEqual(
        Object.values(accepted.outcome.bindings)
          .filter((owner) => owner.includes(":foot."))
          .sort(),
      );
    } else {
      expect(layout).not.toHaveProperty("fineFoundations");
    }
    const { revision, commandCursor, world, timeline, catalog } = journal.head();
    expect(revision).toBe(2);
    expect(Object.keys(accepted.outcome.bindings).length).toBe(3);
    expect(await applyReviewedLayeredRoadCrossing(journal, reviewed, live)).toEqual({
      kind: "Unresolved",
      reason: "Unsupported",
    });

    const scope = {
      world,
      timeline,
      catalog,
      owner: reviewed.sourceOwner,
      revision,
      commandCursor,
    };
    const original = await restoreInstalledRoadCrossing(journal, scope, live);
    if (original.kind !== "Ready") throw Error(canonicalJson(original));
    expect(original.stock.map(({ kind }) => kind).sort()).toEqual(["bearing", "bearing", "lane"]);
    const span = original.stock.find(({ kind }) => kind === "lane"),
      lower = original.source.surface(original.source.landId, "path");
    if (!span || lower.kind !== "Surface") throw Error("Missing measured crossing strata");
    const {
      position: [x, y, z],
    } = span.pose;
    const axis = profile.east ? 2 : 0;
    expect(span.bounds.max[axis] - span.bounds.min[axis]).toBeGreaterThan(9);
    expect(span.bounds.max[axis === 0 ? 2 : 0] - span.bounds.min[axis === 0 ? 2 : 0]).toBe(2.5);
    for (const mesh of [lower.geometry, lower.collision]) {
      const retained = heightAt(mesh, x, z);
      expect(Number.isFinite(retained)).toBe(true);
      expect(y + span.bounds.min[1] - retained).toBeGreaterThanOrEqual(3);
    }

    const saved = journal.captureRootCheckpoint();
    const cold = WorldJournal.recover(genesis, structuredClone(saved)),
      child = cold.fork(id("readback"));
    const recovered = await restoreInstalledRoadCrossing(
      child,
      { ...scope, timeline: child.head().timeline },
      live,
    );
    if (recovered.kind !== "Ready") throw Error(canonicalJson(recovered));
    expect(recovered.choice).toBe(original.choice);
    expect(recovered.source.survey).toBe(original.source.survey);
    for (const member of original.stock) {
      const replayed = recovered.stock.find(({ owner }) => owner === member.owner);
      if (!replayed) throw Error("Missing independently regenerated stock");
      expect(replayed.pose).toEqual(member.pose);
      expect(await sealMeshLayer(replayed)).toEqual(await sealMeshLayer(member));
      expect(child.read().asset(member.owner)).toEqual(journal.read().asset(member.owner));
      // The finer basis concerns only original soil. Verify the indexed shape
      // of every emitted member after applying its actual owner-local pose.
      for (const mesh of [member.geometry, member.collision])
        expect(
          mesh.positions.every((x, i) =>
            Number.isInteger(8 * (x + Number(member.pose.position[i % 3]))),
          ),
        ).toBe(true);
    }
    expect(cold.captureRootCheckpoint()).toEqual(saved);
  },
);

it("refuses forged selections, stale approvals, and busy pages without publishing any new road", async () => {
  const { journal } = await ordinarySurface(profiles[0]);
  const outlet = await nominate(journal);
  const draft = roadCrossingDraft(journal, outlet, id("attempt"), 38);
  if (!draft) throw Error("No exact review input");
  expect(
    await reviewLayeredRoadCrossing(journal, { ...outlet }, canonicalJson(draft), live),
  ).toEqual({ kind: "Unresolved", reason: "Unsupported" });
  expect(
    await reviewLayeredRoadCrossing(
      journal,
      outlet,
      canonicalJson({
        ...draft,
        constraints: [author.require("other", "roads:crossing", "foreign:outlet", 38)],
      }),
      live,
    ),
  ).toEqual({ kind: "Unresolved", reason: "Unsupported" });
  expect(
    await reviewLayeredRoadCrossing(
      journal,
      outlet,
      canonicalJson({
        ...draft,
        scope: { ...draft.scope, max: [4, 5, 4] },
      }),
      live,
    ),
  ).toEqual({ kind: "Unresolved", reason: "Unsupported" });
  const review = await reviewLayeredRoadCrossing(journal, outlet, canonicalJson(draft), live);
  if (review.kind !== "Reviewed") throw Error(canonicalJson(review));
  journal.acquireWriter();
  const before = journal.captureRootCheckpoint();
  expect(await applyReviewedLayeredRoadCrossing(journal, review, live)).toEqual({
    kind: "Unresolved",
    reason: "Stale",
  });
  expect(journal.captureRootCheckpoint()).toEqual(before);

  await placeForeignBody(
    journal,
    siteContext.continuity,
    id("occupant"),
    parseDurableId(["road-page", ...outlet.cell].join(":"), ""),
    [0, 0, 0],
    [1, 1, 1],
  );
  const busy = journal.captureRootCheckpoint(),
    selected = await nominate(journal),
    next = roadCrossingDraft(journal, selected, id("busy"), 38);
  if (!next) throw Error("No command for advisory option");
  const approved = await reviewLayeredRoadCrossing(journal, selected, canonicalJson(next), live);
  if (approved.kind !== "Reviewed") throw Error(canonicalJson(approved));
  expect(await probeReviewedLayeredRoadCrossing(journal, approved, live)).toEqual({
    kind: "Unresolved",
    reason: "IncompleteContext",
  });
  expect(journal.captureRootCheckpoint()).toEqual(busy);
  const refused = await applyReviewedLayeredRoadCrossing(journal, approved, live);
  expect(refused).toEqual({ kind: "Unresolved", reason: "IncompleteContext" });
  expect(journal.captureRootCheckpoint()).toEqual(busy);

  const foreign = await ordinarySurface(profiles[1], false);
  expect(await discoverInstalledRoadOutlets(foreign.journal, live)).toEqual({
    kind: "Rejected",
    reason: "Unsupported",
  });
});

it("keeps an unmeasurable pair unresolved without geometry and leaves the one-shot delivery saveable", async () => {
  const { journal } = await ordinarySurface(unresolved);
  const before = journal.captureRootCheckpoint();
  const outlet = await nominate(journal);
  const key = id("no-bearing");
  const draft = roadCrossingDraft(journal, outlet, key, 52);
  if (!draft) throw Error("No exact review input");
  const reviewed = await reviewLayeredRoadCrossing(journal, outlet, canonicalJson(draft), live);
  if (reviewed.kind !== "Reviewed") throw Error(canonicalJson(reviewed));
  expect(await probeReviewedLayeredRoadCrossing(journal, reviewed, live)).toEqual({
    kind: "Unresolved",
    reason: "SearchExhausted",
  });
  expect(journal.captureRootCheckpoint()).toEqual(before);
  expect(await applyReviewedLayeredRoadCrossing(journal, reviewed, live)).toEqual({
    kind: "Unresolved",
    reason: "SearchExhausted",
  });
  const saved = journal.captureRootCheckpoint();
  expect(saved.head.revision).toBe(before.head.revision);
  expect(saved.batches).toEqual(before.batches);
  expect(journal.receipt(key)).toMatchObject({
    kind: "Cancelled",
    outcome: { hash: reviewed.hash },
  });
});

it.each(["before claim", "after claim", "commit entry", "after commit"] as const)(
  "settles the actual one-use road delivery when stopped %s at the checkpoint barrier",
  async (stage) => {
    const stop = new AbortController();
    let armed = false;
    const { journal, genesis } = await ordinarySurface(profiles[0], true, {
      start(phase) {
        if (armed && stage === "commit entry" && phase === "world.command.commit") stop.abort();
        return {
          finish() {
            if (
              armed &&
              ((stage === "after claim" && phase === "world.command.claim") ||
                (stage === "after commit" && phase === "world.command.commit"))
            )
              stop.abort();
          },
        };
      },
    });
    const before = journal.captureRootCheckpoint();
    const view = journal.read(),
      outlet = await nominate(journal),
      key = id("stopped-crossing"),
      draft = roadCrossingDraft(journal, outlet, key, 44);
    if (!draft) throw Error("No input for stopping");
    const reviewed = await reviewLayeredRoadCrossing(journal, outlet, canonicalJson(draft), live);
    if (reviewed.kind !== "Reviewed") throw Error(canonicalJson(reviewed));

    // Instrumentation stops the actual writer's synchronous barriers, without
    // replacing either provider, candidate or independent verification.
    armed = true;
    if (stage === "before claim") stop.abort();
    const applied = applyReviewedLayeredRoadCrossing(journal, reviewed, stop.signal);
    if (stage === "after commit")
      await expect(applied).resolves.toMatchObject({ kind: "Committed" });
    else await expect(applied).rejects.toMatchObject({ name: "AbortError" });
    expect(stop.signal.aborted).toBe(true);

    const saved = journal.captureRootCheckpoint();
    const replayed = WorldJournal.recover(genesis, structuredClone(saved));
    expect(replayed.captureRootCheckpoint()).toEqual(saved);
    if (stage === "before claim") {
      expect(saved).toEqual(before);
      expect(replayed.receipt(key)).toBeUndefined();
    } else if (stage === "after commit") {
      expect(saved.head.revision).toBe(2);
      expect(replayed.receipt(key)).toMatchObject({
        kind: "Committed",
        outcome: { hash: reviewed.hash, revision: 2 },
      });
    } else {
      expect(journal.read()).toBe(view);
      expect(saved.head.revision).toBe(before.head.revision);
      expect(saved.head.commandCursor).toBe(before.head.commandCursor + 1);
      expect(saved.batches).toEqual(before.batches);
      expect(replayed.receipt(key)).toMatchObject({
        kind: "Cancelled",
        outcome: { hash: reviewed.hash, revision: before.head.revision },
      });
    }
  },
);

it("continues to provide a pure review on a saved fork without handing it root write authority", async () => {
  const { journal } = await ordinarySurface(profiles[0]);
  const saved = journal.captureRootCheckpoint(),
    fork = journal.fork(id("read-only")),
    before = fork.snapshot(),
    outlet = await nominate(fork),
    key = id("cold-write"),
    draft = roadCrossingDraft(fork, outlet, key, 44);
  if (!draft) throw Error("No read-only request");
  const reviewed = await reviewLayeredRoadCrossing(fork, outlet, canonicalJson(draft), live);
  if (reviewed.kind !== "Reviewed") throw Error(canonicalJson(reviewed));
  expect(await applyReviewedLayeredRoadCrossing(fork, reviewed, live)).toEqual({
    kind: "Unresolved",
    reason: "Unsupported",
  });
  expect(fork.head()).toBe(before.head);
  expect(fork.read()).toBe(before.view);
  expect(fork.receipt(key)).toBeUndefined();
  expect(journal.captureRootCheckpoint()).toEqual(saved);
});

type FootReply = Awaited<ReturnType<typeof executeRoadSeatWork>>;
/** Use the actual task and decoder with the repository's transfer-equivalent
 * transport style. No Babylon globals, trusted observer or writer enters it. */
function footingTransport(change?: (reply: FootReply) => unknown) {
  const telemetry = new Telemetry("test.road-seats", false);
  const span = telemetry.start("test.road-seats");
  let receive: ((output: unknown) => void) | undefined;
  let running: AbortController | undefined;
  const bytes: number[] = [],
    trialCounts: number[] = [];
  let detached = true;
  const pool = new ComputePool(() => ({
    listen(callback) {
      receive = callback;
    },
    send(command, transfers) {
      if (command.kind === "compute.cancel") {
        running?.abort();
        return;
      }
      expect(running).toBeUndefined();
      const moved: unknown = structuredClone(command.input, { transfer: [...transfers] });
      if (!isRoadSeatWork(moved)) throw Error("Expected real road seat work");
      bytes.push(moved.packet.byteLength);
      detached &&= transfers.length === 1 && transfers[0]?.byteLength === 0;
      const owner = new AbortController();
      running = owner;
      void executeRoadSeatWork(moved, telemetry, owner.signal).then(
        (result) => {
          running = undefined;
          trialCounts.push(result.rows.reduce((sum, row) => sum + row.length, 0));
          receive?.({
            kind: "compute.completed",
            version: 1,
            id: command.id,
            output: structuredClone(change ? change(result) : result),
          });
        },
        () => {
          running = undefined;
          receive?.({
            kind: owner.signal.aborted ? "compute.cancelled" : "compute.failed",
            version: 1,
            id: command.id,
          });
        },
      );
    },
    dispose() {
      running?.abort();
    },
  }));
  return {
    prepareSeats: workerRoadSeats(pool, telemetry, telemetry.inject(span)),
    bytes,
    trialCounts,
    detached: () => detached,
    close() {
      pool.dispose();
      telemetry.finish(span, "ok");
    },
  };
}

async function approveForWorker(journal: WorldJournal) {
  const outlet = await nominate(journal);
  const key = id("prepared-crossing");
  const draft = roadCrossingDraft(journal, outlet, key, 44);
  if (!draft) throw Error("No installed crossing equation");
  const reviewed = await reviewLayeredRoadCrossing(journal, outlet, canonicalJson(draft), live);
  if (reviewed.kind !== "Reviewed") throw Error(canonicalJson(reviewed));
  return { key, reviewed };
}

it("publishes byte-identical verified stock through one bounded detached seat task", async () => {
  const { journal } = await ordinarySurface(profiles[0]);
  const direct = await ordinarySurface(profiles[0]);
  const transport = footingTransport();
  try {
    const { reviewed } = await approveForWorker(journal);
    const control = await approveForWorker(direct.journal);
    expect(
      await applyReviewedLayeredRoadCrossing(journal, reviewed, live, transport),
    ).toMatchObject({ kind: "Committed", outcome: { revision: 2 } });
    expect(
      await applyReviewedLayeredRoadCrossing(direct.journal, control.reviewed, live),
    ).toMatchObject({ kind: "Committed", outcome: { revision: 2 } });
    expect(journal.captureRootCheckpoint()).toEqual(direct.journal.captureRootCheckpoint());
    expect(transport.bytes).toHaveLength(1);
    expect(transport.bytes[0]).toBeGreaterThan(256);
    expect(transport.bytes[0]).toBeLessThan(128 * 1024);
    expect(transport.trialCounts).toHaveLength(1);
    expect(transport.trialCounts[0]).toBeGreaterThan(4);
    expect(transport.trialCounts[0]).toBeLessThanOrEqual(32);
    expect(transport.detached()).toBe(true);
  } finally {
    transport.close();
  }
});

it.each(["malformed", "false-contact", "stale"] as const)(
  "refuses a %s Worker reply without publishing a crossing",
  async (condition) => {
    const { journal } = await ordinarySurface(profiles[0]);
    const { key, reviewed } = await approveForWorker(journal);
    const source = journal.snapshot();
    const transport = footingTransport((reply) => {
      if (condition === "malformed") return { ...reply, rows: [[], []] };
      if (condition === "false-contact")
        // Valid wire ticks but no dual-stream ground at this altitude.
        return { ...reply, rows: reply.rows.map((row) => row.map(() => -64000)) };
      journal.acquireWriter();
      return reply;
    });
    try {
      const done = applyReviewedLayeredRoadCrossing(journal, reviewed, live, transport);
      if (condition === "malformed") await expect(done).rejects.toThrow("Invalid compute result");
      else
        await expect(done).resolves.toMatchObject({
          kind: "Unresolved",
          ...(condition === "stale" && { reason: "Stale" }),
        });
      expect(transport.bytes).toHaveLength(1);
      expect(transport.detached()).toBe(true);
      expect(journal.read()).toBe(source.view);
      expect(journal.head().revision).toBe(source.head.revision);
      expect(journal.batchAtRevision(2)).toBeUndefined();
      if (condition === "stale") {
        expect(journal.head().writerEpoch).toBe(source.head.writerEpoch + 1);
        expect(journal.receipt(key)).toBeUndefined();
      } else {
        expect(journal.captureRootCheckpoint().receipts.at(-1)).toMatchObject({
          kind: "Cancelled",
          outcome: { commandId: key, hash: reviewed.hash },
        });
      }
    } finally {
      transport.close();
    }
  },
);

it("probes real candidate seats without claiming or consuming the reviewed command", async () => {
  const { journal } = await ordinarySurface(profiles[0]);
  const before = journal.captureRootCheckpoint();
  const { reviewed, key } = await approveForWorker(journal);
  const transport = footingTransport();
  try {
    expect(await probeReviewedLayeredRoadCrossing(journal, { ...reviewed }, live)).toEqual({
      kind: "Unresolved",
      reason: "Unsupported",
    });
    expect(await probeReviewedLayeredRoadCrossing(journal, reviewed, live)).toEqual({
      kind: "Feasible",
    });
    expect(
      await probeReviewedLayeredRoadCrossing(journal, reviewed, live, transport.prepareSeats),
    ).toEqual({ kind: "Feasible" });
    expect(transport.bytes).toHaveLength(1);
    expect(journal.receipt(key)).toBeUndefined();
    expect(journal.captureRootCheckpoint()).toEqual(before);

    // Apply is still a completely new physical attempt, verified before writing.
    expect(await applyReviewedLayeredRoadCrossing(journal, reviewed, live)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 2 },
    });
  } finally {
    transport.close();
  }
});

it("discards a superseded advisory completion without creating even a command claim", async () => {
  const { journal } = await ordinarySurface(profiles[0]);
  const before = journal.captureRootCheckpoint();
  const { reviewed, key } = await approveForWorker(journal);
  const transport = footingTransport((reply) => {
    journal.acquireWriter();
    return reply;
  });
  try {
    expect(
      await probeReviewedLayeredRoadCrossing(journal, reviewed, live, transport.prepareSeats),
    ).toEqual({ kind: "Unresolved", reason: "Stale" });
    expect(journal.receipt(key)).toBeUndefined();
    const after = journal.captureRootCheckpoint();
    expect(after.head.writerEpoch).toBe(before.head.writerEpoch + 1);
    expect(after.batches).toEqual(before.batches);
    expect(after.receipts).toEqual(before.receipts);
  } finally {
    transport.close();
  }
});

/** @param rows - Stations on the west survey rim. These are admitted road
 * courses, not finished crossings or prepared measurements. */
function westCourses(rows: readonly number[]): NonNullable<SiteSketch["courses"]> {
  return rows.map((z) => ({
    id: "short" + String(z),
    layer: "road",
    vertices: [
      [0, z],
      [6, z],
    ],
  }));
}

it.each([profiles[0], profiles[2]])(
  "automatically measures the actual fifth option when four signed outlets cannot project: $seed",
  async (profile) => {
    const life = new AbortController();
    const { journal, genesis } = await ordinarySurface(
      profile,
      true,
      undefined,
      westCourses([7, 8, 15, 16]),
    );
    const before = journal.captureRootCheckpoint();
    const found = await discoverInstalledRoadOutlets(journal, life.signal);
    if (found.kind !== "Discovered") throw Error(found.reason);
    const [a, b, c, d, winner] = found.outlets;
    if (!a || !b || !c || !d || !winner) throw Error("Missing genuine signed alternatives");
    expect(found.outlets).toHaveLength(5);
    for (const [i, outlet] of [a, b, c, d].entries()) {
      expect(outlet.out).toEqual([-1, 0]);
      const draft = roadCrossingDraft(journal, outlet, id("edge-" + String(i)), 40);
      if (!draft) throw Error("Missing original exact crossing request");
      // These are admitted road outlets, but the original registered
      // span and both bearing banks cannot be projected within their page.
      expect(
        await reviewLayeredRoadCrossing(journal, outlet, canonicalJson(draft), life.signal),
      ).toEqual({
        kind: "Unresolved",
        reason: "Unsupported",
      });
    }
    expect(winner.out).toEqual(profile.east ? [1, 0] : [0, -1]);
    const transport = footingTransport();
    try {
      const tool = await roadCrossingAmendment(
        journal,
        life.signal,
        life.signal,
        new Telemetry("test.automatic-crossing", false),
        transport.prepareSeats,
      );
      if (!tool) throw Error("Missing ordinary Composer crossing review");
      // A hard pin still declines this exact outlet instead of replacing it.
      await expect(
        tool.review(
          new Map([
            ["outlet", a.port],
            ["grade", "40"],
          ]),
          life.signal,
        ),
      ).rejects.toThrow("Crossing admission refused");
      expect(transport.bytes).toHaveLength(0);
      const review = await tool.review(new Map([["grade", "40"]]), life.signal);
      expect(review.command).toContain('"args":' + canonicalJson([winner.port, 40]));
      expect(tool.describeReview?.(review)).toContain("Verified option: ");
      expect(journal.captureRootCheckpoint()).toEqual(before);
      expect(transport.bytes).toHaveLength(1);
      expect(transport.detached()).toBe(true);
      expect(await tool.submit(review, life.signal)).toMatchObject({ kind: "Committed" });
      expect(transport.bytes).toHaveLength(2);
      const retained = journal.captureRootCheckpoint();
      const { revision, commandCursor, world, catalog } = retained.head;
      expect(revision).toBe(2);
      expect(retained.batches[0]).toEqual(before.batches[0]);
      const cold = WorldJournal.recover(genesis, structuredClone(retained));
      const fork = cold.fork(id("automatic-cold"));
      const owner = journal
        .batchAtRevision(revision)
        ?.events.find((e) => e.kind === "Constraint.Append")?.constraint.owner;
      if (!owner) throw Error("The exact signed crossing receipt is missing");
      const group = await restoreInstalledRoadCrossing(
        fork,
        { revision, commandCursor, owner, world, catalog, timeline: fork.head().timeline },
        life.signal,
      );
      if (group.kind !== "Ready") throw Error(canonicalJson(group));
      expect(group.source.port).toBe(winner.port);
      expect(group.stock.map((part) => part.kind).sort()).toEqual(["bearing", "bearing", "lane"]);
      expect(cold.captureRootCheckpoint()).toEqual(retained);
    } finally {
      life.abort();
      transport.close();
    }
  },
);

it("leaves a fifth physically available crossing unverified after the full measurement allowance", async () => {
  const life = new AbortController();
  const { journal } = await ordinarySurface(
    profiles[0],
    true,
    undefined,
    westCourses([2, 4, 10, 12]),
  );
  const found = await discoverInstalledRoadOutlets(journal, life.signal);
  if (found.kind !== "Discovered") throw Error(found.reason);
  const occupied = new Set<string>();
  const [a, b, c, d, later] = found.outlets;
  if (!a || !b || !c || !d || !later) throw Error("Missing signed page alternatives");
  expect(found.outlets).toHaveLength(5);
  for (const [i, row] of [a, b, c, d].entries()) {
    const draft = roadCrossingDraft(journal, row, id("within-" + String(i)), 40);
    if (!draft) throw Error("Missing first measured draft");
    expect(
      await reviewLayeredRoadCrossing(journal, row, canonicalJson(draft), life.signal),
    ).toMatchObject({ kind: "Reviewed" });
    occupied.add(row.cell.join(":"));
  }
  // Genuinely occupied home frames, not fabricated support holes or fake
  // probe responses. Neither page can supply a new transport clearance read.
  for (const [i, cell] of [...occupied].entries())
    await placeForeignBody(
      journal,
      siteContext.continuity,
      id("busy-" + String(i)),
      parseDurableId("road-page:" + cell, ""),
      [0, 0, 0],
      [1, 1, 1],
    );
  const before = journal.captureRootCheckpoint();
  const transport = footingTransport();
  try {
    const tool = await roadCrossingAmendment(
      journal,
      life.signal,
      life.signal,
      new Telemetry("test.bounded-automatic-crossing", false),
      transport.prepareSeats,
    );
    if (!tool) throw Error("Missing ordinary Composer crossing review");
    await expect(tool.review(new Map([["grade", "40"]]), life.signal)).rejects.toThrow(
      "after checking 4 signed outlets",
    );
    expect(transport.bytes).toHaveLength(0);
    expect(journal.captureRootCheckpoint()).toEqual(before);
    // The unchanged independent writer can use the later page if nominated
    // explicitly. The bounded automatic reader must not claim it infeasible.
    const selected = await tool.review(
      new Map([
        ["outlet", later.port],
        ["grade", "40"],
      ]),
      life.signal,
    );
    expect(selected.command).toContain('"args":' + canonicalJson([later.port, 40]));
    expect(await tool.submit(selected, life.signal)).toMatchObject({ kind: "Committed" });
    expect(transport.bytes).toHaveLength(1);
  } finally {
    life.abort();
    transport.close();
  }
});
