import { expect, it } from "vitest";
import {
  canonicalJson,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
  type Vec3,
} from "@scenurgy/contracts";
import { sitePathLiftM, siteRoot, type Cell, type SiteSketch } from "@scenurgy/settlement-pack";
import { siteAuthority, siteDraft } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import {
  bundledSite,
  installPinnedSiteProviders,
} from "../../../apps/client/composition/site-installation";
import { nativeStandardPins } from "../../../apps/client/composition/site/native-connect.edition";
import { nativeGroundLinkCatalog } from "../../../apps/client/composition/site/native-ground-link.edition";
import {
  nativeGroundLinkDraft,
  nativeGroundLinkSitePack,
  routeGround,
  type NativeGroundLinkDemand,
} from "../../../apps/client/composition/transport/native-ground-link-contract";
import { measureNativeGroundLink } from "../../../apps/client/composition/transport/native-ground-link-geometry";
import {
  nativeGroundLinkGeneration,
  nativeGroundLinkOwner,
  nativeGroundLinkSite,
  restoreNativeGroundLink,
  reviewNativeGroundLink,
} from "../../../apps/client/composition/transport/native-ground-link";
import { readIndexedRoadSite } from "../../../apps/client/composition/transport/grade-replay";
import { measureNativeOverpass } from "../../../apps/client/composition/transport/native-overpass-geometry";
import { nominateSitePavementEnd } from "../../../apps/client/composition/transport/pavement-ends";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { splitRoadSheets } from "../../../apps/client/rendering/site/transport/streams";
import { withNativeContacts } from "../physics/native-contact-chamber";

const id = (s: string) => parseDurableId("native-ground-link:" + s, "");
const stop = new AbortController().signal;
const examples = [
  {
    seed: 252719,
    pitch: 4.5,
    size: 32,
    swap: false,
    cross: [15, 13],
    feeder: [
      [15, 24],
      [15, 27],
      [23, 27],
      [23, 13],
    ],
    grade: 125,
    span: 16000,
    width: 2000,
    rise: 4500,
    slab: 500,
  },
  {
    seed: 873029,
    pitch: 5.25,
    size: 29,
    swap: true,
    cross: [13, 15],
    feeder: [
      [13, 4],
      [13, 2],
      [22, 2],
      [22, 15],
    ],
    grade: 100,
    span: 12000,
    width: 2250,
    rise: 5000,
    slab: 625,
  },
] as const;
type Example = (typeof examples)[number];

async function survey(example: Example, occupied = false) {
  const map = ([x, z]: Cell): Cell => (example.swap ? [z, x] : [x, z]);
  const [kit, host] = await Promise.all([nativeGroundLinkSite(), nativeGroundLinkGeneration()]);
  const genesis = {
    world: id("world-" + String(example.seed)),
    timeline: id("main"),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(example.seed),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const journal = new WorldJournal(genesis);
  const lowerRow = example.cross[1];
  const courses: SiteSketch["courses"] = [
    { id: "through-road", layer: "road", vertices: [map([4, lowerRow]), map([25, lowerRow])] },
    { id: "lower-feeder", layer: "road", vertices: example.feeder.map(map) },
    // An independent existing cross-street physically fills the middle of
    // the proposed uphill footprint, but never the central flyover.
    ...(occupied
      ? [
          {
            id: "preserved-traffic",
            layer: "road" as const,
            vertices: [map([11, 19]), map([18, 19])],
          },
        ]
      : []),
  ];
  const sketch: SiteSketch = {
    size: example.size,
    cellSize: example.pitch,
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    style: { period: 0.52, richness: 0.62, hue: 28 },
    items: [],
    links: [],
    samples: [],
    courses,
  };
  const initial = await host.handle(journal, siteDraft(genesis, sketch), stop);
  if (initial.kind !== "Committed") throw Error(canonicalJson(initial));
  const demand = {
    terminal: map(example.feeder[0]),
    station: map(example.cross),
    lowerAxis: example.swap ? 1 : 0,
    lowerWidthMm: 2000,
    lowerHeadroomMm: 3875,
    lowerReachMm: 3750,
    upperWidthMm: example.width,
    upperHeadroomMm: 2500,
    spanMm: example.span,
    riseMm: example.rise,
    slabMm: example.slab,
    gradePermille: example.grade,
  } as const satisfies NativeGroundLinkDemand;
  return { kit, host, journal, genesis, demand, map };
}

it("links only the exact retained-gateway catalog, not Standard", async () => {
  const [expected, active] = await Promise.all([
    installPinnedSiteProviders(nativeStandardPins, [nativeGroundLinkSitePack]),
    bundledSite(),
  ]);
  expect(expected.metadata.lock).toBe(nativeGroundLinkCatalog);
  expect(active.metadata.packPin(routeGround.namespace)).toBeUndefined();
});

it.each(examples)(
  "commits a grounded link with both grade seams and cold native support: $pitch",
  async (example) => {
    const { host, journal, genesis, demand, map } = await survey(example);
    const original = journal.captureRootCheckpoint();
    const request = canonicalJson(nativeGroundLinkDraft(journal.head(), id("connect"), demand));
    const approved = await reviewNativeGroundLink(journal, request, stop);
    if (!approved) throw Error("A real lower mouth, upper cut or supported grade did not verify");
    expect(journal.captureRootCheckpoint()).toEqual(original);
    const result = await host.handle(journal, request, stop, approved);
    if (result.kind !== "Committed") throw Error(canonicalJson(result));
    const owner = nativeGroundLinkOwner(result.outcome.hash);
    const saved = journal.captureRootCheckpoint();
    expect(saved.batches[0]).toEqual(original.batches[0]);
    expect(saved.batches[1]?.events.map(({ kind }) => kind)).toEqual([
      "Entity.Genesis",
      "Asset.Bind",
    ]);
    const replay = WorldJournal.recover(genesis, structuredClone(saved));
    const restored = await restoreNativeGroundLink(replay.fork(id("cold")), owner, stop);
    if (!restored) throw Error("No cold route");
    expect(restored.asset).toEqual(journal.read().asset(owner));
    expect(restored.terrain).toEqual(journal.read().asset(restored.terrain.owner));
    expect(restored.geometry.map(({ id }) => id)).toEqual([
      "deck",
      "bearing.first",
      "bearing.last",
      "grounded.approach",
    ]);

    const slope = nominateSitePavementEnd(
      restored.plan,
      demand.terminal,
      demand.upperWidthMm,
      demand.upperHeadroomMm,
    );
    const site = await readSiteSurfaces(restored.original, restored.plan, stop);
    const originalRoot = site?.contacts.find(({ owner }) => owner === null);
    const sheets = originalRoot && splitRoadSheets(restored.original, originalRoot);
    if (!slope || !sheets) throw Error("Actual original endpoint not found");
    const { outward, rimM } = slope.profile;
    const [sx, sz] = demand.station;
    const station = (v: number) => (v + 0.5 - example.size / 2) * example.pitch;
    const point = (advance: number, y: number, across = 0): Vec3 =>
      example.swap
        ? [rimM[0] + outward * advance, y, rimM[2] + across]
        : [rimM[0] + across, y, rimM[2] + outward * advance];
    const centre = example.swap ? station(sx) : station(sz);
    const lowerM = example.swap ? rimM[0] : rimM[2];
    const run = (centre - lowerM) * outward - demand.spanMm / 2000;
    const level = demand.riseMm / 1000;
    const grade = (level - rimM[1]) / run;
    expect(grade).toBeGreaterThanOrEqual(0.09);
    expect(grade).toBeLessThanOrEqual(demand.gradePermille / 1000);
    const height = (t: number) => rimM[1] + grade * Math.min(run, Math.max(0, t));
    const crossings = [
      -0.6,
      0.06,
      run * 0.2,
      run * 0.4,
      run * 0.6,
      run * 0.8,
      run - 0.06,
      run + 0.6,
    ];
    for (const stream of ["geometry", "collision"] as const) {
      await withNativeContacts(
        {
          frame: restored.asset.frame,
          covered: { min: [-70, -4, -70], max: [70, 14, 70] },
          bodies: [
            { owner: restored.terrain.owner, contact: sheets.path[stream] },
            ...(stream === "geometry" ? restored.geometry : restored.contacts).map((contact) => ({
              owner,
              contact,
            })),
          ],
          profile: { radius: 0.23, height: 2, maxDistance: 20, endpointError: 1e-5 },
        },
        ({ ray, sweep }) => {
          for (const t of crossings) {
            for (const lateral of [-0.7, 0, 0.7]) {
              const hit = ray(point(t, 8, lateral), point(t, -0.1, lateral));
              expect(hit).toMatchObject({
                kind: "Hit",
                owner: t < 0 ? restored.terrain.owner : owner,
              });
              if (hit.kind === "Hit")
                expect(Math.abs(hit.position[1] - height(t))).toBeLessThan(0.001);
            }
          }
          for (const [i, t] of crossings.entries()) {
            const next = crossings[i + 1];
            if (next !== undefined)
              expect(
                sweep(point(t, height(t) + 1.55), point(next, height(next) + 1.55)),
              ).toMatchObject({ kind: "Clear" });
          }
          // Its old lower feeder physically leads back to the other street
          // outside the crossing; the underpass itself is not overlaid.
          for (const entry of example.feeder.slice(1)) {
            const [x, z] = map(entry);
            expect(ray([station(x), 1, station(z)], [station(x), -0.1, station(z)])).toMatchObject({
              kind: "Hit",
              owner: restored.terrain.owner,
            });
          }
          const lower = point(run + demand.spanMm / 2000, 0, 0);
          const soilRoad = ray([lower[0], 1, lower[2]], [lower[0], -0.1, lower[2]]);
          expect(soilRoad).toMatchObject({ kind: "Hit", owner: restored.terrain.owner });
          if (soilRoad.kind === "Hit")
            expect(Math.abs(soilRoad.position[1] - sitePathLiftM)).toBeLessThan(0.0002);
          expect(
            sweep(
              point(run + demand.spanMm / 2000, 1.6, -3),
              point(run + demand.spanMm / 2000, 1.6, 3),
            ),
          ).toMatchObject({ kind: "Clear" });
        },
      );
    }
    expect(replay.captureRootCheckpoint()).toEqual(saved);
  },
  30_000,
);

async function attemptRefusal(
  bundle: Awaited<ReturnType<typeof survey>>,
  demand: NativeGroundLinkDemand,
  key: string,
) {
  const { kit, host, journal } = bundle;
  const before = journal.captureRootCheckpoint();
  const command = canonicalJson(nativeGroundLinkDraft(journal.head(), id(key), demand));
  expect(await reviewNativeGroundLink(journal, command, stop)).toBeUndefined();
  await expect(host.handle(journal, command, stop)).rejects.toMatchObject({ code: "Unauthorized" });
  expect(journal.captureRootCheckpoint()).toEqual(before);
  const snapshot = journal.snapshot();
  const admitted = await new GenerationGateway(
    kit.metadata,
    siteAuthority(snapshot.head, kit),
  ).admit(command);
  if (admitted.kind !== "Admitted") throw Error(canonicalJson(admitted));
  expect(await host.handle(journal, command, stop, { ...snapshot, hash: admitted.hash })).toEqual({
    kind: "Unresolved",
    reason: "RejectedAssignment",
  });
  expect(journal.captureRootCheckpoint().batches).toEqual(before.batches);
  expect(journal.read().byType(routeGround.type, undefined, 4)).toEqual([]);
  expect(journal.receipt(id(key))?.kind).toBe("Cancelled");
}

it("atomically declines too steep a route to the unchanged free lower end", async () => {
  const bundle = await survey(examples[0]);
  await attemptRefusal(bundle, { ...bundle.demand, gradePermille: 80 }, "steep");
}, 20_000);

async function observed(bundle: Awaited<ReturnType<typeof survey>>) {
  const { kit, journal } = bundle;
  const { head, view } = journal.snapshot();
  const source = await readIndexedRoadSite(
    journal,
    kit,
    () => journal.head() === head && journal.read() === view,
    stop,
    true,
  );
  const [old] = view.byType(siteRoot, undefined, 2);
  const terrain = old && view.asset(old.id);
  if (!source || !terrain) throw Error("Missing original signed world");
  return { source, terrain };
}

it("never consumes an independently retained cross-street halfway up the proposed earthwork", async () => {
  const bundle = await survey(examples[0], true);
  const { source, terrain } = await observed(bundle);
  const { terminal: _terminal, gradePermille: _grade, ...crossing } = bundle.demand;
  expect(await measureNativeOverpass(source, terrain, id("probe"), crossing, stop)).toBeDefined();
  await attemptRefusal(bundle, bundle.demand, "occupied");
}, 24_000);

it("requires independent native ground over the entire approach, not just two good rims", async () => {
  const bundle = await survey(examples[0]);
  const { source, terrain } = await observed(bundle);
  const owner = id("shifted-mid-bed");
  expect(await measureNativeGroundLink(source, terrain, owner, bundle.demand, stop)).toBeDefined();
  const { ground } = source.sheets;
  // Shift only the native soil well past the deck supports but before the
  // lower rim, leaving the rendered slab and every old paving face intact.
  const positions = ground.collision.positions.map((v, i, a) =>
    i % 3 === 1 && Number(a[i + 1]) > 10 && Number(a[i + 1]) < 24 ? v - 0.125 : v,
  );
  const missing = {
    ...source,
    sheets: {
      ...source.sheets,
      ground: { ...ground, collision: { ...ground.collision, positions } },
    },
  };
  expect(
    await measureNativeGroundLink(missing, terrain, owner, bundle.demand, stop),
  ).toBeUndefined();
}, 20_000);
