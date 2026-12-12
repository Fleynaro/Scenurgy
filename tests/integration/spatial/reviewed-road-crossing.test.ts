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
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { discoverInstalledRoadOutlets } from "../../../apps/client/composition/road-sources";
import { roadPageSite } from "../../../apps/client/composition/site-installation";
import {
  applyReviewedLayeredRoadCrossing,
  restoreInstalledRoadCrossing,
  reviewLayeredRoadCrossing,
  roadCrossingDraft,
} from "../../../apps/client/composition/transport/road-crossing";
import { placeForeignBody } from "../generation/occupied-fixture";

const live = new AbortController().signal;
const id = (name: string) => parseDurableId("review-cross:" + name, "");
const profiles = [
  { seed: 2597140, pitch: 6.25, east: false, lateral: 11 },
  { seed: 8701281, pitch: 5, east: true, lateral: 10 },
] as const;
const unresolved = { seed: 5710831, pitch: 4.875, east: true, lateral: 10 } as const;
type Profile = (typeof profiles)[number] | typeof unresolved;

async function ordinarySurface(profile: Profile, roads = true) {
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
  const journal = new WorldJournal(genesis);
  const point = (progress: number): Cell =>
    profile.east ? [18 - progress, profile.lateral] : [profile.lateral, progress];
  const sketch: SiteSketch = {
    size: 19,
    cellSize: profile.pitch,
    style: { hue: 44, period: 0.7, richness: 0.42 },
    relief: 0,
    rivers: 0,
    lakes: 0,
    vegetation: 0,
    samples: [],
    items: [],
    links: [],
    // Only the original surface approach is authored. No placed obstruction,
    // ground sample, absolute pier height or finished crossing enters the writer.
    courses: [{ id: "avenue", layer: "road", vertices: [point(0), point(7)] }],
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
  "publishes one independently measured perpendicular upper span from an outlet and grade on seed $seed",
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
    const accepted = await applyReviewedLayeredRoadCrossing(journal, reviewed, live);
    if (accepted.kind !== "Committed") throw Error(canonicalJson(accepted));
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
