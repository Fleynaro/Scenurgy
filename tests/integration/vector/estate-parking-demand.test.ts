import { expect, it } from "vitest";
import { openVectorGeneration, type VectorMap } from "@scenurgy/generation-pack";
// eslint-disable-next-line no-restricted-imports -- exercise the pure, unpublished estate survey seam without a placement adapter.
import {
  estateParkingDemand,
  estateParkingHome,
  type EstateParkingHome,
  type EstateParkingSite,
} from "../../../asset-packs/generation/urban/estate-parking-demand";

const panel = (id: string, patch: Partial<EstateParkingHome> = {}): EstateParkingHome => ({
  id,
  providerId: "russia.khrushchyovka",
  entrances: 2,
  floors: 4,
  entranceSource: "native",
  ...patch,
});
const supply = (patch: Partial<EstateParkingSite> = {}): EstateParkingSite => ({
  kind: "compact",
  hasVehicleAccess: true,
  capacity: 6,
  placed: 6,
  spacesPerFlat: 0.4,
  ...patch,
});

it("reports independent target, real supply and shortfall for a joined apartment group", () => {
  const homes = [panel("front"), panel("rear")];
  expect(estateParkingDemand(homes, supply())).toEqual({
    estimatedDwellings: 48,
    targetSpaces: 19,
    capacity: 6,
    placed: 6,
    unmet: 13,
    confidence: "native",
    unknownBuildings: 0,
  });
  expect(estateParkingDemand(homes, supply({ capacity: 10, placed: 4 }))).toMatchObject({
    targetSpaces: 19,
    capacity: 10,
    placed: 4,
    unmet: 15,
  });
  expect(estateParkingDemand(homes, supply({ hasVehicleAccess: false }))).toMatchObject({
    targetSpaces: 19,
    capacity: 0,
    placed: 0,
    unmet: 19,
  });
});

it("asks for ten only on eligible spacious stock, never creates capacity, and honors zero", () => {
  const homes = [panel("front", { entrances: 1, residentialFloors: 3 })];
  expect(
    estateParkingDemand(
      homes,
      supply({ kind: "spacious", capacity: 6, placed: 10, spacesPerFlat: 0.2 }),
    ),
  ).toMatchObject({
    estimatedDwellings: 9,
    targetSpaces: 10,
    capacity: 6,
    placed: 6,
    unmet: 4,
  });
  expect(
    estateParkingDemand(
      homes,
      supply({ kind: "spacious", capacity: 0, placed: 0, spacesPerFlat: 0 }),
    ),
  ).toMatchObject({
    estimatedDwellings: 9,
    targetSpaces: 0,
    capacity: 0,
    placed: 0,
    unmet: 0,
  });
  expect(
    estateParkingDemand([], supply({ kind: "spacious", capacity: 0, placed: 0 })),
  ).toMatchObject({
    estimatedDwellings: 0,
    targetSpaces: 0,
    confidence: "unknown",
  });
});

it("changes a conservative estimate with transit, centrality and cost without inventing floors", () => {
  const homes = [panel("front"), panel("rear")];
  const physical = { kind: "compact", hasVehicleAccess: true, capacity: 6, placed: 6 } as const;
  const walkable = estateParkingDemand(homes, {
    ...physical,
    centrality: 1,
    transitAccess: 1,
    cost: 0,
  });
  const outer = estateParkingDemand(homes, {
    ...physical,
    centrality: 0,
    transitAccess: 0,
    cost: 1,
  });
  expect([walkable.targetSpaces, outer.targetSpaces]).toEqual([12, 31]);
  expect([walkable.estimatedDwellings, outer.estimatedDwellings]).toEqual([48, 48]);
  expect([walkable.placed, outer.placed]).toEqual([6, 6]);
});

it("uses explicit residential programme, family fallback and stable duplicate admission", () => {
  const lift = panel("lift", {
    providerId: "russia.brezhnevka",
    entrances: 1,
    floors: 8,
    residentialFloors: 7,
    entranceSource: "metadata",
  });
  const broad = panel("masonry", {
    providerId: "russia.stalinka",
    entrances: 1,
    floors: 6,
    flatsPerLanding: 2,
  });
  const rejected = panel("ambiguous", { entrances: 2.5 });
  const homes = [lift, broad, rejected];
  expect(estateParkingDemand(homes, supply())).toMatchObject({
    estimatedDwellings: 40,
    unknownBuildings: 1,
    confidence: "mixed",
  });
  expect(estateParkingDemand([lift], supply()).confidence).toBe("metadata");
  const duplicate = panel("masonry", { ...broad, entrances: 3, entranceSource: "metadata" });
  expect(estateParkingDemand([duplicate, ...homes], supply())).toEqual(
    estateParkingDemand(homes, supply()),
  );
  const conflicting = { ...broad, floors: 5 };
  expect(estateParkingDemand([broad, conflicting], supply())).toMatchObject({
    estimatedDwellings: 0,
    targetSpaces: 0,
    unknownBuildings: 1,
    confidence: "unknown",
  });
  expect(estateParkingDemand([conflicting, broad], supply())).toEqual(
    estateParkingDemand([broad, conflicting], supply()),
  );
  expect(
    estateParkingDemand([{ ...broad, residentialFloors: 0 }], supply()).estimatedDwellings,
  ).toBe(0);
});

it("counts real generated panel entrances and one double-leaf masonry portal in seed 162", async () => {
  const map: VectorMap = {
    version: 1,
    mode: "exterior",
    seed: 162,
    features: [],
    context: {
      region: "russia",
      era: "modern",
      density: 0.71,
      cost: 0.42,
      urbanDetail: 0.85,
      warmth: 0.46,
    },
  };
  const r = await openVectorGeneration(map).page({ page: { x: 0, z: -2 }, lod: 1 });
  expect(r.issues).toEqual([]);
  const parcel = (x: number, z: number, side: string, n: number) =>
    JSON.stringify(["streets", "~auto:0:0:region", "parcel", x, z, side, n]);
  const id = parcel(2, -1, "s", 0),
    masonryId = parcel(1, -2, "n", 1);
  const occurrence = (key: string) => {
    const i = r.instances.find((i) => i.id === key);
    if (!i) throw Error(`Missing actual housing occurrence ${key}`);
    return i;
  };
  const panels = [
    occurrence(id + ":screened-court:rear"),
    occurrence(id + ":screened-court:screen"),
  ];
  for (const i of panels)
    expect(estateParkingHome(i)).toMatchObject({
      entrances: 2,
      floors: 4,
      entranceSource: "native",
    });
  const masonry = occurrence(masonryId);
  expect(
    masonry.meshes
      .flatMap((m) => m.surfaces ?? [])
      .filter((s) => s.partType === "russia:EntranceDoor"),
  ).toHaveLength(2);
  expect(estateParkingHome(masonry)).toMatchObject({ entrances: 1, entranceSource: "native" });
  const fallback = estateParkingHome({ ...masonry, meshes: [] });
  expect(fallback).toMatchObject({ entrances: 1, entranceSource: "metadata" });
  // Pictured neighbouring bank is not silently included in a served group.
  const native = panels.map((estate) => estateParkingHome(estate));
  if (!native.every((h): h is EstateParkingHome => h !== undefined))
    throw Error("Missing native occupancy summary");
  expect(estateParkingDemand(native, supply()).estimatedDwellings).toBe(48);
  const nearby = r.instances.filter((i) => i.id === parcel(1, -2, "n", 0) || i.id === masonryId);
  for (const i of nearby) {
    const x = { min: Infinity, max: -Infinity },
      z = { min: Infinity, max: -Infinity };
    for (const m of i.meshes)
      for (let k = 0; k < m.positions.length; k += 3) {
        x.min = Math.min(x.min, Number(m.positions[k]));
        x.max = Math.max(x.max, Number(m.positions[k]));
        z.min = Math.min(z.min, Number(m.positions[k + 2]));
        z.max = Math.max(z.max, Number(m.positions[k + 2]));
      }
    console.log(
      "ESTATE_HOUSING_WITNESS",
      JSON.stringify({
        home: estateParkingHome(i),
        at: i.at,
        yaw: i.yaw,
        width: x.max - x.min,
        depth: z.max - z.min,
        x,
        z,
      }),
    );
  }
}, 35_000);
