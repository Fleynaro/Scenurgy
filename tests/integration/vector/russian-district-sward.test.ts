import { expect, it } from "vitest";
import {
  LIMITS, openVectorGeneration, owner,
  type Context, type Instance, type PageResult, type VectorMap,
} from "@scenurgy/generation-pack";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
// eslint-disable-next-line no-restricted-imports -- Independently sample the regional policy of the native land provider.
import { districtStock, districtSward } from "../../../asset-packs/generation/terrain/district-sward";

const ground = {
  x: 0, z: 0, urban: -24, settlement: Infinity,
  road: 16, major: 64, forest: 48, field: 23, wet: 84, fresh: 84, sea: Infinity,
};
const district: Context = { region: "russia", era: "modern", density: 0.43, cost: 0.53, centrality: .42 };
const growing = Array.from({ length: 32 * 24 }, (_, i) =>
  ({ ...ground, x: (i % 32) * 4 - 73, z: Math.floor(i / 32) * 4 + 39 }),
);

/** A positive fixture must have been admitted, not silently skipped. */
function present<T>(value: T | undefined): T {
  if (value === undefined) throw Error("Missing expected district sward sample");
  return value;
}

it("uses weather, care and slope independently instead of a uniform district carpet", () => {
  const dry = growing.map(p => present(districtSward(73621, p, .09, { ...district, wetness: 0 })));
  const moist = growing.map(p => present(districtSward(73621, p, .09, { ...district, wetness: .94 })));
  const steep = growing.map(p => present(districtSward(73621, p, .37, { ...district, wetness: .94 })));
  const manicured = growing.map(p =>
    present(districtSward(73621, p, .09, { ...district, wetness: .65, centrality: 0.94, cost: 0.87 })));
  const hard = growing.map(p =>
    present(districtSward(73621, p, .09, { ...district, wetness: .65, centrality: 0.09, cost: 0.18 })));
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  expect(moist.every((a, i) => a.moisture >= present(dry[i]).moisture)).toBe(true);
  expect(mean(moist.map((a, i) => a.moisture - present(dry[i]).moisture))).toBeGreaterThan(.38);
  expect(mean(steep.map((a, i) => a.worn - present(moist[i]).worn))).toBeGreaterThan(.21);
  expect(mean(manicured.map((a, i) => a.tended - present(hard[i]).tended))).toBeGreaterThan(.27);
  const channel = growing.map((p, i) =>
    present(present(districtSward(69871, p, .09, { ...district, wetness: 0 })).rgb[0]) -
    present(present(dry[i]).rgb[0]));
  expect(channel.filter(d => d < -.008).length).toBeGreaterThan(45);
  expect(channel.filter(d => d > .008).length).toBeGreaterThan(45);
  expect(dry.some(a => districtStock(a, .09) === "sparse")).toBe(true);
  expect(moist.some(a => districtStock(a, .09) === "damp")).toBe(true);
  expect(manicured.some(a => districtStock(a, .09) === "cut")).toBe(true);
  // A hill cannot drink like a sheltered hollow even after heavy rain.
  expect(steep.every(a => districtStock(a, .37) !== "damp")).toBe(true);
});

it("leaves literal boundaries and authored opt-outs outside the material blend", () => {
  const s = (p: Partial<typeof ground>, c: Partial<Context> = {}) =>
    districtSward(73621, { ...ground, ...p }, .11, { ...district, ...c });
  for (const p of [
    { field: 6 }, { forest: 0 }, { road: 5 }, { major: 9 }, { sea: 41 },
    { wet: 18 }, { urban: 28 },
  ]) expect(s(p)).toBeUndefined();
  for (const c of [
    { region: "american" }, { era: "medieval" }, { winter: 1 }, { snow: .01 },
    { plantCover: 0 }, { urbanDetail: 0 }, { density: 0 }, { density: .73 },
    { landUse: "industrial" }, { landUse: "service" }, { industry: .45 },
  ] as const) expect(s({}, c)).toBeUndefined();
  // Zero-relief authority does not request different pigment. Ground
  // steepness is read from existing physical geometry if it exists.
  expect(s({}, { urbanRelief: 0 })).toEqual(s({}, { urbanRelief: 1 }));
  const setbacks = [5.1, 6, 8, 10.5, 11].map(road => present(s({ road })).blend);
  expect(setbacks).toEqual([...setbacks].sort((a, b) => a - b));
  expect(setbacks[0]).toBeLessThan(.001);
  expect(setbacks.at(-1)).toBeGreaterThan(.83);
});

const rect = (a: number, b: number, c: number, d: number) =>
  [{ x: a, z: b }, { x: c, z: b }, { x: c, z: d }, { x: a, z: d }];

/** The same ordinary editable authorities in both cases. Local roads and
 * the park reserve have no special treatment for these witness seeds. */
function drawing(seed: number, wetness: number): VectorMap {
  return {
    version: 1, mode: "exterior", seed,
    context: { region: "russia", era: "modern", density: .43, cost: .42, wetness,
      winter: 0, urbanRelief: .75, urbanSpread: .14 },
    features: [
      { id: "native-west", kind: "area", role: "city", points: rect(-280, -165, -15, 222) },
      { id: "native-east", kind: "area", role: "city", points: rect(18, -172, 312, 237) },
      { id: "water", kind: "line", role: "river", width: 19, points: [
        { x: 2, z: -333 }, { x: -5, z: -115 }, { x: 7, z: 142 }, { x: 15, z: 321 },
      ] },
      { id: "west-lane", kind: "line", role: "road", width: 12, points: [{ x: -308, z: -34 }, { x: -24, z: 15 }] },
      { id: "east-lane", kind: "line", role: "road", width: 12, points: [{ x: 28, z: 11 }, { x: 320, z: 69 }] },
      { id: "Protected-park", kind: "area", role: "field", points: rect(65, 110, 131, 186),
        context: { density: 0, parkPaths: 0, plantCover: 0 } },
      { id: "Closed-yard", kind: "area", role: "context", points: rect(-149, 136, -34, 226),
        context: { landUse: "industrial" } },
    ],
  };
}

function land(result: PageResult) {
  const occurrence = result.instances.find(i => i.classId === "terrain");
  const mesh = occurrence?.meshes[0];
  if (!occurrence || !mesh?.colors) throw Error("No signed coloured native soil");
  return { occurrence, mesh, colors: mesh.colors };
}

function seam(result: PageResult, worldZ: number) {
  const { occurrence, mesh, colors } = land(result);
  const rows: number[][] = [];
  for (let i = 0; i < mesh.positions.length; i += 3) {
    if (Number(mesh.positions[i + 2]) + occurrence.at.z !== worldZ) continue;
    const j = i / 3;
    rows.push([Number(mesh.positions[i]) + occurrence.at.x, Number(mesh.positions[i + 1]),
      ...colors.subarray(4 * j, 4 * j + 4)]);
  }
  return rows.sort((a, b) => Number(a[0]) - Number(b[0]));
}

/** Actual mesh envelope excluding the modest site grade, not its form label. */
function stature(plant: Instance) {
  const p = plant.meshes[0]?.positions;
  if (!p) throw Error("The stock is not visualized");
  const n = Math.floor(p.length / 3);
  const y = Array.from({ length: n }, (_, j) => Number(p[j * 3 + 1]));
  return Math.max(...y) - Math.min(...y);
}

it.each([[39451, .12, "sparse"], [98321, .93, "damp"]] as const)(
  "keeps actual %s signed ground, dry/wet shoots and land contacts across demand tiers",
  async (seed, wetness, stock) => {
    const run = openVectorGeneration(drawing(seed, wetness));
    const page = { x: 1, z: 0 }, north = { x: 1, z: 1 };
    const northResult = await run.page({ page: north, lod: 1 });
    const tiers: unknown[] = [];
    let colours: Float32Array | undefined;
    for (const lod of [1, 0, 2] as const) {
      const result = await run.page({ page, lod });
      expect(result.issues).toEqual([]);
      const stamp = { page, lod, revision: 1, epoch: 1 };
      expect(packetBytes(readPacket({ stamp, result, elapsedMs: 0 }, stamp))).toBeLessThan(LIMITS.pageBytes);
      const soil = land(result);
      if (colours) expect(soil.colors).toEqual(colours);
      colours = soil.colors;
      const zipper = seam(result, 128);
      expect(zipper).toHaveLength(33);
      expect(zipper).toEqual(seam(northResult, 128));
      const undergrowth = result.instances.filter(i => i.params?.districtSward);
      if (lod === 2) {
        expect(undergrowth).toHaveLength(0);
        continue;
      }
      const varied = undergrowth.filter(i => i.params?.districtSward === stock);
      const clipped = undergrowth.filter(i => i.params?.districtSward === "cut");
      expect(varied.length).toBeGreaterThan(7);
      expect(clipped.length).toBeGreaterThan(0);
      if (stock === "damp") {
        expect(Math.min(...varied.map(stature))).toBeGreaterThan(.61);
        expect(Math.max(...clipped.map(stature))).toBeLessThan(.55);
      } else {
        expect(Math.max(...varied.map(stature))).toBeLessThan(.47);
      }
      const grid = new SurfaceGrid(result.bounds);
      Array.from(grid.add(soil.occurrence, soil.mesh));
      for (const plant of undergrowth) {
        expect(owner(plant.at)).toEqual(page);
        expect(plant.params?.habitat).toBe("meadow");
        expect(plant.params?.brush).toBe(false);
        const here = grid.sample(plant.at.x, plant.at.z);
        expect(here?.kind).toBe("terrain");
        expect(here?.y).toBeCloseTo(plant.at.y, 3);
      }
      tiers.push(undergrowth.map(i => [i.id, i.at, i.yaw, i.params?.districtSward]));
    }
    expect(tiers[0]).toEqual(tiers[1]);
  }, 24_000,
);
