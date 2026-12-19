import { expect, it } from "vitest";
import { validateMap, pageBounds, type Area, type Context, type VectorMap, type XZ } from "@scenurgy/generation-pack/authoring";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { openVectorGeneration } from "@scenurgy/generation-pack";
import { streets } from "@scenurgy/generation-pack/urban";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
// eslint-disable-next-line no-restricted-imports -- Check the shared route lattice and lot support, not a mock.
import { streetGrade } from "../../../asset-packs/generation/urban/street-lift";
// eslint-disable-next-line no-restricted-imports -- Exact lot cross-grade and bearing gates.
import { level, surveyBench } from "../../../asset-packs/generation/urban/terrace";
// eslint-disable-next-line no-restricted-imports -- Compare both signed feature windows as used by the worker.
import { prepareMap } from "../../../asset-packs/generation/core/prepare";

const example = (name: string) => {
  const source = russiaWorldExamples.find((e) => e.name.endsWith(name))?.map;
  if (!source) throw Error("Missing signed example: " + name);
  const { map, issues } = validateMap(source);
  expect(issues).toEqual([]);
  if (!map) throw Error("No admitted map: " + name);
  return map;
};
const ring = (x: number, z: number, dx: number, dz: number): XZ[] =>
  [{ x, z }, { x: x + dx, z }, { x: x + dx, z: z + dz }, { x, z: z + dz }];
const target = { x: -344, z: 184 };

function zone(id: string, context: Context, points: XZ[], priority?: number): Area {
  return { id, kind: "area", role: "context", points, context, ...(priority === undefined ? {} : { priority }) };
}
const tweak = (map: VectorMap, context: Context): VectorMap => ({
  ...map,
  features: map.features.map((f) => f.id === "Western-hillside" ? { ...f, context } : f),
});

it("lifts a signed neighbourhood in Mixed 30691 without regrading its neighbours or Kama", () => {
  const mixed = example("American and Russian districts");
  const hillside = example("Western hillside quarter");
  const kama = surfaceFor(example("Kama hillside gardens"));
  const flat = surfaceFor(mixed), graded = surfaceFor(hillside);
  expect(hillside.seed).toBe(mixed.seed);
  expect(hillside.features.filter((f) => f.id !== "Western-hillside")).toEqual(mixed.features);
  expect(flat.groundAt(target)).toBe(5);
  expect(graded.groundAt(target)).toBeLessThan(4);
  expect(graded.urbanLiftAt({ x: -225, z: 184 })).toBe(0);
  expect(graded.groundAt({ x: -220, z: 184 })).toBe(flat.groundAt({ x: -220, z: 184 }));
  expect(graded.groundAt({ x: 304, z: 184 })).toBe(flat.groundAt({ x: 304, z: 184 }));
  expect(kama.urbanLiftAt({ x: 311, z: 165 })).toBeCloseTo(0.3296, 3);
  expect(kama.urbanLiftAt({ x: 100, z: 41 })).toBe(0);

  let low = Infinity, high = -Infinity, peak = 0;
  for (let x = -472; x <= -224; x += 4)
    for (let z = 64; z <= 304; z += 4) {
      const y = graded.groundAt({ x, z });
      low = Math.min(low, y);
      high = Math.max(high, y);
      peak = Math.max(peak, Math.hypot(
        graded.groundAt({ x: x + 4, z }) - y, graded.groundAt({ x, z: z + 4 }) - y,
      ) / 4);
    }
  expect(high - low).toBeGreaterThan(1.6);
  expect(high - low).toBeLessThan(2.4);
  expect(peak).toBeLessThan(0.06);
});

it("inherits density rather than overriding it and supports signed zero at higher scope priority", () => {
  const hillside = example("Western hillside quarter");
  const hostDense = surfaceFor(tweak(hillside, { urbanRelief: 1 }));
  const localDense = surfaceFor(tweak(hillside, { urbanRelief: 1, density: 0.72 }));
  const zero = zone("No-lift-core", { urbanRelief: 0 }, ring(-436, 92, 184, 184), 3);
  const capped = surfaceFor({ ...hillside, features: [...hillside.features, zero] });
  expect(hostDense.urbanLiftAt(target)).toBe(0);
  expect(localDense.urbanLiftAt(target)).toBe(0);
  expect(capped.urbanLiftAt(target)).toBe(0);
  expect(capped.groundAt(target)).toBe(5);
  expect(capped.urbanLiftAt({ x: -424, z: 84 })).toBeCloseTo(surfaceFor(hillside).urbanLiftAt({ x: -424, z: 84 }), 12);

  const conflict = zone("Conflicting-relief", { urbanRelief: 0 }, ring(-410, 36, 184, 220));
  const sources = [...hillside.features, conflict];
  expect(surfaceFor({ ...hillside, features: sources }).urbanLiftAt(target)).toBe(0);
  expect(surfaceFor({ ...hillside, features: sources.slice().reverse() }).urbanLiftAt(target)).toBe(0);
  const spill = zone("Wrong-footprint", { density: 0.3, urbanRelief: 1 }, ring(-630, 65, 320, 220));
  const mixed = example("American and Russian districts");
  expect(surfaceFor({ ...mixed, features: [...mixed.features, spill] }).urbanLiftAt({ x: -410, z: 180 })).toBe(0);
});

it("uses the same authored terrain policy for either region, but not invented or premodern hosts", () => {
  const points = ring(-248, -264, 520, 510);
  const demand = zone("Hill", { density: 0.4, urbanRelief: 0.8 }, ring(-145, -150, 280, 278));
  const town: Area = { id: "Town", role: "settlement", kind: "area", points };
  const map: VectorMap = { seed: 61513, version: 1, mode: "exterior", context: { era: "modern", region: "american" }, features: [town, demand] };
  const ru = surfaceFor({ ...map, context: { ...map.context, region: "russia" } });
  const us = surfaceFor(map);
  const p = { x: 0, z: 0 };
  expect(Math.abs(us.urbanLiftAt(p))).toBeGreaterThan(0.12);
  expect(ru.groundAt(p)).toBe(us.groundAt(p));
  expect(surfaceFor({ ...map, context: { ...map.context, era: "medieval" } }).urbanLiftAt(p)).toBe(0);
  expect(surfaceFor({ ...map, features: [{ ...town, id: "~auto:town" }, demand] }).urbanLiftAt(p)).toBe(0);
});

it("preserves a pond and the major-road datum within a hillside mask", () => {
  const mixed = example("American and Russian districts"), hillside = example("Western hillside quarter");
  const lake: Area = { id: "Pond", kind: "area", role: "lake", points: ring(-365, 153, 40, 64) };
  const major = { id: "Major", kind: "line", role: "road", width: 18, points: [{ x: -445, z: 251 }, { x: -246, z: 251 }] } as const;
  const water = surfaceFor({ ...hillside, features: [...hillside.features, lake, major] });
  const old = surfaceFor({ ...mixed, features: [...mixed.features, lake, major] });
  for (const point of [{ x: -348, z: 176 }, { x: -328, z: 176 }, { x: -363, z: 216 }]) {
    expect(water.urbanLiftAt(point)).toBe(0);
    expect(water.groundAt(point)).toBe(old.groundAt(point));
    expect(water.waterAt(point)).toBe(old.waterAt(point));
  }
  expect(water.waterAt({ x: -348, z: 176 })).toBe(0);
  expect(water.waterAt({ x: -312, z: 176 })).toBeUndefined();
  expect(water.urbanLiftAt({ x: -384, z: 252 })).toBe(0);
  expect(water.groundAt({ x: -384, z: 252 })).toBe(old.groundAt({ x: -384, z: 252 }));
});

it("keeps the real Western-courts street, signed page seam and a reachable bearing deck", () => {
  const hillside = example("Western hillside quarter");
  const { prepared, issues } = prepareMap(hillside);
  expect(issues).toEqual([]);
  if (!prepared) throw Error("Hillside was not prepared");
  const first = { x: -3, z: 1 }, next = { x: -2, z: 1 };
  const left = surfaceFor(prepared.forPage(first)), right = surfaceFor(prepared.forPage(next));
  const grade = streetGrade(prepared.forPage(first), left);
  const other = streetGrade(prepared.forPage(next), right);
  if (!grade || !other) throw Error("Missing actual road grade");
  for (let z = 128; z <= 256; z += 2) {
    const seam = { x: -256, z };
    expect(left.groundAt(seam)).toBe(right.groundAt(seam));
    expect(grade.at(seam)).toBe(other.at(seam));
  }
  const plan = streets({ map: prepared.forPage(first), bounds: pageBounds(first), reservations: [] }, left);
  expect(plan.issues).toEqual([]);
  expect(plan.pieces.some((p) => p.source === "Western-courts" && p.classId === "road")).toBe(true);
  const bend = { x: -323.5, z: 173 };
  expect(grade.at(bend)).toBeLessThan(-1);
  expect(Math.abs(5 + grade.at(bend) - left.groundAt(bend))).toBeLessThan(0.02);
  const observations = [];
  const tangent = Math.hypot(13, 100), yaw = Math.atan2(100, -13);
  for (let j = 10; j < 90; j += 5) {
    const x = -330 + j * 0.13 - 17 * 100 / tangent;
    const z = 123 + j + 17 * 13 / tangent;
    const b = surveyBench(left, { x, z }, yaw, 18, 28, 3, 10, 0.15);
    if (b) observations.push(b);
  }
  expect(observations.length).toBeGreaterThan(2);
  for (const b of observations) {
    expect(Math.abs(b.left - b.right) / b.width).toBeLessThanOrEqual(0.082);
    expect(Math.max(Math.abs(b.left - b.deck), Math.abs(b.right - b.deck)) / (b.edge - b.landing))
      .toBeLessThanOrEqual(0.16);
    expect(level(b, 0, b.edge)).toBeCloseTo((b.left + b.right) / 2);
    expect(b.toe).toBeLessThan(b.deck);
  }
});

it("projects a real Western-courts road mesh onto the selected low-rise hillside", async () => {
  const hillside = example("Western hillside quarter");
  const page = { x: -3, z: 1 };
  const { instances, issues } = await openVectorGeneration(hillside).page({ page, lod: 1 });
  expect(issues).toEqual([]);
  const field = surfaceFor(hillside), grade = streetGrade(hillside, field);
  if (!grade) throw Error("Selected town did not admit a grade evaluator");
  const road = instances
    .filter(i => i.source === "Western-courts" && i.classId === "road" && grade.at(i.at) < -0.45)
    .find(i => i.meshes.some(m => m.material === "routes:road" && m.indices.length >= 24));
  if (!road) throw Error("No visible graded native road from Western-courts");
  expect(Number(road.params?.grade)).toBeGreaterThan(0.002);
  expect(Number(road.params?.grade)).toBeLessThan(0.085);
  expect(Math.abs(road.at.y - field.groundAt(road.at))).toBeLessThan(0.08);
  expect(road.meshes.some(m => m.material === "routes:puddle")).toBe(false);
}, 18000);
