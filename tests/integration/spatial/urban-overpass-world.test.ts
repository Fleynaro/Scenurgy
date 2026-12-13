import { expect, it } from "vitest";
import {
  canonicalJson,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
  type Vec3,
} from "@scenurgy/contracts";
import { sitePathLiftM, type Cell, type SiteSketch } from "@scenurgy/settlement-pack";
import { siteAuthority, siteDraft, restoreSite } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import {
  nativeOverpassOwner,
  reviewNativeOverpass,
} from "../../../apps/client/composition/transport/native-overpass";
import { packetHash } from "../../../apps/client/compute/site/packet";
import {
  planSiteFrontier,
  supportsDryApproaches,
  supportsFrontierArms,
  frontierSide,
  verifyFrontierStock,
  buildFrontierBlock,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import { urbanOverpassCatalog } from "../../../apps/client/composition/site/urban-overpass.edition";
import {
  urbanOverpassGeneration,
  urbanOverpassSite,
  restoreUrbanOverpass,
  reviewUrbanOverpass,
  measureUrbanOverpass,
} from "../../../apps/client/composition/transport/urban-overpass";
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
import {
  inspectCollectorCrossing,
  type CollectorCrossing,
} from "../../../apps/client/composition/transport/collector-crossing";
import { withNativeContacts } from "../physics/native-contact-chamber";

const id = (s: string) => parseDurableId("flyover-world:" + s, "");
const stop = new AbortController().signal;

const cases = [
  { seed: 11902, pitch: 9, size: 23, rotate: false, width: 3000, apartments: 7, shops: 3 },
  { seed: 447, pitch: 8.75, size: 23, rotate: true, width: 2500, apartments: 4, shops: 2 },
] as const;
type Profile = Omit<(typeof cases)[number], "seed"> & { readonly seed: number };

async function survey(profile: Profile, extra = false, populated = true) {
  const { pitch, size, rotate, width, apartments, shops } = profile;
  const xy = (x: number, z: number): Cell => (rotate ? [z, x] : [x, z]);
  const [kit, host] = await Promise.all([urbanOverpassSite(), urbanOverpassGeneration()]);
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
      { id: "public", layer: "road", vertices: [xy(0, 8), xy(22, 8)] },
      ...(extra ? [{ id: "other", layer: "road" as const, vertices: [xy(3, 5), xy(12, 5)] }] : []),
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
    station: xy(6, 8),
    lowerAxis: rotate ? 1 : 0,
    lowerWidthMm: width,
    lowerHeadroomMm: 3875,
    lowerReachMm: 3750,
    upperWidthMm: width,
    upperHeadroomMm: 3000,
    spanMm: 16000,
    riseMm: 4500,
    slabMm: 500,
  } as const satisfies NativeOverpassDemand;
  return { kit, host, journal, genesis, demand };
}

// Read every inhabited plot and its real street landing, not only a count
// or opaque digest from a plan. Also measure the immediate port peer just
// beyond the local survey even if no house is registered on that page.
async function signedSurvey(field: SiteFrontier) {
  const { plan } = field,
    port = field.ports.find((p) => p.id === plan.blockStreets?.[0]?.port);
  if (!field.growth || !plan.districts?.length || !port)
    throw Error("Expected authenticated district");
  const addresses = new Map<string, Cell>();
  const visit = ([x, z]: Cell) => {
    const page: Cell = [Math.floor(x / frontierSide), Math.floor(z / frontierSide)];
    addresses.set(page.join(":"), page);
  };
  visit([port.at[0] + port.out[0], port.at[1] + port.out[1]]);
  for (const plot of plan.districts) {
    visit(plot.item.at);
    visit(plot.front);
    expect(field.sample(...plot.front)).toMatchObject({
      port: plot.port,
      road: true,
      water: false,
      bridge: false,
    });
  }
  const observed = [];
  for (const page of addresses.values()) {
    const { geometry } = buildFrontierBlock(field, page);
    if (!geometry) throw Error("Missing district page");
    expect(verifyFrontierStock(field, page, geometry)).toBe(true);
    expect(supportsFrontierArms(field, page, geometry)).toBe(true);
    const measured = await readSiteSurfaces(
      geometry,
      {
        placed: field.growth.plots(page).map((p) => p.item),
        size: frontierSide,
        cellSize: plan.cellSize,
      },
      stop,
    );
    if (!measured) throw Error("Missing physical page");
    const earth = measured.contacts.find((c) => c.owner === null);
    expect(supportsDryApproaches(field, geometry, earth, page)).toBe(true);
    const hashes = await Promise.all(
      [...geometry.batches, ...measured.contacts].flatMap((m) => [
        packetHash(m.positions.slice().buffer),
        packetHash(m.indices.slice().buffer),
      ]),
    );
    observed.push({ page, owners: geometry.owners, hashes });
  }
  return observed;
}

it.each(cases)(
  "preserves surveyed signed buildings and their original arm under a distinct deck, pitch $pitch",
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
    const command = canonicalJson(nativeOverpassDraft(journal.head(), id("span"), demand));
    const review = await reviewUrbanOverpass(journal, command, stop);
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
    const proof = await restoreUrbanOverpass(fork, owner, stop);
    if (!proof?.request) throw Error("Missing exact retained upper crossing");
    expect(proof.plan).toEqual(prior.plan);
    const replay = planSiteFrontier(proof.request, proof.plan, kit.stock, kit);
    if (replay.kind !== "Planned") throw Error("Missing district after restore");
    expect(await signedSurvey(replay)).toEqual(before);
    // Original Site readers must still refuse arbitrary additional occupancy.
    await expect(restoreSite(cold, undefined, kit)).rejects.toThrow(
      "Unverified external occupancy at signed frontage",
    );
    expect(await restoreUrbanOverpass(fork, proof.terrain.owner, stop)).toBeUndefined();
    expect(journal.head().catalog).toBe(urbanOverpassCatalog);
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
    expect(supportsDryApproaches(replay, proof.original, earth)).toBe(true);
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
          covered: { min: [-105, -4, -105], max: [105, 12, 105] },
          bodies: [
            { owner: proof.terrain.owner, contact: path[stream] },
            ...upperParts.map((contact) => ({ owner, contact })),
          ],
          profile: { radius: 0.23, height: 3, maxDistance: 40, endpointError: 1e-5 },
        },
        ({ ray, sweep }) => {
          for (const offset of [-0.7, 0, 0.7]) {
            for (const across of [-0.7, 0, 0.7]) {
              const old = ray(point(offset, 1, across), point(offset, -0.1, across));
              expect(old).toMatchObject({ kind: "Hit", owner: proof.terrain.owner });
              // Havok has finite ray resolution. The publication proof uses exact faces.
              if (old.kind === "Hit")
                expect(Math.abs(old.position[1] - sitePathLiftM)).toBeLessThan(0.0002);
            }
            const slab = ray(point(offset, 6, 0), point(offset, 4.125, 0));
            expect(slab).toMatchObject({ kind: "Hit", owner });
            if (slab.kind === "Hit") expect(slab.position[1]).toBeCloseTo(4.5, 4);
            const underside = ray(point(offset, 0.5, 0), point(offset, 4.25, 0));
            expect(underside).toMatchObject({ kind: "Hit", owner });
            if (underside.kind === "Hit") expect(underside.position[1]).toBeCloseTo(4, 4);
            expect(
              sweep(point(-6 * profile.pitch, 1.6, offset), point(-3 * profile.pitch, 1.6, offset)),
            ).toMatchObject({ kind: "Clear" });
            expect(
              sweep(point(-3 * profile.pitch, 1.6, offset), point(3, 1.6, offset)),
            ).toMatchObject({
              kind: "Clear",
            });

            expect(sweep(point(offset, 6.1, -7.5), point(offset, 6.1, 7.5))).toMatchObject({
              kind: "Clear",
            });
          }
        },
      );
    }
  },
  45000,
);

it("rejects a physically fit but unrelated road and refuses a low soffit before any owner is born", async () => {
  const { kit, host, journal, demand } = await survey(cases[0], true);
  const before = journal.snapshot();
  const original = journal.captureRootCheckpoint();
  const source = await readIndexedRoadSite(
    journal,
    kit,
    () => journal.head() === before.head && journal.read() === before.view,
    stop,
    true,
  );
  const [root] = before.view.byType(siteRoot, undefined, 2);
  const terrain = root && before.view.asset(root.id);
  if (!source?.district || !terrain) throw Error("Missing original road authority");
  const other = { ...demand, station: [6, 5] as const };
  // Geometry of this extra local street on its own would admit an upper
  // span. It cannot attest to a different street's inhabited district.
  expect(await measureNativeOverpass(source, terrain, id("check"), other, stop)).toBeDefined();
  const command = (input: NativeOverpassDemand) =>
    canonicalJson(nativeOverpassDraft(before.head, id("rejected"), input));
  expect(await reviewUrbanOverpass(journal, command(other), stop)).toBeUndefined();
  expect(await reviewNativeOverpass(journal, command(demand), stop)).toBeUndefined();
  expect(await reviewUrbanOverpass(journal, command(demand), stop)).toBeDefined();
  // Erase the true support under just the far part of the arm, leaving
  // its visual stream, every nominal road tile and the crossing untouched.
  // A crossing-only query can still succeed; the district contract cannot.
  const native = source.sheets.path.collision;
  const centre = (demand.station[0] + 0.5 - cases[0].size / 2) * cases[0].pitch;
  const lowered = native.positions.map((v, i) =>
    i % 3 === 1 && Number(native.positions[i - 1]) < centre - 2 * cases[0].pitch ? v - 0.125 : v,
  );
  const broken = {
    ...source,
    sheets: {
      ...source.sheets,
      path: { ...source.sheets.path, collision: { ...native, positions: lowered } },
    },
  };
  expect(await measureNativeOverpass(broken, terrain, id("check"), demand, stop)).toBeDefined();
  expect(await measureUrbanOverpass(broken, terrain, id("check"), demand, stop)).toBeUndefined();
  const low = command({ ...demand, lowerHeadroomMm: 4000 });
  expect(await reviewUrbanOverpass(journal, low, stop)).toBeUndefined();
  await expect(host.handle(journal, low, stop)).rejects.toMatchObject({ code: "Unauthorized" });
  expect(journal.captureRootCheckpoint()).toEqual(original);
  // Even a nominally admitted snapshot cannot replace the independent
  // coordinator's physical check during proposal and verification.
  const ticket = await new GenerationGateway(kit.metadata, siteAuthority(before.head, kit)).admit(
    low,
  );
  if (ticket.kind !== "Admitted") throw Error("Expected legal scalar bounds");
  expect(await host.handle(journal, low, stop, { ...before, hash: ticket.hash })).toEqual({
    kind: "Unresolved",
    reason: "RejectedAssignment",
  });
  expect(journal.captureRootCheckpoint().batches).toEqual(original.batches);
  expect(journal.read().byType(routeOverpass.type, undefined, 4)).toEqual([]);
}, 45000);

it("never falls back to the old district-free crossing policy", async () => {
  const { journal, demand } = await survey(cases[1], false, false);
  const initial = journal.captureRootCheckpoint();
  const raw = canonicalJson(nativeOverpassDraft(journal.head(), id("unoccupied"), demand));
  expect(await reviewUrbanOverpass(journal, raw, stop)).toBeUndefined();
  expect(journal.captureRootCheckpoint()).toEqual(initial);
}, 45000);

it.each([
  { profile: cases[0], at: [-42, -7], page: [-6, -1], lane: 3.25, minimum: 3250 },
  { profile: { ...cases[1], seed: 9582 }, at: [17, -42], page: [2, -6], lane: 2.8, minimum: 2750 },
] as const)(
  "reads a full signed collector through both physical tiers: $at",
  async ({ profile, at, page, lane, minimum }) => {
    const { journal, genesis, demand } = await survey(profile);
    const before = journal.captureRootCheckpoint();
    const proposal: CollectorCrossing = {
      zone: "residents",
      station: at,
      minimumLaneMm: minimum,
      lowerHeadroomMm: demand.lowerHeadroomMm,
      upperWidthMm: demand.upperWidthMm,
      upperHeadroomMm: demand.upperHeadroomMm,
      riseMm: demand.riseMm,
      spanMm: demand.spanMm,
      slabMm: demand.slabMm,
    };
    const direct = await inspectCollectorCrossing(journal, proposal, stop);
    const cold = WorldJournal.recover(genesis, structuredClone(before));
    const observed = await inspectCollectorCrossing(cold, proposal, stop);
    if (!direct || !observed) throw Error("Expected checked straight collector");
    expect(observed.current()).toBe(true);
    expect(observed.fingerprint).toBe(direct.fingerprint);
    expect(observed.page).toEqual(page);
    expect(observed.profile.lane).toBe(lane);
    expect(observed.prism.lowerWidthMm).toBe(profile.pitch * 1000);
    expect(observed.bytes).toBeLessThan(3 * 1024 * 1024);
    // Only the original lower road is bound to World. The upper label is
    // deliberately test-local and identifies the unpublished physical parts.
    const candidate = id("unpublished");
    expect(cold.read().asset(observed.owner)).toBeDefined();
    expect(cold.read().asset(candidate)).toBeUndefined();
    const [x, z] = observed.prism.station.map((v) => (v + 0.5 - 8 / 2) * profile.pitch);
    if (x === undefined || z === undefined) throw Error("Bad local address");
    expect([x + observed.pageOrigin[0], z + observed.pageOrigin[1]]).toEqual(
      at.map((n) => (n + 0.5 - profile.size / 2) * profile.pitch),
    );
    const point = (along: number, y: number, across: number): Vec3 =>
      profile.rotate ? [x + across, y, z + along] : [x + along, y, z + across];
    const rim = profile.pitch / 2,
      walk = (lane + 0.12 + rim) / 2;
    for (const stream of ["geometry", "collision"] as const) {
      await withNativeContacts(
        {
          frame: observed.parts.deck.frame,
          covered: { min: [-42, -4, -42], max: [42, 12, 42] },
          bodies: [
            { owner: observed.owner, contact: observed.road[stream] },
            { owner: observed.owner, contact: observed.ground[stream] },
            ...Object.values(observed.parts).map((part) => ({
              owner: candidate,
              contact: part[stream],
            })),
          ],
          profile: { radius: 0.23, height: 3, maxDistance: 20, endpointError: 1e-5 },
        },
        ({ ray, sweep }) => {
          for (const c of [-walk, -lane / 2, lane / 2, walk]) {
            const hit = ray(point(0, 1, c), point(0, -0.1, c));
            expect(hit).toMatchObject({ kind: "Hit", owner: observed.owner });
            if (hit.kind === "Hit") expect(hit.position[1]).toBeCloseTo(sitePathLiftM, 3);
            expect(ray(point(0, 6, c), point(0, 4.2, c))).toMatchObject({
              kind: "Hit",
              owner: candidate,
            });
            expect(sweep(point(-rim + 0.3, 1.6, c), point(rim - 0.3, 1.6, c))).toMatchObject({
              kind: "Clear",
            });
          }
          expect(sweep(point(0, 6.1, -7.5), point(0, 6.1, 7.5))).toMatchObject({ kind: "Clear" });
        },
      );
    }
    for (const patch of [
      { station: profile.rotate ? ([-1, -42] as const) : ([-42, 0] as const) },
      { minimumLaneMm: 3500 },
      { lowerHeadroomMm: 4000 },
      { zone: "unknown" },
    ])
      expect(await inspectCollectorCrossing(cold, { ...proposal, ...patch }, stop)).toBeUndefined();
    expect(journal.captureRootCheckpoint()).toEqual(before);
    expect(cold.captureRootCheckpoint()).toEqual(before);
  },
  45000,
);
