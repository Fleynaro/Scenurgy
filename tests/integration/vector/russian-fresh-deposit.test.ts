import { expect, it } from "vitest";
import type {
  Area,
  Context,
  ContextAt,
  Line,
  VectorMap,
  XZ,
} from "../../../asset-packs/generation/contracts";
import { surfaceFor, surfaceMeshes } from "../../../asset-packs/generation/terrain";
import { riparianDeposit } from "../../../asset-packs/generation/terrain/riparian-deposit";
import { noise } from "../../../asset-packs/generation/terrain/fields";

const p = (x: number, z: number): XZ => ({ x, z });
const ring = (id: string, role: Area["role"], z: number, z2: number): Area => ({
  id,
  kind: "area",
  role,
  points: [p(-600, z), p(600, z), p(600, z2), p(-600, z2)],
});
const lake = ring("fresh lake", "lake", 28, 75);
const river: Line = {
  id: "fresh river",
  kind: "line",
  role: "river",
  width: 36,
  points: [p(-440, 32), p(440, 64)],
};
const woods = ring("bank forest", "forest", -70, 20);
const mountain = ring("rock upland", "mountain", -92, 30);
const ru: Context = { region: "russia", era: "modern" };
const us: Context = { region: "american", era: "modern" };
const make = (seed: number, ...features: VectorMap["features"]): VectorMap => ({
  version: 1,
  mode: "exterior",
  seed,
  features,
  context: ru,
});
function render(map: VectorMap, x: number, at: ContextAt, far = false) {
  return surfaceMeshes(
    { min: p(x, 0), max: p(x + 128, 128) },
    surfaceFor(map),
    () => false,
    undefined,
    at,
    far,
  );
}
const bytes = (a: ArrayBufferView) => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
function measure(map: VectorMap, point: XZ, context: Context = ru) {
  const soil = surfaceFor(map).knot(point.x, point.z);
  return riparianDeposit(
    map.seed,
    soil,
    context,
    noise(map.seed ^ 91, point.x, point.z, 42),
    noise(map.seed ^ 313, point.x, point.z, 10),
  );
}
function stations(instances: ReturnType<typeof render>, x0 = 0) {
  const m = instances.find((i) => i.classId === "terrain")?.meshes[0] ?? instances[0]!.meshes[0]!;
  if (!m.colors || !m.normals) throw Error("missing packed native soil");
  const values = new Map<string, number[]>();
  for (let i = 0; i < m.positions.length; i += 3) {
    const n = (i / 3) * 4;
    values.set(
      m.positions[i]! + x0 + "," + m.positions[i + 2]!,
      Array.from(m.colors.subarray(n, n + 3)),
    );
  }
  return values;
}

it.each([613, 1403])(
  "redistributes actual bank material on the lake and river of seed %d, not stage or topology",
  (seed) => {
    for (const water of [river, lake]) {
      const map = make(seed, water),
        native = render(map, 0, () => us),
        styled = render(map, 0, () => ru);
      expect(styled.map((v) => v.classId)).toEqual(native.map((v) => v.classId));
      const a = stations(styled),
        b = stations(native);
      let changed = 0,
        land = 0,
        wet = 0;
      const widths = new Map<string, number>();
      const ground = surfaceFor(map);
      for (const [key, rgb] of a) {
        const [x, z] = key.split(",").map(Number) as [number, number];
        const delta = Math.max(...rgb.map((v, i) => Math.abs(v - b.get(key)![i]!)));
        const s = ground.knot(x, z);
        if (delta > 0.00001) {
          changed++;
          expect(s.fresh).toBeGreaterThan(-6);
          expect(s.fresh).toBeLessThan(18);
          if (s.fresh < 0) {
            wet++;
          } else {
            land++;
            widths.set(String(x), Math.max(s.fresh, widths.get(String(x)) ?? 0));
          }
        }
      }
      expect(changed).toBeGreaterThan(110);
      expect(land).toBeGreaterThan(70);
      expect(wet).toBeGreaterThan(20);
      expect(Math.max(...widths.values()) - Math.min(...widths.values())).toBeGreaterThan(2);
      for (const [i, v] of native.entries())
        for (const [j, g] of v.meshes.entries()) {
          const other = styled[i]!.meshes[j]!;
          expect(bytes(other.positions).equals(bytes(g.positions))).toBe(true);
          expect(bytes(other.indices).equals(bytes(g.indices))).toBe(true);
          expect(bytes(other.normals!).equals(bytes(g.normals!))).toBe(true);
          if (v.classId === "water") expect(other).toEqual(g);
        }
      console.log("Shore", water.role, seed, {
        changed,
        land,
        wet,
        min: Math.min(...widths.values()),
        max: Math.max(...widths.values()),
      });
    }
  },
);

it("resolves depositional cover and irregular wet/dry limits, not a random per-segment hue", () => {
  const seed = 613,
    station = p(32, 26);
  const a = measure(make(seed, lake), station, { ...ru, wetness: 0 })!;
  const b = measure(make(seed, lake, woods), station, { ...ru, wetness: 1 })!;
  const c = measure(make(seed, lake, mountain), station, { ...ru, wetness: 0 })!;
  expect(a.rgb[0]! - b.rgb[0]!).toBeGreaterThan(0.065);
  expect(c.rgb[2]! - a.rgb[2]!).toBeGreaterThan(0.005);
  expect(c.rgb[0]!).toBeLessThan(a.rgb[0]!);
  const s = surfaceFor(make(seed, lake));
  const read = (x: number, z: number, wetness: number) =>
    riparianDeposit(
      seed,
      s.knot(x, z),
      { ...ru, wetness },
      noise(seed ^ 91, x, z, 42),
      noise(seed ^ 313, x, z, 10),
    )?.weight ?? 0;
  let dry = 0,
    wet = 0;
  for (let x = -128; x <= 128; x += 4)
    for (let z = 9; z < 28; z++) {
      dry += Number(read(x, z, 0) > 0.02);
      wet += Number(read(x, z, 1) > 0.02);
    }
  expect(dry - wet).toBeGreaterThan(70);
});

it("keeps literal ownership, legacy region, road, engineered and winter stock", () => {
  const source = make(613, lake),
    station = p(0, 26);
  for (const context of [
    { ...ru, region: "american" as const },
    { ...ru, era: "medieval" },
    { ...ru, snow: 1 },
    { ...ru, winter: 1 },
    { ...ru, landUse: "industrial" as const },
    { ...ru, landUse: "service" as const },
    { ...ru, riverfront: 1 },
  ])
    expect(measure(source, station, context)).toBeUndefined();
  for (const map of [
    { ...source, context: us },
    make(613),
    make(613, { ...lake, id: "~auto:lake" }),
    make(613, ring("sea", "sea", 28, 75), lake),
    make(613, lake, {
      ...river,
      id: "road",
      role: "road",
      points: [p(-200, 26), p(240, 26)],
      width: 10,
    }),
    make(613, lake, ring("field", "field", -45, 37)),
  ])
    expect(measure(map, station)).toBeUndefined();
  // Shape splitting, id and authored feature order are not physical controls.
  const split: Line = {
    ...river,
    id: "different",
    points: [river.points[0]!, p(0, 48), river.points[1]!],
  };
  const cell = p(0, 29);
  expect(measure(make(613, woods, river), cell)).toEqual(measure(make(613, split, woods), cell));
});
it("replays cutbank colours across signed native/horizon owners and obeys local overrides", () => {
  const map = make(613, lake, woods),
    region: ContextAt = (pt) => (pt.x < 64 ? ru : us);
  const near = stations(render(map, -128, region), -128),
    far = stations(render(map, 0, region, true));
  for (let z = 0; z <= 128; z += 4) expect(near.get("0," + z)).toEqual(far.get("0," + z));
  const west = stations(render(map, 0, () => us)),
    east = stations(render(map, 0, region));
  expect(west.get("32,24")).not.toEqual(east.get("32,24"));
  expect(west.get("80,24")).toEqual(east.get("80,24"));
});
