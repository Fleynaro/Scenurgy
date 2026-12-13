import { expect, it } from "vitest";
import {
  canonicalJson,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
  type Vec3,
} from "@scenurgy/contracts";
import { verifyGradeSlabMouth } from "@scenurgy/generation/routes/ramp";
import { sitePathLiftM, siteRoot, type Cell, type SiteSketch } from "@scenurgy/settlement-pack";
import { siteAuthority, siteDraft } from "@scenurgy/settlement-pack/specialists";
import {
  materializeNativeBridgeDeck,
  materializeNativeRoadRamp,
} from "@scenurgy/settlement-pack/transport/native-road-span";
import { WorldJournal } from "@scenurgy/world";
import {
  bundledSite,
  installPinnedSiteProviders,
} from "../../../apps/client/composition/site-installation";
import { nativeApproachCatalog } from "../../../apps/client/composition/site/native-approach.edition";
import { nativeStandardPins } from "../../../apps/client/composition/site/native-connect.edition";
import {
  nativeApproachGeneration,
  nativeApproachOwner,
  nativeApproachSite,
  restoreNativeApproach,
  reviewNativeApproach,
} from "../../../apps/client/composition/transport/native-approach";
import {
  nativeApproachDraft,
  nativeApproachSitePack,
  routeApproach,
  type NativeApproachDemand,
} from "../../../apps/client/composition/transport/native-approach-contract";
import { measureNativeApproach } from "../../../apps/client/composition/transport/native-approach-geometry";
import { measureNativeOverpass } from "../../../apps/client/composition/transport/native-overpass-geometry";
import { readIndexedRoadSite } from "../../../apps/client/composition/transport/grade-replay";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { splitRoadSheets } from "../../../apps/client/rendering/site/transport/streams";
import { withNativeContacts } from "../physics/native-contact-chamber";

const id = (s: string) => parseDurableId("graded-portal:" + s, "");
const stop = new AbortController().signal;
const cases = [
  {
    seed: 180537,
    size: 20,
    pitch: 4.5,
    rotate: false,
    end: 1,
    run: 16000,
    drop: 2000,
    grade: 125,
    rise: 4500,
    slab: 500,
    width: 2500,
  },
  {
    seed: 932281,
    size: 19,
    pitch: 5.25,
    rotate: true,
    end: -1,
    run: 12500,
    drop: 1250,
    grade: 100,
    rise: 5000,
    slab: 625,
    width: 2750,
  },
] as const;
type Case = (typeof cases)[number];

async function survey(profile: Case) {
  const map = (i: number, j: number): Cell => (profile.rotate ? [j, i] : [i, j]);
  const [kit, host] = await Promise.all([nativeApproachSite(), nativeApproachGeneration()]);
  const genesis = {
    world: id("world" + String(profile.seed)),
    timeline: id("root"),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(profile.seed),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const journal = new WorldJournal(genesis);
  const sketch: SiteSketch = {
    size: profile.size,
    cellSize: profile.pitch,
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    style: { period: 0.25, richness: 0.62, hue: 38 },
    items: [],
    links: [],
    samples: [],
    courses: [{ id: "retained", layer: "road", vertices: [map(3, 8), map(15, 8)] }],
  };
  const created = await host.handle(journal, siteDraft(genesis, sketch), stop);
  if (created.kind !== "Committed") throw Error(canonicalJson(created));
  const demand = {
    station: map(9, 8),
    lowerAxis: profile.rotate ? 1 : 0,
    lowerWidthMm: 2000,
    lowerHeadroomMm: 3875,
    lowerReachMm: 3750,
    upperWidthMm: profile.width,
    upperHeadroomMm: 2500,
    spanMm: profile.rotate ? 12000 : 16000,
    riseMm: profile.rise,
    slabMm: profile.slab,
    end: profile.end,
    approachRunMm: profile.run,
    approachDropMm: profile.drop,
    gradePermille: profile.grade,
  } as const satisfies NativeApproachDemand;
  return { kit, host, journal, genesis, demand };
}

it("links the exact opt-in and does not give ordinary Standard a ramp writer", async () => {
  const [pinned, standard] = await Promise.all([
    installPinnedSiteProviders(nativeStandardPins, [nativeApproachSitePack]),
    bundledSite(),
  ]);
  expect(pinned.metadata.lock).toBe(nativeApproachCatalog);
  expect(standard.metadata.packPin(routeApproach.namespace)).toBeUndefined();
});

it.each(cases)(
  "commits and cold-rebuilds one native grade into the upper tier; pitch $pitch",
  async (profile) => {
    const { host, journal, genesis, demand } = await survey(profile);
    const original = journal.captureRootCheckpoint();
    const command = canonicalJson(nativeApproachDraft(journal.head(), id("approach"), demand));
    const approved = await reviewNativeApproach(journal, command, stop);
    if (!approved) throw Error("No independent grade, shared cap or bearing evidence");
    expect(journal.captureRootCheckpoint()).toEqual(original);
    const committed = await host.handle(journal, command, stop, approved);
    if (committed.kind !== "Committed") throw Error(canonicalJson(committed));
    const owner = nativeApproachOwner(committed.outcome.hash);
    const saved = journal.captureRootCheckpoint();
    expect(saved.batches[0]).toEqual(original.batches[0]);
    expect(saved.batches[1]?.events.map(({ kind }) => kind)).toEqual([
      "Entity.Genesis",
      "Asset.Bind",
    ]);
    const recovered = WorldJournal.recover(genesis, structuredClone(saved));
    const cold = recovered.fork(id("read"));
    const proof = await restoreNativeApproach(cold, owner, stop);
    if (!proof) throw Error("Cold route was not independently remeasured");
    expect(proof.asset).toEqual(journal.read().asset(owner));
    expect(proof.terrain).toEqual(journal.read().asset(proof.terrain.owner));
    expect(proof.geometry.slice(0, 4).map(({ id }) => id)).toEqual([
      "deck",
      "bearing.first",
      "bearing.last",
      "approach",
    ]);
    const feet = proof.geometry.filter(({ id }) => id.startsWith("approach.bearing."));
    expect(feet.length).toBeGreaterThanOrEqual(2);

    const old = await readSiteSurfaces(proof.original, proof.plan, stop);
    const earth = old?.contacts.find((piece) => piece.owner === null);
    const sheets = earth && splitRoadSheets(proof.original, earth);
    if (!sheets) throw Error("Original lower tier not materialized");
    const [x, z] = demand.station.map((i) => (i + 0.5 - profile.size / 2) * profile.pitch);
    if (x === undefined || z === undefined) throw Error("Missing original street station");
    const point = (along: number, y: number, across = 0): Vec3 =>
      profile.rotate ? [x + along, y, z + across] : [x + across, y, z + along];
    const high = demand.riseMm / 1000;
    const lip = (demand.end * demand.spanMm) / 2000;
    for (const stream of ["geometry", "collision"] as const) {
      await withNativeContacts(
        {
          frame: proof.asset.frame,
          covered: { min: [-48, -1, -48], max: [48, 16, 48] },
          bodies: [
            { owner: proof.terrain.owner, contact: sheets.path[stream] },
            ...(stream === "geometry" ? proof.geometry : proof.contacts).map((contact) => ({
              owner,
              contact,
            })),
          ],
          profile: { radius: 0.2, height: 2, maxDistance: 20, endpointError: 1e-5 },
        },
        ({ ray, sweep }) => {
          for (const offset of [-0.06, 0.06, 1.25, demand.approachRunMm / 1500]) {
            const station = lip + demand.end * offset;
            for (const lateral of [-0.9, 0, 0.9]) {
              const expected =
                high - (Math.max(0, offset) * demand.approachDropMm) / demand.approachRunMm;
              const hit = ray(point(station, 8, lateral), point(station, 1, lateral));
              expect(hit).toMatchObject({ kind: "Hit", owner });
              if (hit.kind === "Hit")
                expect(Math.abs(hit.position[1] - expected)).toBeLessThan(0.001);
            }
          }
          const grade = demand.approachDropMm / demand.approachRunMm;
          const outer = lip + demand.end * 2.3;
          const bottom = high - 2.3 * grade - demand.slabMm / 1000;
          const underside = ray(point(outer, 0.5, 0.9), point(outer, bottom + 0.1, 0.9));
          expect(underside).toMatchObject({ kind: "Hit", owner });
          if (underside.kind === "Hit")
            expect(Math.abs(underside.position[1] - bottom)).toBeLessThan(0.001);
          const lower = ray(point(0, 1, 0), point(0, -0.1, 0));
          expect(lower).toMatchObject({ kind: "Hit", owner: proof.terrain.owner });
          if (lower.kind === "Hit")
            expect(Math.abs(lower.position[1] - sitePathLiftM)).toBeLessThan(0.0002);
          expect(sweep(point(0, 1.5, -3), point(0, 1.5, 3))).toMatchObject({ kind: "Clear" });
        },
      );
    }
    expect(recovered.captureRootCheckpoint()).toEqual(saved);
  },
  30_000,
);

it("atomically declines an excessive grade although the underlying overpass could stand", async () => {
  const { kit, host, journal, demand } = await survey(cases[0]);
  const req = canonicalJson(
    nativeApproachDraft(journal.head(), id("steep"), {
      ...demand,
      gradePermille: 100,
    }),
  );
  const before = journal.captureRootCheckpoint();
  expect(await reviewNativeApproach(journal, req, stop)).toBeUndefined();
  await expect(host.handle(journal, req, stop)).rejects.toMatchObject({ code: "Unauthorized" });
  expect(journal.captureRootCheckpoint()).toEqual(before);
  const snapshot = journal.snapshot();
  const admitted = await new GenerationGateway(
    kit.metadata,
    siteAuthority(snapshot.head, kit),
  ).admit(req);
  if (admitted.kind !== "Admitted") throw Error(canonicalJson(admitted));
  expect(await host.handle(journal, req, stop, { ...snapshot, hash: admitted.hash })).toEqual({
    kind: "Unresolved",
    reason: "RejectedAssignment",
  });
  expect(journal.captureRootCheckpoint().batches).toEqual(before.batches);
  expect(journal.read().byType(routeApproach.type, undefined, 4)).toEqual([]);
  expect(journal.receipt(id("steep"))?.kind).toBe("Cancelled");
}, 20_000);

it("refuses a broken native-only grade-cap attachment even where the top rim and visuals agree", async () => {
  const frame = id("joint-frame");
  const atMm = [5000, 4500, -2500] as const;
  const [deck, ramp] = await Promise.all([
    materializeNativeBridgeDeck({
      fromMm: [1000, 4500, -2500],
      toMm: atMm,
      widthMm: 2500,
      depthMm: 500,
      frame,
    }),
    materializeNativeRoadRamp({
      fromMm: atMm,
      toMm: [13000, 3500, -2500],
      widthMm: 2500,
      frame,
      lod: 0,
      section: { thickness: 0.5, gradeLimit: 0.125 },
    }),
  ]);
  if (deck.kind !== "Built" || ramp.kind !== "Built") throw Error("Bare Routes stock rejected");
  const port = { atMm, axis: 0, outward: 1, widthMm: 2500, depthMm: 500 } as const;
  expect(verifyGradeSlabMouth(deck.layer, ramp.layer, port)).toBe(true);
  const positions = ramp.layer.collision.positions.map((value, i, all) =>
    i % 3 === 1 && all[i - 1] === 5 && value === 4 ? value + 0.125 : value,
  );
  // This leaves the top rim exactly in place and keeps a closed body, but the
  // lost bottom shoulder of the native cap invalidates the whole grade joint.
  expect(
    verifyGradeSlabMouth(
      deck.layer,
      {
        ...ramp.layer,
        collision: { ...ramp.layer.collision, positions },
      },
      port,
    ),
  ).toBe(false);
});

it("cannot borrow a native foundation through a healthy visual approach floor", async () => {
  const { kit, journal, demand } = await survey(cases[0]);
  const { head, view } = journal.snapshot();
  const indexed = await readIndexedRoadSite(
    journal,
    kit,
    () => journal.head() === head && journal.read() === view,
    stop,
    true,
  );
  const [original] = view.byType(siteRoot, undefined, 2);
  const terrain = original && view.asset(original.id);
  if (!indexed || !terrain) throw Error("Missing original indexed ground");
  const owner = id("no-outer-native-foundations");
  expect(await measureNativeApproach(indexed, terrain, owner, demand, stop)).toBeDefined();
  const ground = indexed.sheets.ground;
  // Raise only the contact floor near the far end of this approach projection.
  // The original lower road, both central bearings, and all optical triangles
  // and dry tile labels are unchanged. The falsely clear appearance must not pass.
  const placements = ground.collision.positions.map((y, i, all) =>
    i % 3 === 1 && Number(all[i + 1]) > 10 ? y + 0.125 : y,
  );
  const missing = {
    ...indexed,
    sheets: {
      ...indexed.sheets,
      ground: { ...ground, collision: { ...ground.collision, positions: placements } },
    },
  };
  const {
    end: _end,
    approachRunMm: _run,
    approachDropMm: _drop,
    gradePermille: _grade,
    ...onlyCrossing
  } = demand;
  expect(await measureNativeOverpass(missing, terrain, owner, onlyCrossing, stop)).toBeDefined();
  expect(await measureNativeApproach(missing, terrain, owner, demand, stop)).toBeUndefined();
}, 20_000);
