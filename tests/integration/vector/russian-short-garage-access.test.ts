import { LIMITS, openVectorGeneration } from "@scenurgy/generation-pack";
import { expect, it, vi } from "vitest";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import * as frontage from "../../../asset-packs/generation/urban/frontage";
import { formerGarageGarden, garageCourt, opposedGarageCourt } from "../../../asset-packs/generation/urban/garage-court";
import { garageYard } from "../../../asset-packs/generation/urban/garage";
import { offset, relative } from "../../../asset-packs/generation/urban/metric";
import * as courtyard from "../../../asset-packs/generation/urban/court-access";
import { projectStreet } from "../../../asset-packs/generation/urban/projection";

const sites = [
  { page: { x: 0, z: 1 }, address: [-2, 2, "s", 1], x: 40.54783597, z: 184.22173338,
    door: "concrete", walk: 1.65, cutSide: -1, number: 12 },
  { page: { x: 1, z: 0 }, address: [1, 1, "w", 0], x: 174.35522003, z: 56.26261883,
    door: "brick", walk: 1.4, cutSide: 1, number: 44 },
] as const;

for (const site of sites) it("backfills a former public five-door garage without a ghost cut: " + site.door, async () => {
  const sample = russiaWorldExamples.find(e => e.map.seed === 101);
  if (!sample) throw Error("Missing Russian short garage fixture");
  const map = sample.map;
  const world = openVectorGeneration(map);
  const spy = vi.spyOn(frontage, "frontages");
  const courtSpy = vi.spyOn(courtyard, "courtyardAccess");
  const id = JSON.stringify(["streets", "~auto:0:0:region", "parcel", ...site.address]);
  const lod = 1 as const;
  try {
    const result = await world.page({ page: site.page, lod });
    expect(result.issues).toEqual([]);
    const stamp = { page: site.page, lod, epoch: 1, revision: 1 };
    const bytes = packetBytes(readPacket({ result, stamp, elapsedMs: 0 }, stamp));
    expect(bytes).toBeLessThan(LIMITS.pageBytes);
    expect(result.instances.some(i => i.id === id && i.classId === "garage-row")).toBe(false);
    expect(result.instances.find(i => i.id === id + ":paving")?.params?.layout)
      .not.toBe("garage-row-apron");

    // Keep the exact original address and old surveyed proposal as the veto
    // witness. The old builder still works; uncertainty about a driveway is
    // not why the automatic public-facing land-use choice was retired.
    const call = spy.mock.lastCall;
    const lots: ReturnType<typeof frontage.frontages> | undefined = spy.mock.results.at(-1)?.value;
    if (!call || !lots) throw Error("Missing native terrain reservation handoff");
    const [plan, input, surface] = call;
    const lot = lots.find(p => p.id === id);
    if (!lot) throw Error("Missing original parcel");
    const generic = garageYard(lot, map.seed, 0.23);
    if (!generic?.[0]) throw Error("Original quota or stock has changed");
    expect(generic[0].options[0]?.params).toMatchObject({
      bays: 5, shell: site.door, number: site.number,
    });
    expect(generic[0].at.x).toBeCloseTo(site.x, 7);
    expect(generic[0].at.z).toBeCloseTo(site.z, 7);
    const survey = { plan, surface, lots };
    expect(opposedGarageCourt(lot, input, generic, survey)).toBeUndefined();
    const oldSlab = garageCourt(lot, input, generic, survey)?.[1];
    const oldCut = oldSlab?.gate;
    const stride = oldSlab?.options[0]?.params?.depth;
    if (!oldSlab || !oldCut || typeof stride !== "number") throw Error("Expected genuine old crossing");
    expect(oldCut.side).toBe(site.cutSide);
    expect(oldCut.cut.side).toBe(site.cutSide);
    const box = { ...lot, width: 13 };
    expect(garageCourt(box, input, generic, survey)).toBeUndefined();
    expect(garageCourt(lot, input, generic, { ...survey, surface: { ...surface, groundAt: () => 5.18 } })).toBeUndefined();
    expect(garageCourt(lot, input, generic, { ...survey, surface: { ...surface, waterAt: () => 5.02 } })).toBeUndefined();
    expect(garageCourt({ ...lot, context: { ...lot.context, era: "medieval" } }, input, generic, survey)).toBeUndefined();
    expect(garageCourt({ ...lot, context: { ...lot.context, region: "american" } }, input, generic, survey)).toBeUndefined();
    const garden = formerGarageGarden(lot, input, generic, survey);
    if (!garden) throw Error("Signed flat plot must now have a passive garden");
    expect(garden.every(s => !s.gate)).toBe(true);
    expect(formerGarageGarden({ ...lot, context: { ...lot.context, industry: 0.55 } }, input, generic, survey)).toBeUndefined();
    expect(formerGarageGarden(lot, input, generic, { ...survey, surface: { ...surface, waterAt: () => 5.02 } })).toBeUndefined();

    const planted = result.instances.filter(i => i.id.startsWith(id + ":garden:"));
    const branch = planted.find(i => i.id.endsWith(":branch")), landing = planted.find(i => i.id.endsWith(":landing"));
    const seat = planted.find(i => i.id.endsWith(":seat")), outer = planted.find(i => i.id.endsWith(":walk"));
    if (!branch?.params || !landing?.params || !seat || !outer?.params) throw Error("Incomplete native pedestrian pocket");
    expect(outer.params.depth).toBeCloseTo(lot.verge + lot.kerbReach, 6);
    expect(branch.params.width).toBeCloseTo(2.15, 6);
    const reach = Number(branch.params.depth);
    expect(reach).toBeGreaterThan(site.door === "concrete" ? 16 : 7);
    expect(reach).toBeLessThan(site.door === "concrete" ? 19 : 9);
    expect(planted.some(i => i.id.endsWith(":deep-bed") && i.classId === "shrub")).toBe(true);
    expect(planted.some(i => i.id.endsWith(site.door === "concrete" ? ":canopy" : ":street-bed"))).toBe(true);
    expect(seat.at.y).toBeCloseTo(5.23, 4);
    const side = Math.sign(relative(branch.at, lot.yaw, landing.at).x);
    expect(Math.abs(relative(branch.at, lot.yaw, landing.at).x)).toBeGreaterThan(0.7);
    const foot = new SurfaceGrid(input.bounds);
    for (const patch of [branch, landing, outer]) for (const mesh of patch.meshes) Array.from(foot.add(patch, mesh));
    for (const z of [-reach / 2 - 0.06, -reach / 2 + 0.06, 0, reach / 2 - 0.06, reach / 2 + 0.06]) {
      for (const x of [-0.92, 0, 0.92]) {
        const p = offset(branch.at, branch.yaw, x, z);
        const hit = foot.sample(p.x, p.z);
        expect(hit?.kind).toBe("walk");
        expect(hit?.y).toBeCloseTo(5.23, 4);
      }
    }
    // Most of the interior is real soil, not a green decal painted on the
    // original rectangle. The seat shoulder is offset; it is not a road.
    for (const x of [2.42, 5.15]) {
      const p = offset(branch.at, branch.yaw, -side * x, 0);
      expect(foot.sample(p.x, p.z)).toBeUndefined();
    }

    const road = result.instances.find(i => i.id === oldCut.road);
    if (!road) throw Error("Missing retained street at the original waist");
    const mouth = offset(oldSlab.at, lot.yaw, 0, stride / 2);
    const ghosts = road.meshes.flatMap(m => (m.surfaces ?? [])
      .filter(s => s.part.includes("drive-ramp"))
      .flatMap(s => Array.from(m.indices.subarray(s.firstIndex, s.firstIndex + s.indexCount))
        .map(k => relative(mouth, lot.yaw, offset(road.at, road.yaw, Number(m.positions[3 * k]), Number(m.positions[3 * k + 2]))))
        .filter(p => Math.abs(p.x) < 2.3 && p.z >= -0.04 && p.z <= site.walk + 0.04)));
    expect(ghosts).toEqual([]);

    // Sample the retained provider's actual walk, not the input sidewalk
    // width: the prior ramp across this same rectangle was sloped asphalt.
    const grid = new SurfaceGrid(input.bounds);
    for (const m of road.meshes) Array.from(grid.add(road, m));
    for (const x of [-1.75, 0, 1.75]) for (const z of [0.06, site.walk / 2, site.walk - 0.06]) {
      const p = offset(mouth, lot.yaw, x, z);
      const surface = grid.sample(p.x, p.z);
      expect(surface?.kind).toBe("walk");
      expect(surface?.y).toBeCloseTo(5.23, 4);
    }
    if (site.door === "brick") {
      // A neighbouring real internal lane must survive the narrower policy.
      // It enters through its own surveyed kerb cut and reaches the full
      // terminal head behind the Stalinka, including the pedestrian table.
      const serviceId = '["streets","~auto:0:0:region","parcel",1,1,"w",1]';
      const serviceRoadId = "[\"streets\",\"[\\\"streets\\\",\\\"~auto:0:0:region\\\",\\\"edge\\\",1,1,\\\"north\\\"]\",\"135866831:34320053\",\"162857289:77238765\"]";
      const drive = result.instances.find(i => i.id === serviceId + ":service-drive");
      const feeder = result.instances.find(i => i.id === serviceRoadId);
      expect(result.instances.find(i => i.id === serviceId)?.providerId).toBe("russia.stalinka");
      if (!drive?.params || !feeder) throw Error("Known signed inner route lost its road or paving");
      expect(drive.params).toMatchObject({ layout: "service-drive", width: 5.6, rise: 0.23 });
      const end = Number(drive.params.depth) / 2, front = end - Number(drive.params.apron);
      const head = -end + 6.4;
      const access = new SurfaceGrid(input.bounds);
      for (const piece of [drive, feeder]) for (const m of piece.meshes) Array.from(access.add(piece, m));
      for (const z of [-end + 1, (head + front) / 2, end - 0.3]) {
        for (const x of [-1, 0, 1]) {
          const p = offset(drive.at, drive.yaw, x, z), hit = access.sample(p.x, p.z);
          expect(hit?.kind).toBe("road");
          expect(hit?.y).toBeCloseTo(5.23, 4);
        }
      }
      const walkCentre = offset(drive.at, drive.yaw, 0, front + 0.8);
      expect(access.sample(walkCentre.x, walkCentre.z)?.kind).toBe("walk");
      const opening = offset(drive.at, drive.yaw, 0, end);
      const liveRamp = feeder.meshes.flatMap(m => (m.surfaces ?? [])
        .filter(s => s.part.includes("drive-ramp"))
        .flatMap(s => Array.from(m.indices.subarray(s.firstIndex, s.firstIndex + s.indexCount))
          .map(k => relative(opening, drive.yaw, offset(feeder.at, feeder.yaw, Number(m.positions[3 * k]), Number(m.positions[3 * k + 2]))))
          .filter(p => Math.abs(p.x) <= 2.001 && Math.abs(p.z) < 0.002)));
      expect(liveRamp.length).toBeGreaterThan(0);

      // Use the live Stalinka request selected by this very native page.
      // Change only the signed sidewalk profile of its already-surveyed
      // receiver. This is not a second fabricated building, route or cut.
      const slot = courtSpy.mock.calls.findIndex(([lease]) => lease.id === serviceId);
      const signed = courtSpy.mock.results[slot]?.value?.drive.gate;
      const request = courtSpy.mock.calls[slot];
      if (!request || !signed) throw Error("Missing live Stalinka reservation");
      const [lease, offer, building, city, rise] = request;
      const road = lease.driveFront;
      const link = road?.route.links[0];
      if (!road || !link || road.id !== signed.road) throw Error("Native frontage receiver unknown");
      const context = (city.streetContextAt ?? city.contextAt)(road.at);
      for (const [receiving, other, expectCut] of [
        [1.4, 0, true],  // Same receiving socket, though the opposite sidewalk disappears.
        [0, 1.4, false], // The other bank's sidewalk cannot receive this opening.
        [1.2, 1.4, false], // Too short for a lowered curb.
      ] as const) {
        const walks: readonly [number, number] = signed.cut.side < 0 ? [receiving, other] : [other, receiving];
        const fixtureRoute = { ...road.route, links: [{ ...link, walks }] };
        const fixture = { ...lease, driveFront: { ...road, route: fixtureRoute } };
        const proposal = courtyard.courtyardAccess(fixture, offer, building, city, rise);
        const cut = proposal?.drive.gate?.cut;
        const actual = projectStreet({ ...fixtureRoute, drives: cut ? [cut] : [] }, context, 1);
        expect(actual.ports.filter(p => p.surface === "road" && p.profile?.lanes === 2)).toHaveLength(2);
        expect(actual.meshes.some(m => (m.surfaces ?? []).some(p => p.part.includes("drive-ramp")))).toBe(expectCut);
        if (expectCut) {
          expect(cut).toEqual(signed.cut);
          expect(actual.ports.filter(p => p.surface === "walk")).toHaveLength(2);
        } else expect(proposal).toBeUndefined();
      }
    }
    console.log("RETIRED SHORT GARAGE", site.door, id, { owner: site.page, garden: planted.length, reach,
      parcel: [lot.width, lot.depth, lot.roadWidth], density: lot.density, core: lot.centerScore,
      formerRoad: oldCut.road, bytes });
  } finally {
    courtSpy.mockRestore();
    spy.mockRestore();
  }
}, 20_000);
