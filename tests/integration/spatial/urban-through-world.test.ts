import { expect, it } from "vitest";
import {
  canonicalJson,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
  type Vec3,
} from "@scenurgy/contracts";
import { siteRoot, sitePathLiftM, type Cell, type SiteSketch } from "@scenurgy/settlement-pack";
import { siteAuthority, siteDraft, restoreSite } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";

import { readIndexedRoadSite } from "../../../apps/client/composition/transport/grade-replay";
import { measureNativeGroundLink } from "../../../apps/client/composition/transport/native-ground-link-geometry";
import { signedSurvey } from "./urban-survey";
import { planSiteFrontier, supportsDryApproaches } from "@scenurgy/settlement-pack/frontier";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import { urbanThroughCatalog } from "../../../apps/client/composition/site/urban-overpass.edition";
import { restoreUrbanOverpass } from "../../../apps/client/composition/transport/urban-overpass";
import {
  measureUrbanThrough,
  urbanThroughGeneration,
  urbanThroughSite,
  restoreUrbanThrough,
  reviewUrbanThrough,
  urbanThroughOwner,
} from "../../../apps/client/composition/transport/urban-through";
import {
  urbanThroughDraft,
  routeThrough,
  type UrbanThroughDemand,
} from "../../../apps/client/composition/transport/urban-through/contract";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { splitRoadSheets } from "../../../apps/client/rendering/site/transport/streams";
import { withNativeContacts } from "../physics/native-contact-chamber";
import { inspectLanes } from "../settlement/street-lanes";

const id = (s: string) => parseDurableId("through-world:" + s, "");
const stop = new AbortController().signal;

const cases = [
  { seed: 51191, pitch: 9, size: 23, rotate: false, width: 3000, apartments: 7, shops: 3 },
  { seed: 827, pitch: 8.5, size: 23, rotate: true, width: 2500, apartments: 4, shops: 2 },
] as const;
type Profile = Omit<(typeof cases)[number], "seed"> & { readonly seed: number };

async function survey(profile: Profile, extra = false, populated = true) {
  const { pitch, size, rotate, width, apartments, shops } = profile;
  const xy = (x: number, z: number): Cell => (rotate ? [z, x] : [x, z]);
  const [kit, host] = await Promise.all([urbanThroughSite(), urbanThroughGeneration()]);
  const genesis = {
    world: id("urban"),
    timeline: id("root"),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(profile.seed),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const journal = new WorldJournal(genesis);
  const site: SiteSketch = {
    size,
    cellSize: pitch,
    relief: 0,
    vegetation: 0,
    lakes: 0,
    rivers: 0,
    style: { period: rotate ? 0.36 : 0.8, richness: 0.4, hue: rotate ? 45 : 192 },
    items: [{ id: "lamp", form: "lamp", pin: xy(2, 15) }],
    links: [],
    samples: [],
    courses: [
      { id: "public", layer: "road", vertices: [xy(0, 10), xy(22, 10)] },
      // The bow is a separate dry retained course, not an authored
      // transition or two new lower assets. The interior ends face each
      // other across the original signed arm on different run lengths.
      {
        id: "bow",
        layer: "road",
        vertices: [xy(10, 4), xy(10, 2), xy(19, 2), xy(19, 18), xy(10, 18), xy(10, 15)],
      },
      ...(extra
        ? [{ id: "other", layer: "road" as const, vertices: [xy(5, 13), xy(17, 13)] }]
        : []),
    ],
    ...(populated && {
      frontages: [
        {
          id: "residents",
          type: "built:MultiFamily",
          min: xy(-50, -12),
          end: xy(-2, 34),
          count: [apartments, apartments],
          floors: [3, 5],
        },
        {
          id: "work",
          collectorLane: rotate ? 2.8 : 3.25,
          type: "built:Shop",
          min: xy(-50, -12),
          end: xy(-2, 34),
          count: [shops, shops],
        },
      ],
    }),
  };
  const result = await host.handle(journal, siteDraft(genesis, site), stop);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  const demand = {
    station: xy(10, 10),
    lowerAxis: rotate ? 1 : 0,
    lowerWidthMm: width,
    lowerHeadroomMm: 3875,
    lowerReachMm: 3750,
    upperWidthMm: width,
    upperHeadroomMm: 3000,
    spanMm: 16000,
    riseMm: 4500,
    slabMm: 500,
    gradePermille: 145,
  } as const satisfies UrbanThroughDemand;
  return { kit, host, journal, genesis, demand };
}

it.each(cases)(
  "links two real approaches above a populated district arm and retains its sidewalks, pitch $pitch",
  async (profile) => {
    const { kit, host, journal, genesis, demand } = await survey(profile);
    const prior = await restoreSite(journal, undefined, kit);
    const field = planSiteFrontier(prior.request, prior.plan, kit.stock, kit);
    if (field.kind !== "Planned") throw Error("Missing district before publication");
    expect(field.plan.districts?.filter((p) => p.item.form === "built:Apartments")).toHaveLength(
      profile.apartments,
    );
    expect(field.plan.districts?.filter((p) => p.item.form === "built:Shop")).toHaveLength(
      profile.shops,
    );
    expect(prior.plan.placed.find((p) => p.id === "lamp")?.at).toEqual(
      profile.rotate ? [15, 2] : [2, 15],
    );
    const before = await signedSurvey(field);
    const original = journal.captureRootCheckpoint();
    const command = canonicalJson(urbanThroughDraft(journal.head(), id("span"), demand));
    const review = await reviewUrbanThrough(journal, command, stop);
    if (!review) throw Error("The actual old traffic clearance or a supported seat did not verify");
    expect(journal.captureRootCheckpoint()).toEqual(original);
    expect((await bundledSite()).metadata.packPin(routeThrough.namespace)).toBeUndefined();
    const accepted = await host.handle(journal, command, stop, review);
    if (accepted.kind !== "Committed") throw Error(canonicalJson(accepted));
    const owner = urbanThroughOwner(accepted.outcome.hash);
    const checkpoint = journal.captureRootCheckpoint();
    expect(checkpoint.batches[0]).toEqual(original.batches[0]);
    expect(checkpoint.batches[1]?.events.map(({ kind }) => kind)).toEqual([
      "Entity.Genesis",
      "Asset.Bind",
    ]);
    const cold = WorldJournal.recover(genesis, structuredClone(checkpoint));
    const fork = cold.fork(id("view"));
    const proof = await restoreUrbanThrough(fork, owner, stop);
    if (!proof?.request) throw Error("Missing exact retained upper crossing");
    expect(proof.plan).toEqual(prior.plan);
    const replay = planSiteFrontier(proof.request, proof.plan, kit.stock, kit);
    if (replay.kind !== "Planned") throw Error("Missing district after restore");
    expect(await signedSurvey(replay)).toEqual(before);
    // Original Site readers must still refuse arbitrary additional occupancy.
    await expect(restoreSite(cold, undefined, kit)).rejects.toThrow(
      "Unverified external occupancy at signed frontage",
    );
    expect(await restoreUrbanThrough(fork, proof.terrain.owner, stop)).toBeUndefined();
    expect(journal.head().catalog).toBe(urbanThroughCatalog);
    expect(proof.asset).toEqual(journal.read().asset(owner));
    expect(fork.read().asset(proof.terrain.owner)).toEqual(
      journal.read().asset(proof.terrain.owner),
    );
    expect(proof.terrain.owner).not.toBe(owner);
    expect(proof.geometry.map((draw) => draw.id)).toEqual([
      "deck",
      "bearing.first",
      "bearing.last",
      "grounded.first",
      "grounded.last",
    ]);

    expect(await restoreUrbanOverpass(fork, owner, stop)).toBeUndefined();
    const grid = replay.plan.blockStreets?.[0];
    if (!grid) throw Error("Missing original street system");
    // This reads both original car lanes, both walks, curbs and occupied
    // landings across every signed collector page at near and far LOD.
    const lane = profile.rotate ? 2.8 : 3.25;
    expect(grid.collectorLane).toEqual(lane);
    expect(await inspectLanes(replay, grid, demand.lowerAxis, lane)).toBeGreaterThan(10);
    const old = await readSiteSurfaces(proof.original, proof.plan, stop);
    const earth = old?.contacts.find((piece) => piece.owner === null);
    const sheets = earth && splitRoadSheets(proof.original, earth);
    if (!sheets) throw Error("Missing old ground and pavement");
    expect(supportsDryApproaches(replay, proof.original, earth)).toBe(true);

    // Locate the two ends independently from old course endpoints. This
    // section is deliberately asymmetric, so mirroring the first slope or
    // stopping at either bridge edge gives a discontinuity.
    const { pitch, rotate } = profile;
    const centre = -pitch;
    const a = Math.fround((-7 + 0.247) * pitch),
      b = Math.fround((4 - 0.247) * pitch);
    const lo = centre - 8,
      hi = centre + 8;
    const rise = 4.5 - sitePathLiftM;
    const slope1 = rise / (lo - a),
      slope2 = rise / (b - hi);
    expect(1000 * slope1).toBeLessThan(115);
    expect(1000 * slope2).toBeGreaterThan(115);
    expect(1000 * slope2).toBeLessThan(demand.gradePermille);
    const height = (t: number) =>
      Math.max(sitePathLiftM, 4.5 - Math.max(0, (lo - t) * slope1, (t - hi) * slope2));
    const point = (along: number, y: number, offset: number): Vec3 =>
      rotate ? [along, y, centre + offset] : [centre + offset, y, along];
    const lower = (along: number, y: number, offset: number): Vec3 =>
      rotate ? [centre + offset, y, along] : [along, y, centre + offset];
    for (const stream of ["geometry", "collision"] as const) {
      const upper = stream === "geometry" ? proof.geometry : proof.contacts;
      await withNativeContacts(
        {
          frame: proof.asset.frame,
          covered: { min: [-110, -4, -110], max: [110, 12, 110] },
          bodies: [
            { owner: proof.terrain.owner, contact: sheets.path[stream] },
            { owner: proof.terrain.owner, contact: sheets.ground[stream] },
            ...upper.map((contact) => ({ owner, contact })),
          ],
          profile: { radius: 0.23, height: 2, maxDistance: 32, endpointError: 1e-5 },
        },
        ({ ray, sweep }) => {
          for (const offset of [-0.7, 0, 0.7]) {
            // Retained pavement, first wedge, deck, second wedge and the
            // opposite pavement must form one traversable physical sequence.
            for (const t of [
              a - 0.1,
              a + 0.1,
              (a + lo) / 2,
              lo - 0.1,
              lo + 0.1,
              centre,
              hi - 0.1,
              hi + 0.1,
              (b + hi) / 2,
              b - 0.1,
              b + 0.1,
            ]) {
              const y = height(t),
                hit = ray(point(t, y + 1, offset), point(t, y - 0.1, offset));
              expect(hit).toMatchObject({
                kind: "Hit",
                owner: t < a || t > b ? proof.terrain.owner : owner,
              });
              if (hit.kind === "Hit") expect(Math.abs(hit.position[1] - y)).toBeLessThan(0.0005);
            }
            const stops = [a - 1, a, (a + lo) / 2, lo, hi, (b + hi) / 2, b, b + 1];
            for (const [i, start] of stops.entries()) {
              const end = stops[i + 1];
              if (end === undefined) continue;
              const from = point(start, height(start) + 1.2, offset),
                to = point(end, height(end) + 1.2, offset);
              expect(sweep(from, to)).toMatchObject({ kind: "Clear" });
              expect(sweep(to, from)).toMatchObject({ kind: "Clear" });
            }
            // The second route must neither acquire a seal nor be erased
            // when the upper one is built. Test the lower right-of-way from
            // the original public outlet to beyond the overpass.
            for (let u = -11.3 * pitch; u < centre + 3; u += 20) {
              const v = Math.min(centre + 3, u + 20);
              expect(sweep(lower(u, 1.4, offset), lower(v, 1.4, offset))).toMatchObject({
                kind: "Clear",
              });
            }
            const base = ray(lower(centre + 0.23, 1, offset), lower(centre + 0.23, -0.2, offset));
            expect(base).toMatchObject({ kind: "Hit", owner: proof.terrain.owner });
            const underside = ray(
              lower(centre + 0.23, 0.5, offset),
              lower(centre + 0.23, 4.25, offset),
            );
            expect(underside).toMatchObject({ kind: "Hit", owner });
            if (base.kind === "Hit" && underside.kind === "Hit")
              expect(underside.position[1] - base.position[1]).toBeCloseTo(3.955, 3);
          }
        },
      );
    }
  },
  45000,
);
async function attemptRefusal(
  bundle: Awaited<ReturnType<typeof survey>>,
  demand: UrbanThroughDemand,
  key: string,
) {
  const { kit, host, journal } = bundle;
  const before = journal.captureRootCheckpoint();
  const command = canonicalJson(urbanThroughDraft(journal.head(), id(key), demand));
  expect(await reviewUrbanThrough(journal, command, stop)).toBeUndefined();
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
  expect(journal.read().byType(routeThrough.type, undefined, 4)).toEqual([]);
  expect(journal.receipt(id(key))?.kind).toBe("Cancelled");
}

it("refuses a traversable first ramp when only the opposite end is too steep", async () => {
  const bundle = await survey(cases[0]);
  await attemptRefusal(bundle, { ...bundle.demand, gradePermille: 115 }, "grade");
}, 30000);
it("does not jump over an occupied second approach to find a more distant stop", async () => {
  const bundle = await survey(cases[1], true);
  await attemptRefusal(bundle, bundle.demand, "block");
}, 30000);
it("does not subtract the bed height in place of the actual lower pavement", async () => {
  const bundle = await survey(cases[1]);
  await attemptRefusal(bundle, { ...bundle.demand, lowerHeadroomMm: 4000 }, "height");
}, 30000);
it("does not claim this edition for an empty district", async () => {
  const bundle = await survey(cases[0], false, false);
  await attemptRefusal(bundle, bundle.demand, "empty");
}, 30000);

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

it("never pools the intact rendered soil with a missing native seat on the farther approach", async () => {
  const bundle = await survey(cases[0]);
  const { source, terrain } = await observed(bundle);
  const owner = id("bed");
  expect(await measureUrbanThrough(source, terrain, owner, bundle.demand, stop)).toBeDefined();
  const { ground } = source.sheets;
  // Only positive Z native soil well past the deck, short of the
  // opposite stub. All old paving, the whole lower aisle, the first
  // bank, both bearings and all visible triangles are unchanged.
  const positions = ground.collision.positions.map((v, i, a) =>
    i % 3 === 1 && Number(a[i + 1]) > 11 && Number(a[i + 1]) < 23 ? v - 0.125 : v,
  );
  const broken = {
    ...source,
    sheets: {
      ...source.sheets,
      ground: { ...ground, collision: { ...ground.collision, positions } },
    },
  };
  expect(
    await measureNativeGroundLink(
      broken,
      terrain,
      owner,
      { ...bundle.demand, terminal: [10, 4] },
      stop,
    ),
  ).toBeDefined();
  expect(await measureUrbanThrough(broken, terrain, owner, bundle.demand, stop)).toBeUndefined();
  const controller = new AbortController();
  controller.abort();
  await expect(
    measureUrbanThrough(source, terrain, owner, bundle.demand, controller.signal),
  ).rejects.toMatchObject({ name: "AbortError" });
}, 30000);
