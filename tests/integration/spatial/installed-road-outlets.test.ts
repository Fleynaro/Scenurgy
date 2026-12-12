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
import { buildPlanarRoadDeck } from "@scenurgy/settlement-pack/transport/planar-deck";
import type { GroundedDistrictRequest } from "@scenurgy/settlement-pack/transport/grounded-district";
import type { RoadNetworkDemand } from "@scenurgy/generation/routes/road-network";
import { expect, it } from "vitest";
import {
  discoverInstalledRoadOutlets,
  openInstalledRoadOutlet,
} from "../../../apps/client/composition/road-sources";
import { roadPageSite } from "../../../apps/client/composition/site-installation";
import {
  readRoadClearance,
  roadSourceLeaseCurrent,
} from "../../../apps/client/rendering/site/transport/source";
import { withMeasuredRoadClearance } from "../../../apps/client/rendering/site/transport/clearance-policy";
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

it.each(profiles)(
  "measures instead of assuming available space around both real $pitch m outlets",
  async (profile) => {
    const { journal, recover, checkpoint } = await authorSurface(profile, await roadPageSite());
    const listed = await discoverInstalledRoadOutlets(journal, live);
    if (listed.kind !== "Discovered" || !listed.outlets[0]) throw Error("Missing installed outlet");
    const outlet = listed.outlets[0];
    const opened = await openInstalledRoadOutlet(journal, outlet, live);
    if (opened.kind !== "Ready") throw Error(opened.reason);
    const { source } = opened;
    const half = source.pitch * 4000;
    const window = { minMm: [-half, -half], maxMm: [half, half] } as const;
    const profileMm = { ...window, headroomMm: 3000 };
    const measured = readRoadClearance(source, profileMm);
    if (measured.kind !== "Measured") throw Error(measured.reason);
    const path = source.surface(source.landId, "path");
    if (path.kind !== "Surface") throw Error(path.reason);
    const signed = measured.regions.filter(
      (r) => r.kind === "Pavement" && r.owner === source.landId,
    );
    expect(signed.length).toBeGreaterThan(1);
    // Independently check every actual indexed corner in each stream, not just the
    // passage centreline or the three observed rim values. Use a narrower interior to
    // exclude shared closed-boundary tests with exactly zero enclosed box thickness.
    for (const mesh of [path.geometry, path.collision]) {
      let corners = 0;
      for (const index of mesh.indices) {
        const [x, y, z] = mesh.positions.subarray(3 * index, 3 * index + 3);
        if (x === undefined || y === undefined || z === undefined) throw Error("Bad pavement");
        const mm = [x * 1000, y * 1000, z * 1000] as const;
        if (Math.abs(mm[0]) >= half || Math.abs(mm[2]) >= half) continue;
        corners++;
        expect(
          signed.some(
            (box) =>
              box.minMm[0] <= mm[0] &&
              mm[0] <= box.maxMm[0] &&
              box.minMm[1] <= mm[1] &&
              mm[1] + profileMm.headroomMm <= box.maxMm[1] &&
              box.minMm[2] <= mm[2] &&
              mm[2] <= box.maxMm[2],
          ),
        ).toBe(true);
      }
      expect(corners).toBeGreaterThan(0);
    }
    const chosen = signed.find(
      (box) => box.maxMm[0] - box.minMm[0] > 1400 && box.maxMm[2] - box.minMm[2] > 1400,
    );
    if (!chosen) throw Error("Missing measured pavement");
    const x = Math.round((chosen.minMm[0] + chosen.maxMm[0]) / 2 / 125) * 125;
    const z = Math.round((chosen.minMm[2] + chosen.maxMm[2]) / 2 / 125) * 125;
    const { frame } = source;
    const from = id("one"),
      to = id("two");
    const required = [{ from, to }];
    const demand: GroundedDistrictRequest = {
      frame,
      stations: [],
      junctions: [],
      corridors: [],
      required,
      widthMm: 1000,
      gradePermille: 80,
      thicknessMm: 500,
      headroomMm: profileMm.headroomMm,
      placementLimit: 4,
      topologyLimit: 4,
    };
    const inherited = { minMm: [-2000, 18000, -2000], maxMm: [2000, 19000, 2000] } as const;
    const fitted = withMeasuredRoadClearance(
      source,
      demand,
      { admits: () => true, beds: () => [], candidates: () => [], protectedSpace: [inherited] },
      window,
      live,
    );
    if (fitted.kind !== "Prepared") throw Error(fitted.reason);
    expect(fitted.survey.protectedSpace).toContainEqual(inherited);
    const lane = (y: number): RoadNetworkDemand => {
      const fromMm = [x - 500, y, z] as const;
      const toMm = [x + 500, y, z] as const;
      return {
        frame,
        required,
        widthMm: demand.widthMm,
        headroomMm: demand.headroomMm,
        gradePermille: demand.gradePermille,
        stops: [
          { id: from, atMm: fromMm },
          { id: to, atMm: toMm },
        ],
        links: [
          {
            id: id("crossing"),
            from,
            to,
            traffic: "both",
            mode: "level",
            mesh: buildPlanarRoadDeck({ frame, fromMm, toMm, widthMm: 1000, thicknessMm: 500 }),
          },
        ],
      };
    };
    // Both proposals really overlap the old road in XZ. Only the lower
    // proposal intrudes into its independently measured usable air volume.
    expect(fitted.survey.admits(lane(5500))).toBe(true);
    expect(fitted.survey.admits(lane(1500))).toBe(false);
    expect(readRoadClearance({ ...source }, profileMm)).toEqual({
      kind: "Unknown",
      reason: "Scope",
    });
    expect(readRoadClearance(source, { ...profileMm, minMm: [-half - 1, -half] })).toEqual({
      kind: "Unknown",
      reason: "Scope",
    });
    const limited = await openInstalledRoadOutlet(journal, outlet, live, { maxLookups: 1 });
    if (limited.kind !== "Ready") throw Error(limited.reason);
    expect(readRoadClearance(limited.source, profileMm)).toEqual(measured);
    expect(readRoadClearance(limited.source, profileMm)).toEqual({
      kind: "Unknown",
      reason: "BudgetExceeded",
    });

    const cold = recover().fork(id("resurvey"));
    const renewed = await discoverInstalledRoadOutlets(cold, live);
    if (renewed.kind !== "Discovered" || !renewed.outlets[0]) throw Error("Missing cold port");
    const read = await openInstalledRoadOutlet(cold, renewed.outlets[0], live);
    if (read.kind !== "Ready") throw Error(read.reason);
    expect(readRoadClearance(read.source, profileMm)).toEqual(measured);
    expect(journal.captureRootCheckpoint()).toEqual(checkpoint);
    journal.acquireWriter();
    expect(readRoadClearance(source, profileMm)).toEqual({ kind: "Unknown", reason: "Stale" });
    expect(fitted.survey.admits(lane(5500))).toBe(false);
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
