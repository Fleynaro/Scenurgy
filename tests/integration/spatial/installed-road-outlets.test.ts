import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { type Cell, type SiteSketch } from "@scenurgy/settlement-pack";
import {
  habitatSitePack,
  installSiteProviders,
  siteContext,
  siteDraft,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import {
  discoverInstalledRoadOutlets,
  openInstalledRoadOutlet,
} from "../../../apps/client/composition/road-sources";
import { roadPageSite } from "../../../apps/client/composition/site-installation";
import { roadSourceLeaseCurrent } from "../../../apps/client/rendering/site/transport/source";
import { placeForeignBody } from "../generation/occupied-fixture";

const live = new AbortController().signal;
const id = (name: string) => parseDurableId("outlets:" + name, "");
const profiles = [
  { seed: 1077719, pitch: 6.25, east: false },
  { seed: 3908327, pitch: 4.875, east: true },
] as const;
type Profile = (typeof profiles)[number];

async function authorSurface(profile: Profile, kit: SiteInstallation, withStreets = true) {
  const genesis = {
    world: id("city"),
    timeline: id("first"),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(profile.seed),
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const journal = new WorldJournal(genesis);
  const at = (k: number, depth: number): Cell => (profile.east ? [18 - depth, k] : [k, depth]);
  const outward = profile.east ? ([1, 0] as const) : ([0, -1] as const);
  const lanes = [9, 14];
  const draft: SiteSketch = {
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
    // Author only boundary approach lines. No translated signed address, mesh,
    // transport plan, physical authority or completed continuation is supplied.
    courses: withStreets
      ? lanes.map((k) => ({
          id: "lane" + String(k),
          layer: "road",
          vertices: [at(k, 0), at(k, 5)],
        }))
      : [],
  };
  const writer = await siteGeneration(journal, undefined, { installation: kit });
  const result = await writer.handle(canonicalJson(siteDraft(genesis, draft)), live);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  const expected = lanes
    .map((k) => ({
      at: at(k, 0),
      out: outward,
      port: ["road", ...at(k, 0), ...outward].join(":"),
      cell: profile.east ? ([2, 1] as const) : ([1, -1] as const),
    }))
    .sort((a, b) => (a.port < b.port ? -1 : 1));
  const checkpoint = journal.captureRootCheckpoint();
  return {
    journal,
    genesis,
    expected,
    checkpoint,
    recover: () => WorldJournal.recover(genesis, structuredClone(checkpoint)),
  };
}

it.each(profiles)(
  "selects both genuinely published roads from a $pitch m survey and renews one under a cold fork",
  async (profile) => {
    const kit = await roadPageSite();
    const { journal, genesis, expected, checkpoint, recover } = await authorSurface(profile, kit);
    const parent = await discoverInstalledRoadOutlets(journal, live);
    expect(parent).toEqual({ kind: "Discovered", outlets: expected });
    if (parent.kind !== "Discovered") throw Error(parent.reason);
    const option = parent.outlets[1];
    if (!option) throw Error("Missing second street in the same signed page");
    expect(Object.isFrozen(option)).toBe(true);
    expect(Object.isFrozen(option.cell)).toBe(true);
    const result = await openInstalledRoadOutlet(journal, option, live);
    if (result.kind !== "Ready") throw Error(result.reason);
    expect(result.source).toMatchObject({
      cell: option.cell,
      port: option.port,
      pitch: profile.pitch,
      sourceRevision: 1,
      sourceTimeline: genesis.timeline,
    });
    expect(result.source.mouth.id).toBe(option.port);
    const ground = result.source.surface(result.source.landId, "ground"),
      path = result.source.surface(result.source.owner, "path");
    if (ground.kind !== "Surface" || path.kind !== "Surface")
      throw Error("Missing signed ground or original road");
    for (const stream of [ground, path]) {
      expect(stream.geometry.indices.length).toBeGreaterThan(0);
      expect(stream.geometry.indices).toEqual(stream.collision.indices);
      expect(stream.geometry.positions).toEqual(stream.collision.positions);
      expect(stream.geometry.positions.buffer).not.toBe(stream.collision.positions.buffer);
    }

    const cold = recover(),
      child = cold.fork(id("continued")),
      sibling = cold.fork(id("lookalike"));
    const discovery = await discoverInstalledRoadOutlets(child, live);
    expect(discovery).toEqual(parent);
    if (discovery.kind !== "Discovered" || !discovery.outlets[1])
      throw Error("Missing cold signed source");
    const inherited = discovery.outlets[1];
    expect(await openInstalledRoadOutlet(child, structuredClone(inherited), live)).toEqual({
      kind: "Rejected",
      reason: "Scope",
    });
    expect(await openInstalledRoadOutlet(sibling, inherited, live)).toEqual({
      kind: "Rejected",
      reason: "Scope",
    });
    expect(await openInstalledRoadOutlet(child, option, live)).toEqual({
      kind: "Rejected",
      reason: "Scope",
    });
    const restored = await openInstalledRoadOutlet(child, inherited, live);
    if (restored.kind !== "Ready") throw Error(restored.reason);
    expect(restored.source.survey).toBe(result.source.survey);
    expect(restored.source.timeline).toBe(child.head().timeline);
    expect(restored.source.sourceTimeline).toBe(genesis.timeline);
    expect(child.head().revision).toBe(1);
    expect(journal.captureRootCheckpoint()).toEqual(checkpoint);
    expect(cold.captureRootCheckpoint()).toEqual(checkpoint);
  },
);

it("does not substitute an unlinked lookalike or fabricate an outlet on a closed survey", async () => {
  const older = await installSiteProviders([habitatSitePack]);
  const lookalike = await authorSurface(profiles[0], older);
  expect(await discoverInstalledRoadOutlets(lookalike.journal, live)).toEqual({
    kind: "Rejected",
    reason: "Unsupported",
  });
  expect(lookalike.journal.captureRootCheckpoint()).toEqual(lookalike.checkpoint);
  const terrainOnly = await authorSurface(profiles[1], await roadPageSite(), false);
  expect(await discoverInstalledRoadOutlets(terrainOnly.journal, live)).toEqual({
    kind: "Discovered",
    outlets: [],
  });
  expect(terrainOnly.journal.captureRootCheckpoint()).toEqual(terrainOnly.checkpoint);
});

it("keeps a discovery advisory when the page becomes occupied and fences a pending physical read", async () => {
  const { journal, recover } = await authorSurface(profiles[0], await roadPageSite());
  const listed = await discoverInstalledRoadOutlets(journal, live);
  if (listed.kind !== "Discovered" || !listed.outlets[0]) throw Error("No outlet");
  const old = listed.outlets[0];
  await placeForeignBody(
    journal,
    siteContext.continuity,
    id("independent-body"),
    parseDurableId(["road-page", ...old.cell].join(":"), ""),
    [0, 0, 0],
    [1, 1, 1],
  );
  const occupied = journal.captureRootCheckpoint();
  expect(await openInstalledRoadOutlet(journal, old, live)).toEqual({
    kind: "Rejected",
    reason: "Stale",
  });
  const latest = await discoverInstalledRoadOutlets(journal, live);
  if (latest.kind !== "Discovered" || !latest.outlets[0])
    throw Error("No published source on occupied page");
  expect(await openInstalledRoadOutlet(journal, latest.outlets[0], live)).toEqual({
    kind: "Rejected",
    reason: "Occupied",
  });
  expect(journal.captureRootCheckpoint()).toEqual(occupied);

  const cold = recover();
  const lifetime = new AbortController();
  const candidates = await discoverInstalledRoadOutlets(cold, lifetime.signal);
  if (candidates.kind !== "Discovered" || !candidates.outlets[0]) throw Error("No cold outlet");
  const chosen = candidates.outlets[0];
  const opened = await openInstalledRoadOutlet(cold, chosen, live);
  if (opened.kind !== "Ready") throw Error(opened.reason);
  expect(roadSourceLeaseCurrent(opened.source)).toBe(true);
  const batches = cold.batches(undefined, 3);
  const withdrawn = await openInstalledRoadOutlet(cold, chosen, live, {
    pause: () => {
      cold.acquireWriter();
      return Promise.resolve();
    },
  });
  expect(withdrawn).toEqual({ kind: "Rejected", reason: "Stale" });
  expect(roadSourceLeaseCurrent(opened.source)).toBe(false);
  expect(cold.batches(undefined, 3)).toEqual(batches);
  expect(cold.head().revision).toBe(1);
});
