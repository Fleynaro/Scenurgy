import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import {
  openVectorGeneration,
  pageBounds,
  type Area,
  type Context,
  type Feature,
  type Instance,
  type Line,
  type Lod,
  type Page,
  type PageResult,
  type VectorMap,
  type XZ,
} from "@scenurgy/generation-pack";
import { validateMap } from "@scenurgy/generation-pack/authoring";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { createFeature } from "../../../apps/client/generation/vectors";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";

const point = (x: number, z: number) => ({ x, z });
const ring = (a: number, b: number, c: number, d: number) => [
  point(a, b),
  point(c, b),
  point(c, d),
  point(a, d),
];
const WEST = { x: -3, z: 0 };
const WEST_WATER = { x: -2, z: 0 };
const EAST_LEFT = { x: 1, z: 0 };
const EAST_RIGHT = { x: 2, z: 0 };
const EAST_WATER = { x: 3, z: 0 };
const BELOW_STROKE = { x: 3, z: -3 };

/** Reproduce the board tool's IDs and coordinate requests, then go through
 * the ordinary export/import validator. No scoped provider substitutes. */
function drawing(seed: number) {
  const features: Feature[] = [];
  const draft: VectorMap = {
    version: 1,
    mode: "exterior",
    seed,
    context: { region: "russia", era: "modern", density: 0.37, urbanSpread: 0, urbanRelief: 0 },
    features,
  };
  function addArea(
    role: Area["role"],
    points: readonly XZ[],
    context?: Context,
    priority?: number,
  ) {
    const f = createFeature(draft, "area", role, points, 0);
    if (f?.kind !== "area") throw Error("Unavailable area tool: " + role);
    const out = {
      ...f,
      ...(context && { context }),
      ...(priority === undefined ? {} : { priority }),
    };
    features.push(out);
    return out;
  }
  function addLine(role: Line["role"], points: readonly XZ[], width: number) {
    const f = createFeature(draft, "line", role, points, 0);
    if (f?.kind !== "line") throw Error("Unavailable line tool: " + role);
    const out = { ...f, width };
    features.push(out);
    return out;
  }
  const west = addArea(
    "city",
    [point(-460, -300), point(-110, -316), point(-102, 291), point(-465, 305)],
    { region: "american", density: 0.36 },
  );
  const east = addArea(
    "city",
    [point(105, -327), point(560, -310), point(553, 330), point(114, 301)],
    { region: "russia", density: 0.38 },
  );
  const market = addArea("district", ring(-425, 10, -276, 193), {
    density: 0.58,
    centrality: 0.36,
    plantCover: 0.2,
  });
  const gardens = addArea("district", ring(142, -230, 401, 232), {
    density: 0.37,
    centrality: 0.2,
    plantCover: 0.64,
  });
  const westRiver = addLine("river", [point(-270, -255), point(-239, 12), point(-213, 213)], 22);
  const eastRiver = addLine("river", [point(448, -216), point(466, 56), point(432, 295)], 34);
  const road = addLine("road", [point(-432, 48), point(-329, 63)], 12);
  addLine("road", [point(146, 211), point(298, 224)], 9);
  const control = addArea("context", ring(133, -248, 402, 245), { urbanRelief: 0 }, 2);
  return { draft, control, west, east, market, gardens, westRiver, eastRiver, road };
}

function imported(source: VectorMap) {
  const canonical = validateMap(JSON.parse(JSON.stringify(source)));
  expect(canonical.issues).toEqual([]);
  if (!canonical.map) throw Error("World Editor drawing refused");
  return canonical.map;
}
const pageId = ({ x, z }: Page) => x + "," + z;
function hashItems(items: readonly Instance[]) {
  const sha = createHash("sha256");
  const sort = (x: Instance, y: Instance) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0);
  for (const instance of [...items].sort(sort)) {
    const { meshes, ...descriptor } = instance;
    sha.update(JSON.stringify(descriptor));
    for (const mesh of meshes) {
      const {
        positions,
        normals,
        indices,
        colors,
        flow,
        courseWidth,
        courseProfile,
        entryCourses,
        surfaceMap,
        ...story
      } = mesh;
      sha.update(JSON.stringify(story));
      if (surfaceMap) {
        const { rgba, uv, ...layout } = surfaceMap;
        sha.update(JSON.stringify([layout, rgba.byteLength, uv.byteLength]));
      }
      for (const blob of [
        positions,
        normals,
        indices,
        colors,
        flow,
        courseWidth,
        courseProfile,
        entryCourses,
        surfaceMap?.rgba,
        surfaceMap?.uv,
      ]) {
        sha.update(String(blob?.byteLength ?? 0) + ":");
        if (blob) sha.update(Buffer.from(blob.buffer, blob.byteOffset, blob.byteLength));
      }
    }
  }
  return [items.length, sha.digest("hex")] as const;
}
function land(page: PageResult) {
  const ys = new Map<string, number>(),
    grid = new SurfaceGrid(page.bounds);
  for (const i of page.instances)
    for (const m of i.meshes) {
      if (m.part !== "terrain") continue;
      for (const _ of grid.add(i, m)) void _;
      for (let k = 0; k < m.positions.length; k += 3)
        ys.set(
          i.at.x + m.positions[k]! + "," + (i.at.z + m.positions[k + 2]!),
          i.at.y + m.positions[k + 1]!,
        );
    }
  if (ys.size === 0) throw Error("No native soil for " + pageId(page.page));
  return { ys, grid };
}

/** Barycentric intersection of the actual clipped native water triangles,
 * independent of the analytic distance/survey query. */
function waterAfterClip(page: PageResult, p: XZ) {
  const sign = (a: XZ, b: XZ) => (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x);
  for (const i of page.instances)
    for (const m of i.meshes) {
      if (i.classId !== "water") continue;
      const vertex = (k: number) =>
        point(i.at.x + m.positions[3 * k]!, i.at.z + m.positions[3 * k + 2]!);
      for (let k = 0; k < m.indices.length; k += 3) {
        const a = vertex(m.indices[k]!),
          b = vertex(m.indices[k + 1]!),
          c = vertex(m.indices[k + 2]!);
        const u = sign(a, b),
          v = sign(b, c),
          w = sign(c, a);
        if (Math.min(u, v, w) >= -1e-6 || Math.max(u, v, w) <= 1e-6) return true;
      }
    }
  return false;
}

/** Materialize real signed owners through the same vector-generation entry
 * point used by the Editor preview, with no substitute provider or renderer. */
async function collect(map: VectorMap, pages: readonly Page[], lod: Lod = 1) {
  const world = openVectorGeneration(map),
    out = new Map<string, PageResult>();
  for (const page of pages) {
    const result = await world.page({ page, lod });
    expect(result.issues).toEqual([]);
    out.set(pageId(page), result);
  }
  return out;
}

it.each([23041, 30691])(
  "replays two authored cities and rivers in reversed signed page order, seed %d",
  async (seed) => {
    const authored = drawing(seed),
      flat = imported(authored.draft);
    // Only choice changed by the author. All shapes and two water strokes
    // are copied untouched from the same saved map.
    const roll = imported({
      ...flat,
      features: flat.features.map((f) =>
        f.id !== authored.control.id ? f : { ...f, context: { urbanRelief: 1 } },
      ),
    });
    const reverse = imported({ ...roll, features: [...roll.features].reverse() });
    const expected = flat.features.filter((f) => f.id !== authored.control.id);
    expect(roll.features.filter((f) => f.id !== authored.control.id)).toEqual(expected);
    const prep = prepareMap(roll).prepared;
    if (!prep) throw Error("No native generation plan");
    const rivers = prep.map.features.filter((f) => f.role === "river");
    expect(rivers).toEqual([authored.westRiver, authored.eastRiver]);
    expect(prep.contextAt(point(-360, 84))).toMatchObject({
      region: "american",
      density: 0.58,
      plantCover: 0.2,
    });
    expect(prep.contextAt(point(227, 86))).toMatchObject({
      region: "russia",
      density: 0.37,
      plantCover: 0.64,
      urbanRelief: 1,
    });
    expect(prep.contextAt(point(430, 126))).toMatchObject({
      region: "russia",
      density: 0.38,
      urbanRelief: 0,
    });
    const order = [WEST, WEST_WATER, EAST_LEFT, EAST_RIGHT, EAST_WATER, BELOW_STROKE];
    const normal = await collect(roll, order);
    const opposite = await collect(reverse, [...order].reverse());
    for (const [id, a] of normal) {
      const b = opposite.get(id)!;
      expect(hashItems(a.instances)).toEqual(hashItems(b.instances));
      expect(a.dependencies).toEqual(b.dependencies);
    }
    const prior = await collect(flat, [
      WEST,
      WEST_WATER,
      EAST_LEFT,
      EAST_RIGHT,
      EAST_WATER,
      BELOW_STROKE,
    ]);
    expect(hashItems(normal.get(pageId(WEST))!.instances)).toEqual(
      hashItems(prior.get(pageId(WEST))!.instances),
    );
    const controls = normal
      .get(pageId(WEST))!
      .instances.filter((i) => i.source === authored.road.id);
    expect(controls.length).toBeGreaterThan(0);
    expect(hashItems(controls)).toEqual(
      hashItems(prior.get(pageId(WEST))!.instances.filter((i) => i.source === authored.road.id)),
    );

    // Both independent channels and the finite end of a chosen short stroke
    // have positive/negative evidence in actual indexed native vertices.
    const probes = [
      { page: WEST_WATER, inside: point(-233, 64), outside: point(-215, 64) },
      { page: EAST_WATER, inside: point(465, 64), outside: point(490, 64) },
    ];
    const field = surfaceFor(roll),
      oldField = surfaceFor(flat);
    for (const { page, inside, outside } of probes) {
      const a = normal.get(pageId(page))!,
        b = prior.get(pageId(page))!;
      expect(field.waterAt(inside)).toBe(0);
      expect(field.waterAt(outside)).toBeUndefined();
      expect(field.waterAt(inside)).toBe(oldField.waterAt(inside));
      expect(waterAfterClip(a, inside)).toBe(true);
      expect(waterAfterClip(a, outside)).toBe(false);
      expect(hashItems(a.instances.filter((i) => i.classId === "water"))).toEqual(
        hashItems(b.instances.filter((i) => i.classId === "water")),
      );
    }
    const beyond = point(444, -275);
    expect(pageBounds(BELOW_STROKE).min.z).toBeLessThan(beyond.z);
    expect(field.waterAt(beyond)).toBeUndefined();
    expect(field.waterAt(point(-274, -286))).toBeUndefined();
    expect(waterAfterClip(normal.get(pageId(BELOW_STROKE))!, beyond)).toBe(false);

    const west = land(normal.get(pageId(EAST_LEFT))!),
      east = land(normal.get(pageId(EAST_RIGHT))!);
    const baseline = land(prior.get(pageId(EAST_LEFT))!);
    let changes = 0,
      peak = 0,
      contact = 0;
    for (let z = 0; z <= 128; z += 4) expect(west.ys.get("256," + z)).toBe(east.ys.get("256," + z));
    for (const [key, y] of west.ys) {
      const old = baseline.ys.get(key)!;
      const delta = Math.abs(y - old);
      if (delta > 0.08) changes++;
      peak = Math.max(peak, delta);
    }
    for (let x = 173; x < 252; x += 5.5)
      for (let z = 8; z < 121; z += 6.3) {
        const a = west.grid.sample(x, z),
          b = baseline.grid.sample(x, z);
        if (a?.kind === "terrain" && b?.kind === "terrain" && Math.abs(a.y - b.y) > 0.12) contact++;
        expect(oldField.waterAt(point(x, z))).toBeUndefined();
      }
    console.info("World Editor authored A/B", {
      seed,
      owners: normal.size,
      roadStock: controls.length,
      changes,
      peak,
      contact,
    });
    expect(changes).toBeGreaterThan(150);
    expect(peak).toBeGreaterThan(0.35);
    expect(contact).toBeGreaterThan(25);
  },
  75000,
);

it("keeps two authored city styles, rivers and a separate lake after a service edit", async () => {
  const { draft, westRiver, eastRiver } = drawing(23041);
  const continued = { ...westRiver, continuation: "end" } satisfies Line;
  const lake = createFeature(draft, "area", "lake", ring(350, -247, 408, -199), 0);
  if (lake?.kind !== "area") throw Error("Editor lake tool unavailable");
  const map = imported({
    ...draft,
    features: [...draft.features.map((f) => (f.id === westRiver.id ? continued : f)), lake],
  });
  const plan = prepareMap(map).prepared;
  if (!plan) throw Error("Missing admitted plan");
  for (const original of [continued, eastRiver, lake]) {
    expect(plan.map.features.find((f) => f.id === original.id)).toEqual(original);
  }
  const tail = plan.map.features.find((f) => f.id === "~auto:river-extension:" + westRiver.id + ":end");
  if (tail?.kind !== "line") throw Error("Missing opted-in river extension");
  expect(tail.points[0]).toEqual(westRiver.points.at(-1));
  const upriver = tail.points.find(({ z }) => z > 256 && z < 384);
  if (!upriver) throw Error("Expected the river to continue into the next signed owner");

  const riverTailPage = { x: -2, z: 2 };
  const lakeWest = { x: 2, z: -2 };
  const lakeEast = { x: 3, z: -2 };
  const before = await collect(map, [WEST, EAST_LEFT, WEST_WATER, EAST_WATER, riverTailPage, lakeWest, lakeEast]);
  function instances(pages: ReadonlyMap<string, PageResult>, page: Page) {
    const result = pages.get(pageId(page));
    if (!result) throw Error("Missing generated owner " + pageId(page));
    return result;
  }
  const west = instances(before, WEST), east = instances(before, EAST_LEFT);
  const american = west.instances.find((i) => i.providerId === "buildings.apartments");
  const russian = east.instances.find((i) => i.providerId === "russia.izba");
  if (!american || !russian) throw Error("Both real regional building programmes must be visible");
  expect(plan.contextAt(american.at).region).toBe("american");
  expect(plan.contextAt(russian.at).region).toBe("russia");
  expect(west.instances.some((i) => i.providerId.startsWith("russia."))).toBe(false);

  // Check real indexed water on both sides of the lake seam. The separate
  // river reaches and the dry gap catch a lake-as-river or joining fallback.
  for (const [page, at] of [
    [WEST_WATER, point(-233, 64)], [EAST_WATER, point(465, 64)], [riverTailPage, upriver],
    [lakeWest, point(383.99, -220)], [lakeEast, point(384.01, -220)],
  ] as const) {
    expect(waterAfterClip(instances(before, page), at)).toBe(true);
  }
  const gap = point(422, -219);
  expect(surfaceFor(plan.map).waterAt(gap)).toBeUndefined();
  expect(waterAfterClip(instances(before, lakeEast), gap)).toBe(false);

  const at = russian.at;
  const district = createFeature(map, "area", "district", ring(at.x - 6, at.z - 6, at.x + 6, at.z + 6), 0);
  if (district?.kind !== "area") throw Error("Editor district tool unavailable");
  const edited = imported({
    ...map,
    features: [...map.features, { ...district, priority: 19, context: { landUse: "service" } }],
  });
  expect(prepareMap(edited).prepared?.contextAt(at).landUse).toBe("service");
  const after = await collect(edited, [EAST_LEFT, WEST]);
  const changed = instances(after, EAST_LEFT);
  expect(changed.instances.some((i) => i.id === russian.id)).toBe(false);
  const roads = (i: Instance) => i.classId === "road" || i.classId === "junction";
  expect(east.instances.some(roads)).toBe(true);
  expect(hashItems(changed.instances.filter(roads))).toEqual(hashItems(east.instances.filter(roads)));
  expect(hashItems(instances(after, WEST).instances)).toEqual(hashItems(west.instances));
}, 45_000);
