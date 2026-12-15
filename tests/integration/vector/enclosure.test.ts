import { inferredBorough } from "./enclosure-map";
import { createHash } from "node:crypto";
import { it, expect } from "vitest";
import {
  LIMITS,
  openVectorGeneration,
  owner,
  validateMap,
  type Area,
  type Feature,
  type Instance,
  type Page,
  type VectorMap,
  type XZ,
  type XYZ,
} from "@scenurgy/generation-pack";
import { skyFor } from "@scenurgy/generation-pack/sky";
import { examples } from "../../../apps/client/generation/examples";
import { frameFor } from "../../../apps/client/generation/vectors";
import { prepareChannels } from "../../../apps/client/generation/channels";
import { buffers, packetBytes, readPacket } from "../../../apps/client/generation/packet";

function town(seed = 829): VectorMap {
  const active = examples.find((v) => v.name === "Double-wall Borough");
  if (!active) throw Error("Double-wall example was not registered.");
  return { ...active.map, seed };
}
const zone = (map: VectorMap): Area => {
  const city = map.features.find((f) => f.kind === "area" && f.enclosure);
  if (!city || city.kind !== "area") throw Error("No city enclosure.");
  return city;
};
const replace = (map: VectorMap, next: Feature): VectorMap => ({
  ...map,
  features: map.features.map((f) => (f.id === next.id ? next : f)),
});
const add = (map: VectorMap, f: Feature): VectorMap => ({ ...map, features: [...map.features, f] });
const installed = (i: Instance) => i.providerId === "buildings.fortification";
const room = (i: Instance) =>
  i.classId === "merchant-house" || i.classId === "masonry-house" || i.classId === "coaching-inn";

it("validates both references independent of order; never infers a missing half", () => {
  const map = town(),
    c = zone(map);
  const order = { ...map, features: [...map.features].reverse() };
  expect(validateMap(order).map).toEqual(validateMap(map).map);
  for (const request of [
    { approach: "South-ascent", outer: "Low-trace" },
    { approach: "South-ascent", inner: "High-trace" },
    { approach: "South-ascent", outer: "Low-trace", inner: "Low-trace" },
    { approach: "South-ascent", outer: "South-ascent", inner: "High-trace" },
    { approach: "Unknown" },
    { approach: "High-trace" },
    { approach: "Market-cross" },
  ]) {
    const issue = validateMap(replace(map, { ...c, enclosure: request })).issues[0];
    expect(issue?.source).toBe(c.id);
  }
  expect(
    validateMap(replace(map, { ...c, enclosure: { approach: "South-ascent" } })).issues,
  ).toEqual([]);
});

it("rejects a thin modern strip across a wall, inland flooding, an extra cut, a skipped gate and an occupied court", async () => {
  const map = town(),
    c = zone(map);
  const strip = [
    { x: -51, z: -41.11 },
    { x: -39, z: -41.11 },
    { x: -39, z: -41.07 },
    { x: -51, z: -41.07 },
  ];
  const wrong = replace(map, {
    ...c,
    enclosure: { approach: "Upper-place", outer: "Low-trace", inner: "High-trace" },
  });
  const lost = await openVectorGeneration(wrong).page({ page: { x: 0, z: 0 }, lod: 2 });
  expect(lost.issues[0]?.source).toEqual(c.id);
  for (const conflict of [
    { ...map, context: { ...map.context, era: "modern" } },
    add(map, {
      kind: "area",
      id: "New-road",
      role: "context",
      points: strip,
      context: { era: "modern" },
    }),
    add(map, {
      kind: "area",
      id: "Flood",
      role: "lake",
      points: [
        { x: -9, z: -61 },
        { x: 11, z: -61 },
        { x: 11, z: -29 },
        { x: -9, z: -29 },
      ],
    }),
    add(map, {
      kind: "line",
      id: "Breach",
      role: "road",
      width: 4,
      points: [
        { x: -55, z: -83 },
        { x: -55, z: 35 },
      ],
    }),
  ]) {
    const city = openVectorGeneration(conflict);
    for (const job of [
      { page: { x: 0, z: 0 }, lod: 0 as const },
      { page: { x: -2, z: -2 }, lod: 2 as const, horizon: true as const },
    ]) {
      const r = await city.page(job);
      expect(r.issues[0]?.source).toBe(c.id);
      expect(r.instances).toHaveLength(0);
    }
  }
  const occupied = add(map, {
    id: "Lost-well",
    kind: "point",
    role: "object",
    at: { x: 72, z: -21 },
    need: { classId: "draw-well" },
  });
  const r = await openVectorGeneration(occupied).page({ page: { x: 0, z: -1 }, lod: 0 });
  expect(r.issues[0]?.source).toBe("Lost-well");
  expect(r.instances).toHaveLength(0);
});

function crossing(scene: Instance[], roads: Set<string>, first: Instance, last: Instance) {
  const tris: { a: XYZ; b: XYZ; c: XYZ; det: number; road: boolean; soil: boolean }[] = [];
  for (const i of scene) {
    const cs = Math.cos(i.yaw),
      sn = Math.sin(i.yaw);
    if (
      !["terrain", "road", "junction", "town-gatehouse", "wall-tower", "curtain-wall"].includes(
        i.classId,
      ) &&
      !i.meshes.some((m) => m.part === "horizon")
    )
      continue;
    for (const m of i.meshes) {
      const at = (k: number) => {
        const index = 3 * Number(m.indices[k]);
        const x = Number(m.positions[index]),
          z = Number(m.positions[index + 2]);
        return {
          x: i.at.x + cs * x + sn * z,
          y: i.at.y + Number(m.positions[index + 1]),
          z: i.at.z + cs * z - sn * x,
        };
      };
      let run = 0;
      for (let k = 0; k < m.indices.length; k += 3) {
        const a = at(k),
          b = at(k + 1),
          c = at(k + 2);
        if (
          Math.max(a.x, b.x, c.x) < Math.min(first.at.x, last.at.x) - 4 ||
          Math.min(a.x, b.x, c.x) > Math.max(first.at.x, last.at.x) + 4 ||
          Math.min(a.z, b.z, c.z) > last.at.z + 8 ||
          Math.max(a.z, b.z, c.z) < first.at.z - 8
        )
          continue;
        const det = (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
        if (Math.abs(det) < 1e-9) continue;
        let surface = m.surfaces?.[run];
        while (surface && surface.firstIndex + surface.indexCount <= k)
          surface = m.surfaces?.[++run];
        const road = roads.has(i.id) || (!!surface && roads.has(surface.part));
        tris.push({ a, b, c, det, road, soil: i.classId === "terrain" });
      }
    }
  }
  return (p: XZ, previous: number, margin = false) => {
    let floor = -Infinity,
      stone = -Infinity,
      ceiling = Infinity,
      soil = -Infinity;
    for (const { a, b, c, det, road, soil: land } of tris) {
      const u = ((p.x - a.x) * (c.z - a.z) - (p.z - a.z) * (c.x - a.x)) / det;
      const v = ((b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x)) / det;
      if (u < -0.000005 || v < -0.000005 || u + v > 1.000005) continue;
      const y = a.y + u * (b.y - a.y) + v * (c.y - a.y);
      if (land) soil = Math.max(soil, y);
      else if (road) floor = Math.max(floor, y);
      else if (y < previous + 0.21) stone = Math.max(stone, y);
      else ceiling = Math.min(ceiling, y);
    }
    const level = Math.max(floor, stone);
    if (
      // One bearer only. Comparing max(floor,stone) alone concealed a
      // coplanar full-width stone sill under the street at every gate.
      Number.isFinite(floor) === margin ||
      Number.isFinite(stone) !== margin ||
      Math.abs(level - previous) > 0.19 ||
      ceiling - level < 2.12 ||
      soil > level + 0.015
    )
      throw Error(
        "Gate or connecting bend lost bearing: " +
          JSON.stringify({ p, previous, floor, stone, soil, ceiling }),
      );
    return level;
  };
}
function traverse(map: VectorMap, scene: Instance[], markers: Instance[]) {
  const roadIds = new Set(
    markers.filter((i) => i.classId === "road" || i.classId === "junction").map((i) => i.id),
  );
  const line = map.features.find((f) => f.id === zone(map).enclosure?.approach);
  const gates = markers
    .filter((i) => i.classId === "town-gatehouse")
    .sort((a, b) => a.at.z - b.at.z);
  const first = gates[0],
    last = gates[1];
  if (!first || !last || !line || line.kind !== "line") throw Error("Missing gate or street");
  const ray = crossing(scene, roadIds, first, last);
  const path = [
    { x: first.at.x, z: first.at.z - 7 },
    ...line.points.filter((p) => p.z > first.at.z && p.z < last.at.z),
    { x: last.at.x, z: last.at.z + 7 },
  ];
  // Test a two-metre swept lane. A perpendicular offset of a polyline
  // jumps at each vertex, even on a fully paved turn. Round the witness
  // only (never the street) using tangent arcs at the actual junctions.
  type Station = { x: number; z: number; tx: number; tz: number };
  const track: Station[] = [];
  const along = (a: XZ, b: XZ, t: number) => ({
    x: a.x + (b.x - a.x) * t,
    z: a.z + (b.z - a.z) * t,
  });
  const span = (a: XZ, b: XZ) => Math.hypot(b.x - a.x, b.z - a.z);
  function curve(a: XZ, b: XZ, c: XZ) {
    const n = Math.ceil((2 * Math.max(span(a, b), span(b, c))) / 0.066);
    for (let j = 0; j <= n; j++) {
      const t = j / n,
        v = along(a, b, t),
        w = along(b, c, t),
        d = span(v, w);
      track.push({ ...along(v, w, t), tx: (w.x - v.x) / d, tz: (w.z - v.z) / d });
    }
  }
  let from = path[0];
  if (!from) throw Error("Missing entrance");
  for (let k = 1; k < path.length; k++) {
    const turn = path[k],
      finish = path[k + 1];
    if (!turn) throw Error("Missing bend");
    const r = finish
      ? Math.min(line.width ?? 3.5, 0.44 * span(from, turn), 0.44 * span(turn, finish))
      : 0;
    const enter = along(turn, from, r / span(turn, from));
    curve(from, along(from, enter, 0.5), enter);
    if (finish) {
      const leave = along(turn, finish, r / span(turn, finish));
      curve(enter, turn, leave);
      from = leave;
    }
  }
  // Probe the unmodified points too: an unrelated side path must not
  // suffice to pass this contract if the actual centre is broken.
  for (const p of path) ray(p, first.at.y);
  let maxStep = 0;
  for (const lateral of [-1, -0.5, 0, 0.5, 1]) {
    let level = first.at.y;
    for (const { x, z, tx, tz } of track) {
      const next = ray({ x: x + tz * lateral, z: z - tx * lateral }, level);
      maxStep = Math.max(maxStep, Math.abs(next - level));
      level = next;
    }
  }
  // At both sides of both openings, alternate samples on the road,
  // on the first centimetre of stone and just inside the stone jamb.
  // Each mesh uses the identical transverse socket plane. Avoid casting a
  // ray exactly on two adjacent triangles' common mathematical edge.
  for (const gate of gates) {
    const half = Number(gate.params?.throughWidth) / 2,
      hole = Number(gate.params?.passWidth) / 2;
    const halfDepth = Number(gate.params?.length) / 2;
    expect(half * 2).toBe(line.width);
    expect(hole - half).toBeCloseTo(0.175, 6);
    for (const side of [-1, 1])
      for (let j = 0; j <= 32; j++) {
        const y = gate.at.y + (Number(gate.params?.rise) * j) / 32;
        const z = gate.at.z + (halfDepth - 0.01) * (j / 16 - 1);
        for (const width of [half - 0.01, half + 0.01, hole - 0.01]) {
          const level = ray({ x: gate.at.x + side * width, z }, y, width > half);
          expect(Math.abs(level - y)).toBeLessThan(0.004);
        }
      }
  }
  return maxStep;
}

it("owns both seam-spanning gates once, at native Near/Mid/Far and horizon; walks both arches including the dog-leg", async () => {
  const map = town();
  const start = owner(frameFor(map.features, map.mode));
  expect(start).toEqual({ x: 0, z: 0 });
  const pages = [start, { x: -1, z: -1 }, { x: 0, z: -1 }, { x: -1, z: 0 }, { x: 1, z: 0 }];
  const sky = await skyFor(map.seed, 15, 0);
  async function sample(order: readonly Page[]) {
    const engine = openVectorGeneration(map),
      native: Instance[] = [],
      mid: Instance[] = [],
      distant: Instance[] = [],
      far: Instance[] = [];
    const records = [];
    for (const page of order) {
      const near = await engine.page({ page, lod: 0 });
      expect(near.issues).toEqual([]);
      const sites = near.instances.filter(installed);
      const medium = await engine.page({ page, lod: 1 });
      expect(medium.issues).toEqual([]);
      const rough = await engine.page({ page, lod: 2 });
      expect(rough.issues).toEqual([]);
      const ids = (items: readonly Instance[]) =>
        items.filter(installed).map((i) => [i.id, i.at, i.yaw, i.params]);
      expect(ids(near.instances)).toEqual(ids(rough.instances));
      expect(ids(near.instances)).toEqual(ids(medium.instances));
      mid.push(...medium.instances);
      if (page.x === 1 && page.z === 0) {
        // The wall used to isolate two inferred links here. No authored
        // road reaches this narrow outer sliver of this particular district.
        expect(
          near.instances.filter((i) => i.classId === "road" || i.classId === "junction"),
        ).toEqual([]);
      }
      native.push(...near.instances);
      far.push(...rough.instances);
      for (const i of sites) {
        expect(owner(i.at)).toEqual(page);
        expect(i.source).toBe("Upper-borough");
        expect(i.context?.era).toBe("medieval");
      }
      if (page.x === 0 && page.z === -1) {
        expect(near.dependencies).toContainEqual({ x: 0, z: 0 });
        expect(near.dependencies).toContainEqual({ x: -1, z: -1 });
      }
      for (const i of sites.filter((i) => i.classId === "town-gatehouse")) {
        const east = page.x === -1;
        const crop = east
          ? { min: { x: 0.6, z: i.at.z - 1 }, max: { x: 2, z: i.at.z + 1 } }
          : { min: { x: i.at.x - 1, z: -1.5 }, max: { x: i.at.x + 1, z: -0.5 } };
        const sliver = await engine.page({ page, lod: 0, crop });
        expect(sliver.issues).toEqual([]);
        expect(sliver.instances.find((j) => i.id === j.id)?.at).toEqual(i.at);
      }
      const sector = { x: 2 * Math.floor(page.x / 2) || 0, z: 2 * Math.floor(page.z / 2) || 0 };
      const horizon = await engine.page({ page: sector, lod: 2, horizon: true });
      expect(horizon.issues).toEqual([]);
      const tile = horizon.instances.find(
        (i) => owner(i.at).x === page.x && owner(i.at).z === page.z,
      );
      const mass = tile?.meshes.find((m) => m.part === "horizon");
      if (!tile || !mass) throw Error("Missing survey");
      distant.push({ ...tile, meshes: [mass] });
      const keys = mass.surfaces?.map((r) => r.part);
      for (const i of sites) expect(keys).toContain(i.id);
      const stamp = { epoch: 1, revision: 1, page, lod: 0 as const };
      const coarse = { ...stamp, page: sector, lod: 2 as const, horizon: true as const };
      const sizes = [
        readPacket({ stamp, result: near, sky, elapsedMs: 0 }, stamp),
        ...([medium, rough] as const).map((result, i) => {
          const request = { ...stamp, lod: i === 0 ? (1 as const) : (2 as const) };
          return readPacket({ stamp: request, result, sky, elapsedMs: 0 }, request);
        }),
        readPacket({ stamp: coarse, result: horizon, elapsedMs: 0 }, coarse),
      ].map((raw) => {
        const packet = structuredClone(raw);
        prepareChannels(packet);
        const bytes = packetBytes(packet);
        expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
        const hash = createHash("sha256");
        for (const buffer of buffers(packet)) hash.update(new Uint8Array(buffer));
        hash.update(JSON.stringify(packet.result.instances.map((i) => [i.id, i.at, i.params])));
        return { bytes, digest: hash.digest("hex") };
      });
      records.push({
        page,
        sites: sites.length,
        houses: near.instances.filter(room).length,
        sizes,
      });
    }
    expect(native.filter((i) => i.classId === "town-gatehouse")).toHaveLength(2);
    expect(native.filter(room).length).toBeGreaterThan(12);
    const readings = [
      traverse(map, native, native),
      traverse(map, mid, native),
      traverse(map, far, native),
      traverse(map, distant, native),
    ];
    return { records, readings };
  }
  const a = await sample(pages);
  const b = await sample([...pages].reverse());
  expect(a.records).toEqual(b.records.reverse());
  expect(a.readings).toEqual(b.readings);
  if (process.env.SCENURGY_URBAN_QA === "1") console.log("FORT_PACKET", JSON.stringify(a));
}, 120000);

it("fits both unpinned circuits at a different Medieval tradition without making them a house style", async () => {
  const map = inferredBorough();
  let stone = 0;
  const lane: Instance[] = [];
  const engine = openVectorGeneration(map);
  const unique = new Set<string>();
  for (const z of [-1, 0]) {
    const page = await engine.page({ page: { x: 0, z }, lod: 0 });
    expect(page.issues).toEqual([]);
    lane.push(...page.instances);
    for (const i of page.instances) {
      if (i.classId === "town-gatehouse") unique.add(i.id);
      expect(i.classId).not.toBe("merchant-house");
      if (i.classId === "masonry-house") stone++;
    }
  }
  expect(unique.size).toBe(2);
  expect(stone).toBeGreaterThan(0);
  expect(traverse(map, lane, lane)).toBeLessThan(0.02);
}, 60000);
