import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { it } from "vitest";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import type { Area, Bounds, Instance, Line, Lod, Page, VectorMap, XZ } from "../../../asset-packs/generation/contracts";
import { validateMap } from "../../../asset-packs/generation/core/admission";
import { owner, pointInPolygon } from "../../../asset-packs/generation/core/geometry";
import { openVectorGeneration } from "../../../asset-packs/generation/core/page";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { surfaceFor } from "../../../asset-packs/generation/terrain";
import { distance, heading, interpolate, offset, relative } from "../../../asset-packs/generation/urban/metric";

const width = 7.8;
const westId = "Forest-West", eastId = "Forest-East", lakeId = "Signed-pocket-lake";
const hasBypass = (f: { id: string }) => f.id.startsWith("~auto:road-continuation:") && f.id.endsWith(":lake-bypass");
const mm = (n: number) => Math.round(n * 1000) / 1000 || 0;
const southern = { seed: 110, x: -288, z: -95, yaw: -.393, reach: 574, lo: -95, hi: 103, entry: 231, exit: 327, side: -1 };
const northern = { seed: 178, x: -299, z: -90, yaw: -.36, reach: 582, lo: -92, hi: 107, entry: 226, exit: 335, side: 1 };
type Control = "clear" | "sea" | "river" | "second-water" | "reserve" | "off";
const pageId = (p: Page) => p.x + ":" + p.z;
function drawing(shape: typeof southern, control?: Control) {
  const { seed, x, z, yaw, reach, lo, hi, entry: l, exit: r } = shape;
  const p = (u: number, v: number) => {
    const q = offset({ x, z }, yaw, u, v);
    return { x: mm(q.x), z: mm(q.z) };
  };
  const west: Line = { id: westId, kind: "line", role: "road", width, continuation: "end", points: [p(-137, 0), p(0, 0)] };
  const east: Line = { id: eastId, kind: "line", role: "road", width, points: [p(reach, 0), p(reach + 151, 0)],
    ...(control !== "off" && { continuation: "start" as const }),
  };
  const lake: Area = { id: lakeId, kind: "area", role: control === "sea" ? "sea" : "lake",
    points: [p(l + 8, lo + 7), p(r - 12, lo), p(r + 6, lo + 13), p(r, hi - 17),
      p(r - 28, hi), p(l + 18, hi - 5), p(l, hi - 29), p(l - 9, lo + 40)],
  };
  const river: Line = { id: "Signed-transverse-river", kind: "line", role: "river", width: 13,
    points: [p((l + r) / 2 + (control === "second-water" ? 100 : 0), -235),
      p((l + r) / 2 + (control === "second-water" ? 100 : 0), 243)],
  };
  const features: VectorMap["features"][number][] = [west, east];
  if (control !== "clear" && control !== "river") features.push(lake);
  if (control === "river" || control === "second-water") features.push(river);
  if (control === "reserve") for (const sign of [-1, 1]) {
    const edge = sign < 0 ? lo : hi, from = edge + sign * 11, far = edge + sign * 67;
    features.push({
      id: sign < 0 ? "Signed-south-service" : "Signed-north-service", kind: "area", role: "context",
      context: { landUse: "service", density: 0 },
      points: [p(l, from), p(r, from), p(r, far), p(l, far)],
    });
  }
  const { map, issues } = validateMap({
    version: 1, mode: "exterior", seed,
    context: { region: "russia", era: "modern", density: .14, urbanSpread: 0 }, features,
  });
  assert(map, JSON.stringify({ control, issues }));
  const ground = p((l + r) / 2, (lo + hi) / 2);
  return { map, west, east, lake, river, p, ground };
}
function lookup(map: VectorMap) {
  const p = prepareMap(map).prepared;
  assert(p);
  return p;
}
function line(map: VectorMap, id: string) {
  const f = map.features.find(f => f.id === id);
  assert(f?.kind === "line");
  return f;
}
function bypass(map: VectorMap) {
  const p = lookup(map);
  const w = line(map, westId), e = line(map, eastId), a = w.points[1]!, b = e.points[0]!;
  assert.deepEqual([line(p.map, westId), line(p.map, eastId)], [w, e]);
  const west = p.forPage(owner(a)).features.filter(hasBypass);
  assert.deepEqual(west, p.forPage(owner(b)).features.filter(hasBypass));
  return { p, a, b, w, e, west };
}
const digest = (items: readonly Instance[]) => createHash("sha256").update(JSON.stringify(items, (_, v: unknown) =>
  ArrayBuffer.isView(v) ? [v.constructor.name, v.byteLength,
    createHash("sha256").update(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)).digest("hex"),
  ] : v,
)).digest("hex");
function scopeOf(points: readonly XZ[]): Bounds {
  const x0 = Math.floor((Math.min(...points.map(p => p.x)) - 76) / 8) * 8;
  const z0 = Math.floor((Math.min(...points.map(p => p.z)) - 76) / 8) * 8;
  const side = Math.ceil(Math.max(Math.max(...points.map(p => p.x)) - x0 + 76, Math.max(...points.map(p => p.z)) - z0 + 76) / 8) * 8;
  return { min: { x: x0, z: z0 }, max: { x: x0 + side, z: z0 + side } };
}

async function drive(map: VectorMap, shape: typeof southern, lod: Lod, reverse: boolean) {
  const { p, a, b, w, e, west } = bypass(map);
  assert.equal(west.length, 1);
  const [route] = west;
  assert(route?.kind === "line" && route.role === "road");
  const course = route.points[0]!.x > route.points.at(-1)!.x ? [...route.points].reverse() : [...route.points];
  assert.deepEqual(course[0], a);
  assert.deepEqual(course.at(-1), b);
  assert.equal(route.width, width);
  assert(course.length > 10);
  assert(Math.cos(heading(w.points[0]!, a) - heading(a, course[1]!)) > .999999);
  assert(Math.cos(heading(b, e.points[1]!) - heading(course.at(-2)!, b)) > .999999);
  const actual = course.slice(1).reduce((sum, q, i) => sum + distance(q, course[i]!), 0);
  assert(actual > distance(a, b) * 1.10 && actual < distance(a, b) * 1.25);
  const pole = course.reduce((x, q) => Math.abs(relative(a, shape.yaw, q).z) >
    Math.abs(relative(a, shape.yaw, x).z) ? q : x);
  assert(Math.sign(relative(a, shape.yaw, pole).z) === shape.side);
  const oldLake = map.features.find(f => f.id === lakeId);
  assert(oldLake?.kind === "area" && oldLake.role === "lake");
  assert.deepEqual(p.map.features.find(f => f.id === lakeId), oldLake);

  const driveway = [interpolate(w.points[0]!, a, .83), ...course, interpolate(b, e.points[1]!, .16)];
  const box = scopeOf(driveway), trimmed = scopeOf(course);
  const site = openVectorGeneration(map), covered = new Map<string, Page>();
  for (const [i, left] of driveway.entries()) {
    const right = driveway[i + 1];
    if (!right) continue;
    const axis = heading(left, right), d = distance(left, right);
    for (let j = 0; j <= Math.ceil(d / 7); j++) for (const side of [-10, 0, 10]) {
      const q = owner(offset(left, axis, side, Math.min(j * 7, d)));
      covered.set(pageId(q), q);
    }
  }
  const addresses = [...covered.values()];
  const actors: Instance[] = [];
  for (const page of reverse ? addresses.reverse() : addresses) {
    const inside = await site.page({ page, lod, crop: box });
    assert.deepEqual(inside.issues, []);
    const selected = inside.instances.filter(i => i.source === route.id || i.source === westId || i.source === eastId);
    assert(!selected.some(i => i.classId === "bridge"), "an around-lake road cannot own a bridge");
    for (const i of selected) if (i.classId === "road" || i.classId === "junction") actors.push(i);
  }
  assert(actors.length >= 12);
  assert.equal(new Set(actors.map(i => i.id)).size, actors.length);
  const grid = new SurfaceGrid(box);
  for (const i of actors) for (const m of i.meshes) if (m.material === "routes:road")
    for (const _ of grid.add(i, m)) void _;

  const native = surfaceFor(p.featuresFor(trimmed));
  let stationCount = 0, tireCount = 0, closest = Infinity;
  for (const [i, from] of driveway.entries()) {
    const to = driveway[i + 1];
    if (!to) continue;
    const d = distance(from, to), angle = heading(from, to);
    for (let j = 0; j <= Math.ceil(d / .5); j++) {
      const s = Math.min(j * .5, d);
      for (const tire of [-1.83, -.55, .55, 1.83]) {
        const q = offset(from, angle, tire, s), got = grid.sample(q.x, q.z);
        assert(got?.kind === "road" && Math.abs(got.y - 5.08) < .01, JSON.stringify({ seed: map.seed, lod, i, j, tire, q, got }));
        assert.equal(native.waterAt(q), undefined);
        tireCount++;
      }
      if (i > 0 && i + 2 < driveway.length) for (const side of [-width / 2, 0, width / 2]) {
        const q = offset(from, angle, side, s);
        const gap = native.wetDistance(q);
        assert(gap > 9, JSON.stringify({ seed: map.seed, i, j, side, gap }));
        closest = Math.min(closest, gap);
      }
      stationCount++;
    }
  }
  const center = drawing(shape).ground;
  const prior = surfaceFor(lookup(drawing(shape, "off").map).featuresFor(trimmed));
  assert(pointInPolygon(center, oldLake.points));
  assert(native.waterAt(center) !== undefined);
  for (const probe of [center, ...oldLake.points.map(p => interpolate(center, p, .87))]) {
    assert.equal(native.waterAt(probe), prior.waterAt(probe));
    assert.equal(native.wetDistance(probe), prior.wetDistance(probe));
  }
  return { actual, pages: addresses.length, tireCount, stationCount, closest,
    evidence: digest(actors.sort((a, b) => a.id.localeCompare(b.id))) };
}

for (const shape of [southern, northern]) {
  it("drives the full dry surveyed lake bypass over native owners, seed " + shape.seed, async () => {
    const { map } = drawing(shape), data = JSON.stringify(map);
    assert(!data.includes(":lake-bypass"));
    const reopened = validateMap(JSON.parse(data) as unknown).map;
    assert.deepEqual(reopened, map);
    assert(reopened);
    const reverse = { ...reopened, features: [...reopened.features].reverse() };
    const results = [];
    for (const [draft, lod, order] of [[map, 2, false], [reverse, 2, true], [map, 0, false]] as const)
      results.push(await drive(draft, shape, lod, order));
    assert.deepEqual(results[0], results[1]);
    console.info("lake-bypass-native", JSON.stringify({ seed: shape.seed, side: shape.side,
      exactExtent: results[0]?.actual, pages: results[0]?.pages, closestBankMeters: results[0]?.closest,
      wheels: [results[0]?.tireCount, results[2]?.tireCount] }));
  }, 90_000);
}

it("does not substitute a bridge, sea or river route, ignore another waterway, or override signed land", () => {
  for (const control of ["clear", "sea", "river", "second-water", "reserve", "off"] as const) {
    const { map, ground, river } = drawing(southern, control);
    const { p, a, b, west } = bypass(map);
    assert.equal(west.length, 0, control);
    const position = control === "river" || control === "second-water"
      ? interpolate(river.points[0]!, river.points[1]!, .5) : ground;
    const native = surfaceFor(p.forPage(owner(position)));
    if (control === "sea") assert(native.seaDistance(position) < 0);
    if (control === "river" || control === "second-water") assert(native.waterAt(position) !== undefined);
    if (control === "clear") {
      const road = p.forPage(owner(a)).features.find(f =>
        f.kind === "line" && f.id.startsWith("~auto:road-continuation:") &&
        f.points.some(q => distance(q, a) < .002) && f.points.some(q => distance(q, b) < .002));
      assert(road, "a usable older dry route must still win");
    }
  }
});

it("does not grade across an unsupported dry approach where both otherwise legal lake flanks rise too high", () => {
  const draft = drawing({ ...southern, seed: 149 });
  const { p, a, b, west } = bypass(draft.map);
  assert.equal(west.length, 0);
  const { west: lower } = bypass(drawing(southern).map);
  const { west: upper } = bypass(drawing({ ...southern, seed: 178 }).map);
  assert.equal(lower.length, 1);
  assert.equal(upper.length, 1);
  const survey = surfaceFor(p.featuresFor(scopeOf([a, b, ...draft.lake.points])));
  const highs: number[] = [];
  for (const f of [...lower, ...upper]) {
    assert(f.kind === "line");
    const dry = f.points.flatMap((from, i) => {
      const to = f.points[i + 1];
      return to ? Array.from({ length: 11 }, (_, j) => interpolate(from, to, j / 10)) : [];
    });
    assert(dry.every(q => survey.wetDistance(q) > 13.9));
    const high = Math.max(...dry.map(q => survey.groundAt(q)));
    highs.push(high);
    assert(high > 13.25, JSON.stringify({ source: f.id, high }));
  }
  console.info("lake-bypass-refused-grade", JSON.stringify({ seed: draft.map.seed, highs }));
});

