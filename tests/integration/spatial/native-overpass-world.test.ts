import { expect, it } from "vitest";
import {
  canonicalJson,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
  type Vec3,
} from "@scenurgy/contracts";
import { sitePathLiftM, type Cell, type SiteSketch } from "@scenurgy/settlement-pack";
import { siteAuthority, siteDraft } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import { nativeOverpassCatalog } from "../../../apps/client/composition/site/native-overpass.edition";
import {
  nativeOverpassGeneration,
  nativeOverpassOwner,
  nativeOverpassSite,
  restoreNativeOverpass,
  reviewNativeOverpass,
} from "../../../apps/client/composition/transport/native-overpass";
import {
  nativeOverpassDraft,
  routeOverpass,
  type NativeOverpassDemand,
} from "../../../apps/client/composition/transport/native-overpass-contract";
import { measureNativeOverpass } from "../../../apps/client/composition/transport/native-overpass-geometry";
import { readIndexedRoadSite } from "../../../apps/client/composition/transport/grade-replay";
import { siteRoot } from "@scenurgy/settlement-pack";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { splitRoadSheets } from "../../../apps/client/rendering/site/transport/streams";
import { withNativeContacts } from "../physics/native-contact-chamber";

const id = (s: string) => parseDurableId("flyover-world:" + s, "");
const stop = new AbortController().signal;
const scenes = [
  { seed: 379681, pitch: 4.5, size: 20, rotate: false, span: 16000, width: 2500 },
  { seed: 723201, pitch: 5.25, size: 19, rotate: true, span: 12000, width: 2250 },
] as const;
type Profile = (typeof scenes)[number];

async function survey(profile: Profile) {
  const { pitch, size, rotate, span, width } = profile;
  const xy = (x: number, z: number): Cell => (rotate ? [z, x] : [x, z]);
  const [kit, host] = await Promise.all([nativeOverpassSite(), nativeOverpassGeneration()]);
  const genesis = {
    world: id("place"),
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
    rivers: 0,
    lakes: 0,
    style: { period: 0.6, richness: 0.43, hue: 45 },
    items: [],
    links: [],
    samples: [],
    courses: [{ id: "lower", layer: "road", vertices: [xy(3, 8), xy(15, 8)] }],
  };
  const result = await host.handle(journal, siteDraft(genesis, site), stop);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  const demand = {
    station: xy(9, 8),
    lowerAxis: rotate ? 1 : 0,
    lowerWidthMm: 2000,
    lowerHeadroomMm: 3875,
    lowerReachMm: 3750,
    upperWidthMm: width,
    upperHeadroomMm: 3000,
    spanMm: span,
    riseMm: 4500,
    slabMm: 500,
  } as const satisfies NativeOverpassDemand;
  return { kit, host, journal, genesis, demand };
}

it.each(scenes)(
  "publishes a true independent upper span over indexed old pavement, pitch $pitch",
  async (profile) => {
    const { host, journal, genesis, demand } = await survey(profile);
    const original = journal.captureRootCheckpoint();
    const command = canonicalJson(nativeOverpassDraft(journal.head(), id("span"), demand));
    const review = await reviewNativeOverpass(journal, command, stop);
    if (!review) throw Error("The actual old traffic clearance or a supported seat did not verify");
    expect(journal.captureRootCheckpoint()).toEqual(original);
    expect((await bundledSite()).metadata.packPin(routeOverpass.namespace)).toBeUndefined();
    const accepted = await host.handle(journal, command, stop, review);
    if (accepted.kind !== "Committed") throw Error(canonicalJson(accepted));
    const owner = nativeOverpassOwner(accepted.outcome.hash);
    const checkpoint = journal.captureRootCheckpoint();
    expect(checkpoint.batches[0]).toEqual(original.batches[0]);
    expect(checkpoint.batches[1]?.events.map(({ kind }) => kind)).toEqual([
      "Entity.Genesis",
      "Asset.Bind",
    ]);
    const cold = WorldJournal.recover(genesis, structuredClone(checkpoint));
    const fork = cold.fork(id("view"));
    const proof = await restoreNativeOverpass(fork, owner, stop);
    if (!proof) throw Error("Missing exact retained upper crossing");
    expect(journal.head().catalog).toBe(nativeOverpassCatalog);
    expect(proof.asset).toEqual(journal.read().asset(owner));
    expect(fork.read().asset(proof.terrain.owner)).toEqual(
      journal.read().asset(proof.terrain.owner),
    );
    expect(proof.terrain.owner).not.toBe(owner);
    expect(proof.geometry.map((draw) => draw.id)).toEqual([
      "deck",
      "bearing.first",
      "bearing.last",
    ]);

    // An independent physical oracle sees the original lower pavement and the
    // new actual slab/bearings simultaneously, using each materialization.
    const old = await readSiteSurfaces(proof.original, proof.plan, stop);
    const earth = old?.contacts.find((piece) => piece.owner === null);
    const path = earth && splitRoadSheets(proof.original, earth)?.path;
    if (!path) throw Error("Missing actual retained lower road triangles");
    const [sx, sz] = demand.station;
    const center = (i: number) => (i + 0.5 - profile.size / 2) * profile.pitch;
    const point = (dx: number, y: number, across: number): Vec3 =>
      profile.rotate
        ? [center(sx) + across, y, center(sz) + dx]
        : [center(sx) + dx, y, center(sz) + across];
    for (const stream of ["geometry", "collision"] as const) {
      const upperParts = stream === "geometry" ? proof.geometry : proof.contacts;
      await withNativeContacts(
        {
          frame: proof.asset.frame,
          covered: { min: [-48, -4, -48], max: [48, 12, 48] },
          bodies: [
            { owner: proof.terrain.owner, contact: path[stream] },
            ...upperParts.map((contact) => ({ owner, contact })),
          ],
          profile: { radius: 0.23, height: 3, maxDistance: 20, endpointError: 1e-5 },
        },
        ({ ray, sweep }) => {
          for (const offset of [-0.7, 0, 0.7]) {
            for (const across of [-0.7, 0, 0.7]) {
              const old = ray(point(offset, 1, across), point(offset, -0.1, across));
              expect(old).toMatchObject({ kind: "Hit", owner: proof.terrain.owner });
              // The native engine quantizes the independent observation here
              // (0.078 mm in this fixture); the publication proof never rounds.
              if (old.kind === "Hit")
                expect(Math.abs(old.position[1] - sitePathLiftM)).toBeLessThan(0.0002);
            }
            const slab = ray(point(offset, 6, 0), point(offset, 4.125, 0));
            expect(slab).toMatchObject({ kind: "Hit", owner });
            if (slab.kind === "Hit") expect(slab.position[1]).toBeCloseTo(4.5, 4);
            const underside = ray(point(offset, 0.5, 0), point(offset, 4.25, 0));
            expect(underside).toMatchObject({ kind: "Hit", owner });
            if (underside.kind === "Hit") expect(underside.position[1]).toBeCloseTo(4, 4);
            expect(sweep(point(-3, 1.6, offset), point(3, 1.6, offset))).toMatchObject({
              kind: "Clear",
            });
          }
        },
      );
    }
    expect(cold.captureRootCheckpoint()).toEqual(checkpoint);
  },
  30_000,
);

it("atomically refuses an obstructing low soffit even when both advertised road heights fit", async () => {
  const { kit, host, journal, demand } = await survey(scenes[0]);
  const original = journal.captureRootCheckpoint();
  const request = canonicalJson(
    nativeOverpassDraft(journal.head(), id("too-low"), { ...demand, lowerHeadroomMm: 4000 }),
  );
  expect(demand.riseMm / 1000 - sitePathLiftM).toBeGreaterThan(4);
  expect((demand.riseMm - demand.slabMm) / 1000 - sitePathLiftM).toBeLessThan(4);
  expect(await reviewNativeOverpass(journal, request, stop)).toBeUndefined();
  await expect(host.handle(journal, request, stop)).rejects.toMatchObject({ code: "Unauthorized" });
  expect(journal.captureRootCheckpoint()).toEqual(original);

  const snapshot = journal.snapshot();
  const admitted = await new GenerationGateway(
    kit.metadata,
    siteAuthority(snapshot.head, kit),
  ).admit(request);
  if (admitted.kind !== "Admitted")
    throw Error("Nominal geometry and explicit high envelope should admit");
  expect(await host.handle(journal, request, stop, { ...snapshot, hash: admitted.hash })).toEqual({
    kind: "Unresolved",
    reason: "RejectedAssignment",
  });
  const retained = journal.captureRootCheckpoint();
  expect(retained.batches).toEqual(original.batches);
  expect(retained.head.revision).toBe(1);
  expect(journal.read().byType(routeOverpass.type, undefined, 4)).toEqual([]);
  expect(journal.receipt(id("too-low"))?.kind).toBe("Cancelled");
}, 25_000);

it("does not borrow a footing from the visible terrain if the native bearing soil is missing", async () => {
  const { kit, journal, demand } = await survey(scenes[0]);
  const { head, view } = journal.snapshot();
  const source = await readIndexedRoadSite(
    journal,
    kit,
    () => journal.head() === head && journal.read() === view,
    stop,
    true,
  );
  const [root] = view.byType(siteRoot, undefined, 2);
  const terrain = root && view.asset(root.id);
  if (!source || !terrain) throw Error("Missing lower owner and actual bearing streams");
  const owner = id("candidate");
  expect(await measureNativeOverpass(source, terrain, owner, demand, stop)).toBeDefined();
  const original = source.sheets.ground;
  const native = original.collision.positions.map((v, i) => (i % 3 === 1 ? v - 0.125 : v));
  const missingSeat = {
    ...source,
    sheets: {
      ...source.sheets,
      ground: { ...original, collision: { ...original.collision, positions: native } },
    },
  };
  // Existing path in both streams, dry tile labels and visible ground stay
  // identical. An independently shifted native contact must stop the build.
  expect(await measureNativeOverpass(missingSeat, terrain, owner, demand, stop)).toBeUndefined();
}, 20_000);
