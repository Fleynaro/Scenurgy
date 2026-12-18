import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { it } from "vitest";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import type { Area, Bounds, Instance, Line, Lod, Page, VectorMap, XZ } from "../../../asset-packs/generation/contracts";
import { validateMap } from "../../../asset-packs/generation/core/admission";
import { owner } from "../../../asset-packs/generation/core/geometry";
import { openVectorGeneration } from "../../../asset-packs/generation/core/page";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { surfaceFor } from "../../../asset-packs/generation/terrain";
import { distance, heading, interpolate, offset } from "../../../asset-packs/generation/urban/metric";

type Variation = "unselected" | "different-section" | "water" | "reserved" | "crossing" | "ambiguous" | "skew";
const seam = (x: { id: string }) => x.id.startsWith("~auto:road-continuation:") && x.id.endsWith(":short-seam");
const countryWest = "County-west", countryEast = "County-east";
const axis = { seed: 110, x: 97, z: 126, yaw: 0, gap: 47, shift: 0, width: 7.2 };
const skew = { seed: 138, x: 106, z: -101, yaw: -.49, gap: 42, shift: 5, width: 7.4 };
const pageKey = (p: Page) => p.x + ":" + p.z;
function drawing(profile: typeof axis, variant?: Variation) {
  const { seed, x, z, yaw, gap, width } = profile;
  const shift = variant === "skew" ? 16 : profile.shift;
  const p = (u: number, v: number) => offset({ x, z }, yaw, u, v);
  const road = (id: string, points: readonly XZ[], continuation: Line["continuation"], width: number): Line => ({
    id, kind: "line", role: "road", points, width, ...(continuation && { continuation }),
  });
  const west = road(countryWest, [p(-105, 0), p(0, 0)], "end", width);
  const east = road(countryEast, [p(gap, shift), p(gap + 114, shift)],
    variant === "unselected" ? undefined : "start", variant === "different-section" ? width + 1 : width);
  const features: VectorMap["features"][number][] = [west, east];
  if (variant === "water")
    features.push({ id: "signed-river", kind: "line", role: "river", width: 12, points: [p(gap / 2, -120), p(gap / 2, 115)] });
  if (variant === "reserved") {
    const reserve: Area = { id: "protected-service-lot", kind: "area", role: "district",
      points: [p(gap / 2 - 8, -20), p(gap / 2 + 8, -20), p(gap / 2 + 8, 20), p(gap / 2 - 8, 20)],
      context: { landUse: "service", density: 0 } };
    features.push(reserve);
  }
  if (variant === "crossing")
    features.push(road("Independent-transverse", [p(gap / 2, -74), p(gap / 2, 73)], undefined, 9));
  if (variant === "ambiguous")
    features.push(road("Second-possible-socket", [p(gap, shift + 8.3), p(gap + 114, shift + 8.3)], "start", width));
  const map: VectorMap = {
    version: 1, mode: "exterior", seed,
    context: { region: "russia", era: "modern", density: .18, urbanSpread: 0 }, features,
  };
  const { map: admitted, issues } = validateMap(map);
  assert(admitted, JSON.stringify({ variant, issues }));
  return admitted;
}

function signed(map: VectorMap, id: string) {
  const line = map.features.find((f) => f.id === id);
  assert(line?.kind === "line" && line.role === "road");
  return line;
}
function witness(map: VectorMap) {
  const { prepared, issues } = prepareMap(map);
  assert(prepared, JSON.stringify(issues));
  const west = signed(map, countryWest), east = signed(map, countryEast);
  const a = west.points[1]!, b = east.points[0]!;
  const pages = [...new Map([owner(a), owner(b)].map((p) => [pageKey(p), p])).values()];
  const perOwner = pages.map((page) => prepared.forPage(page).features.filter(seam));
  const { map: original } = prepared;
  assert.deepEqual([signed(original, countryWest), signed(original, countryEast)], [west, east]);
  return { prepared, west, east, a, b, pages, perOwner };
}
function cropFor(a: XZ, b: XZ): Bounds {
  const c = interpolate(a, b, .5), x = Math.floor((c.x - 96) / 8) * 8, z = Math.floor((c.z - 96) / 8) * 8;
  return { min: { x, z }, max: { x: x + 192, z: z + 192 } };
}
const stock = (p: Instance) => p.classId === "road" || p.classId === "junction";
const isNew = (p: Instance) => !!p.source && seam({ id: p.source });
const paired = (p: Instance) => stock(p) && (isNew(p) || p.source === countryWest || p.source === countryEast);
const digest = (v: unknown) => createHash("sha256").update(JSON.stringify(v, (_, value: unknown) =>
  ArrayBuffer.isView(value) ? [
    value.constructor.name, value.byteLength,
    createHash("sha256").update(new Uint8Array(value.buffer, value.byteOffset, value.byteLength)).digest("hex"),
  ] : value,
)).digest("hex");

async function drive(map: VectorMap, lod: Lod, reverse = false) {
  const { west, east, a, b, pages, perOwner } = witness(map);
  assert.equal(pages.length, 2, "both original halves must use different page owners");
  assert.equal(perOwner[0]!.length, 1);
  assert.deepEqual(perOwner[0], perOwner[1], "both observers must plan the same completed seam");
  const [newLine] = perOwner[0]!;
  assert(newLine?.kind === "line");
  assert.equal(newLine.width, west.width);
  assert.equal(newLine.width, east.width);
  assert.equal(newLine.points.length, 2);
  assert.deepEqual([...newLine.points].sort((p, q) => p.x - q.x), [a, b]);
  const from = openVectorGeneration(map), crop = cropFor(a, b);
  const results = [];
  for (const page of reverse ? [...pages].reverse() : pages) {
    const result = await from.page({ page, lod, crop });
    assert.deepEqual(result.issues, []);
    results.push(result);
  }
  const all = results.flatMap((result) => result.instances.filter(paired));
  const added = all.filter(isNew);
  assert.equal(added.length, 1);
  const actual = added[0]!;
  assert(actual.meshes.some((part) => part.material === "routes:road"));
  assert(actual.meshes.some((part) => part.material === "routes:walk"), "continuation cannot discard the original banks");
  assert(results.some((result) => pageKey(result.page) !== pageKey(owner(actual.at)) &&
    result.dependencies.some((page) => pageKey(page) === pageKey(owner(actual.at)))));
  assert.equal(new Set(all.map((p) => p.id)).size, all.length);
  assert(!results.some((p) => p.instances.some((i) => isNew(i) && i.classId === "bridge")));

  const grid = new SurfaceGrid(crop);
  for (const item of all) for (const mesh of item.meshes)
    if (mesh.material === "routes:road" || mesh.material === "routes:walk")
      for (const _ of grid.add(item, mesh)) void _;
  const inYaw = heading(west.points[0]!, a), seamYaw = heading(a, b), outYaw = heading(b, east.points[1]!);
  const between = distance(a, b);
  const tracks = (d: number, side: number) => d < 0 ? offset(a, inYaw, side, d) :
    d <= between ? offset(a, seamYaw, side, d) : offset(b, outYaw, side, d - between);
  let wheels = 0, banks = 0;
  // Probe all four physical wheels of two opposing cars, including both
  // seams and their stock degree-two approaches, in native metres.
  for (let d = -19.95; d <= between + 19.95; d += .15)
    for (const lane of [-1.88, -.51, .51, 1.88]) {
      const p = tracks(d, lane), hit = grid.sample(p.x, p.z);
      assert(hit?.kind === "road" && Math.abs(hit.y - 5.08) < .004,
        JSON.stringify({ seed: map.seed, lod, d, lane, p, hit }));
      wheels++;
    }
  // On the straight variant both walking banks extend through the seams.
  // On the skew case the hubs own the shaped sidewalk bends, so test its
  // joined runway banks and the signed approach portions beyond each hub.
  const walkStations = Math.abs(inYaw - seamYaw) < .0001
    ? Array.from({ length: Math.floor((between + 24) / .4) }, (_, i) => i * .4 - 12)
    : [-16, -13, 10, 14, 17, 22, 26, between - 10, between + 13, between + 16];
  for (const d of walkStations) for (const side of [-(west.width! / 2 - .42), west.width! / 2 - .42]) {
    const p = tracks(d, side), hit = grid.sample(p.x, p.z);
    assert(hit?.kind === "walk" && Math.abs(hit.y - 5.23) < .006,
      JSON.stringify({ seed: map.seed, lod, d, side, p, hit }));
    banks++;
  }
  return { wheels, banks, added: actual.id, total: all.length, check: digest(all.sort((p, q) => p.id.localeCompare(q.id))) };
}

for (const fixture of [axis, skew]) {
  it("stitches both opted-in signed tips across a native page seam for seed " + fixture.seed, async () => {
    const regular = drawing(fixture), text = JSON.stringify(regular);
    assert(!text.includes(":short-seam"), "automatic seams never belong in editor exports");
    const reopened = validateMap(JSON.parse(text) as unknown).map;
    assert(reopened);
    const reordered = { ...reopened, features: [...reopened.features].reverse() };
    const full = [0, 2] as const;
    const facts = await Promise.all(full.map(async (lod) => {
      const [one, other] = await Promise.all([drive(regular, lod), drive(reordered, lod, true)]);
      assert.deepEqual(one, other, "saved input order or page request order cannot fork the signed road");
      return { lod, ...one };
    }));
    console.info("short-road-native", JSON.stringify({ seed: fixture.seed, gap: distance(
      signed(regular, countryWest).points[1]!, signed(regular, countryEast).points[0]!),
      facts: facts.map(({ lod, wheels, banks }) => ({ lod, wheels, banks })),
    }));
  }, 60_000);
}

it("does not fill an unrequested, ambiguous, misaligned, intersected, wet or reserved gap", () => {
  for (const variant of ["unselected", "different-section", "water", "reserved", "crossing", "ambiguous", "skew"] as const) {
    const draft = drawing(axis, variant), { prepared, a, b, perOwner } = witness(draft);
    assert(perOwner.every((rows) => rows.length === 0), "unexpected short seam: " + variant);
    const wet = surfaceFor(prepared.forPage(owner(interpolate(a, b, .5))));
    if (variant === "water") assert(wet.waterAt(interpolate(a, b, .5)) !== undefined);
  }
});

