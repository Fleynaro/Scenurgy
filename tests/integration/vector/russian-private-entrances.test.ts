import { createResolver, openVectorGeneration, owner, LIMITS, type Lod, type Instance, type VectorMap }
  from "@scenurgy/generation-pack";
import { intersects, windowBounds } from "../../../apps/client/generation/window";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { it, expect } from "vitest";

function district(seed: number): VectorMap {
  return { version: 1, mode: "exterior", seed,
    context: { region: "russia", era: "modern", density: 0.47, urbanDetail: 0.91, cost: 0.36 },
    features: [{ id: "Ural", kind: "area", role: "settlement", points: [
      { x: -174, z: -166 }, { x: 310, z: -166 }, { x: 310, z: 306 }, { x: -174, z: 306 },
    ] }] };
}

const stamp = (item: Instance, x: number, z: number) => ({
  x: item.at.x + Math.cos(item.yaw) * x + Math.sin(item.yaw) * z,
  z: item.at.z - Math.sin(item.yaw) * x + Math.cos(item.yaw) * z,
});

async function verify(seed: number, lod: Lod) {
  const session = openVectorGeneration(district(seed));
  const rows = new Map<string, Instance>();
  const grid = new SurfaceGrid({ min:{ x:-256, z:-160 }, max:{ x:256, z:288 } });
  const seen = new Set<string>();
  let bytes = 0, triangles = 0;
  for (const page of [{ x: 0, z: 0 }, { x: -1, z: 0 }]) {
    seen.add(JSON.stringify(page));
    const result = await session.page({ page, lod });
    expect(result.issues).toEqual([]);
    const mark = { page, lod, revision: 1, epoch: 1 };
    const cost = packetBytes(readPacket({ result, stamp: mark, elapsedMs: 0 }, mark));
    expect(cost).toBeLessThanOrEqual(LIMITS.pageBytes);
    bytes += cost;
    for (const item of result.instances) {
      expect(rows.has(item.id)).toBe(false);
      rows.set(item.id, item);
      for (const mesh of item.meshes) {
        triangles += mesh.indices.length / 3;
        if (item.classId === "road" || item.classId === "junction" || item.classId === "public-paving")
          Array.from(grid.add(item, mesh));
      }
    }
  }
  const entries = [...rows.values()].filter(e => e.params?.layout === "gate-path");
  const homes = [...rows.values()].filter(e => e.classId === "house" || e.classId === "tavern");
  const kinds = new Set<string>();
  let lips = 0, shared = 0, peak = 0, sampleCount = 0;
  for (const p of entries) {
    const key = p.id.slice(0, -":gate-path".length);
    const house = rows.get(key);
    if (!house || !house.params || !p.params) throw Error("Orphan entrance: " + key);
    const { width, start, end, rise } = p.params;
    const x = Number(width) / 2 - 0.064;
    const door = stamp(house, 0, Number(house.params.depth) / 2);
    const bottom = stamp(p, 0, Number(start));
    expect(Math.hypot(bottom.x - door.x, bottom.z - door.z)).toBeLessThan(0.001);
    expect(Number(rise) - 0.03).toBeLessThanOrEqual(0.045 * (Number(end) - Number(start)));
    const mouth = stamp(p, 0, Number(end) + 0.018);
    // A declared plot can end at an approach owned by the other page.
    // Load only missing *street* owners; do not absorb extra plots into
    // the measured two-page packet budget. A private path never substitutes
    // for its own receiving road. Compact chords are shorter than 70 m.
    for (const dx of [0, -35, 35]) {
      if (grid.sample(mouth.x, mouth.z)) break;
      const page = owner(stamp(p, dx, Number(end) + 0.18));
      if (seen.has(JSON.stringify(page))) continue;
      seen.add(JSON.stringify(page));
      const extra = await session.page({ page, lod });
      expect(extra.issues).toEqual([]);
      for (const item of extra.instances) {
        if (item.classId !== "road" && item.classId !== "junction") continue;
        for (const mesh of item.meshes) Array.from(grid.add(item, mesh));
      }
    }
    const kind = rise === 0.08 ? "road" : "walk";
    const road = grid.sample(mouth.x, mouth.z);
    if (!road) throw Error("Missing residential street: " + key);
    if (road.kind !== kind || Math.abs(road.y - 5 - Number(rise)) > 0.001)
      throw Error("Wrong receiving surface: " + JSON.stringify({ key, mouth, road, rise }));
    if (!kinds.has(kind)) console.log("Gate", JSON.stringify({ seed, lod, kind, at: p.at, yaw: p.yaw, end, start }));
    kinds.add(kind);
    kinds.add(house.providerId);
    if (kind === "road") shared++;
    else lips++;
    for (const dx of [-x, 0, x]) {
      for (let i = 0; i < 45; i++) {
        const u = (i + 0.5) / 45;
        const q = stamp(p, dx, (1-u) * Number(start) + u * Number(end));
        const hit = grid.sample(q.x, q.z);
        const want = 5.03 + (Number(rise) - 0.03) * u;
        if (!hit || hit.kind !== "walk" || Math.abs(hit.y - want) > 0.001)
          throw Error("Unsupported physical path: " + JSON.stringify({ q, hit, want, key }));
        sampleCount++;
      }
      const edge = stamp(p, dx, Number(end) - 0.018);
      const tip = stamp(p, dx, Number(end) + 0.018);
      const a = grid.sample(edge.x, edge.z), b = grid.sample(tip.x, tip.z);
      if (!a || !b || b.kind !== kind || a.kind !== "walk") throw Error("Split gate opening: " + key);
      peak = Math.max(peak, Math.abs(a.y - b.y));
    }
  }
  console.log("GateFit", JSON.stringify({ seed, lod, bytes, triangles, size: rows.size, homes: homes.length,
    entries: entries.length, owners: seen.size, lips, shared, kinds: [...kinds], peak, sampleCount }));
  expect(lips + shared).toBe(entries.length);
  expect(entries.length).toBe(homes.length);
  expect(peak).toBeLessThan(0.001);
  expect(lips).toBeGreaterThan(0);
  expect(shared).toBeGreaterThan(0);
  expect(kinds.has("russia.izba")).toBe(true);
  expect(kinds.has("buildings.houses")).toBe(true);
  return entries.map(e => e.id).sort();
}

it("links real compact home entrances to signed kerbs and shared asphalt at every LOD", async () => {
  const fitted = await verify(138, 1);
  for (const lod of [0, 2] as const) expect(await verify(138, lod)).toEqual(fitted);
}, 30000);

it("fits a different settlement without adding the link to foreign stock or a detail veto", async () => {
  await verify(909, 1);
  const { context, ...rest } = district(138);
  for (const veto of [{ region: "american" as const }, { urbanDetail: 0 }]) {
    const session = openVectorGeneration({ ...rest, context: { ...context, ...veto } });
    const result = await session.page({ page: { x: 0, z: 0 }, lod: 1 });
    expect(result.issues).toEqual([]);
    expect(result.instances.some(i => i.params?.layout === "gate-path")).toBe(false);
  }
}, 30000);

it("keeps a cropped gate mouth without pulling the whole off-window building", async () => {
  const session = openVectorGeneration(district(138));
  const crop = windowBounds({ x: 0, z: 0 }, 1);
  let shown = 0;
  for (const page of [{ x: -2, z: 1 }, { x: -2, z: 0 }, { x: 1, z: 2 }]) {
    const selected = await session.page({ page, lod: 1, crop });
    const whole = await session.page({ page, lod: 1 });
    expect(selected.issues).toEqual([]);
    expect(whole.issues).toEqual([]);
    const retained = new Map(selected.instances.map(i => [i.id, i]));
    if (page.x === -2 && page.z === 1) {
      // Previously a 130,634-byte edge acquired a 231 kB invisible
      // dwelling just because the gate enlarged its crop radius.
      const stamp = { page, lod: 1 as const, revision: 1, epoch: 1 };
      const transfer = packetBytes(readPacket({ result: selected, stamp, elapsedMs: 0 }, stamp));
      expect(transfer).toBeLessThan(138000);
    }
    for (const path of whole.instances) {
      if (path.params?.layout !== "gate-path" || !intersects(path, crop)) continue;
      shown++;
      const kept = retained.get(path.id);
      expect(kept?.params).toEqual(path.params);
      expect(kept?.meshes[0]?.positions).toEqual(path.meshes[0]?.positions);
    }
  }
  expect(shown).toBeGreaterThan(0);
  // The 14×18 m western corner on this second seed is narrow enough
  // to put its actual walk 0.61 m outside the house's XZ envelope.
  const edge = openVectorGeneration(district(909));
  const page = { x: 0, z: 0 };
  const source = await edge.page({ page, lod: 1 });
  const home = JSON.stringify(["streets", "Ural", "parcel", -1, -1, "w", 0]);
  const path = source.instances.find(i => i.id === home + ":gate-path");
  if (!path) throw Error("Missing western gate in compact village");
  expect(source.instances.some(i => i.id === home)).toBe(true);
  const tip = stamp(path, 0, Number(path.params?.end) - 0.01);
  const mouth = { min: { x: tip.x - 0.005, z: tip.z - 0.005 },
    max: { x: tip.x + 0.005, z: tip.z + 0.005 } };
  expect(intersects(path, mouth)).toBe(true);
  const selected = await edge.page({ page, lod: 1, crop: mouth });
  expect(selected.issues).toEqual([]);
  const kept = selected.instances.find(i => i.id === path.id);
  expect(kept?.meshes[0]?.positions).toEqual(path.meshes[0]?.positions);
  expect(selected.instances.some(i => i.id === home)).toBe(false);
}, 25000);

/** The settlement supplier is shared by the near house, native Far lease
 * and winter coat; none of those projections should reroll a different
 * colour family, move a door, or silently evict an address. */
async function masonryStock(seed: number, lod: Lod, snow = 0) {
  const map = district(seed);
  const town = openVectorGeneration({ ...map, context: { ...map.context, snow, winter: snow } });
  const records = [];
  const colours = [];
  for (const page of [{ x: 0, z: 0 }, { x: -1, z: 0 }]) {
    const result = await town.page({ page, lod });
    expect(result.issues).toEqual([]);
    for (const i of result.instances) {
      if (i.classId !== "house" || i.providerId !== "buildings.houses" || !i.params) continue;
      const { roof, cladding, width, depth, pitch, porch, floors, plinth, storeyHeight, roofColour } = i.params;
      expect(["hip", "gable"]).toContain(roof);
      expect(["brick", "plaster"]).toContain(cladding);
      expect(result.instances.some(p => p.id === i.id + ":gate-path")).toBe(true);
      // Exercise actual submitted vertices, rather than trusting a style
      // selector to imply there is anything above the wall plate.
      const eave = Number(plinth) + Number(floors) * Number(storeyHeight);
      let ridge = 0;
      for (const m of i.meshes) {
        for (let v = 1; v < m.positions.length; v += 3)
          ridge = Math.max(ridge, Number(m.positions[v]) - eave);
      }
      expect(ridge).toBeGreaterThan(0.8);
      records.push({ id: i.id, owner: page, at: i.at, yaw: i.yaw, width, depth,
        roof, pitch, cladding, porch, floors });
      colours.push(roofColour);
    }
  }
  return { records, colours };
}

it("uses varied local masonry roofs over unchanged private entrances, including winter", async () => {
  const mid = await masonryStock(138, 1);
  const other = await masonryStock(909, 1);
  const types = [...mid.records, ...other.records];
  expect(mid.records).toHaveLength(14);
  expect(other.records).toHaveLength(7);
  expect(new Set(types.map(i => i.roof))).toEqual(new Set(["hip", "gable"]));
  expect(new Set(types.map(i => i.cladding))).toEqual(new Set(["brick", "plaster"]));
  expect(new Set(types.map(i => i.porch)).size).toBeGreaterThan(2);
  expect(new Set(mid.colours).size).toBeGreaterThan(2);
  for (const lod of [0, 2] as const) expect(await masonryStock(138, lod)).toEqual(mid);
  const winter = await masonryStock(138, 2, 1);
  expect(winter.records).toEqual(mid.records);
  expect(winter.colours).not.toEqual(mid.colours);
}, 30000);

it("shares the door and ridge, not the relief cache entry, with the same manual rural cottage", async () => {
  const ask = createResolver();
  const cottage = {
    id: "test-range", seed: 14241, classId: "house", lod: 0 as const,
    context: { region: "russia" as const }, streetside: "rural" as const,
    params: { width: 10, depth: 11, floors: 2, cladding: "brick", roof: "gable", modern: 0.54 },
  };
  for (const first of [true, false]) {
    const item = { ...cottage, seed: first ? 14241 : 14242 };
    const manual = () => ask(item);
    const district = () => ask({ ...item, sheetCourses: true });
    const a = first ? await manual() : await district();
    const b = first ? await district() : await manual();
    const [original, projected] = first ? [a, b] : [b, a];
    if (!original?.asset || !projected?.asset) throw Error("Missing house");
    expect(projected.asset.params).toEqual(original.asset.params);
    const parts = (a: Instance["meshes"]) => a.flatMap(m => m.surfaces?.map(s => s.part) ?? []);
    const full = parts(original.asset.meshes), sheet = parts(projected.asset.meshes);
    expect(full.some(name => name.includes(".course"))).toBe(true);
    expect(sheet.some(name => name.includes(".course") || name.includes(".seam."))).toBe(false);
    expect(sheet).toContain("roof.ridge");
    expect(projected.asset.meshes.some(m => m.stock === "brick")).toBe(true);
    expect(projected.asset.meshes.some(m => m.stock === "panel")).toBe(true);
    expect(projected.asset.anchor).toEqual(original.asset.anchor);
  }
});

/** Read submitted roof-sheet vertices, not a class flag or a reconstructed
 * nominal roof. Compare their world-space positions across the two different
 * rotations: building-local Near/Far and page-local batched Horizon. */
function points(item: Instance, include: (part: string) => boolean) {
  const values = [];
  for (const mesh of item.meshes) {
    for (const range of mesh.surfaces ?? []) {
      if (!include(range.part)) continue;
      for (let j = range.firstIndex; j < range.firstIndex + range.indexCount; ++j) {
        const v = Number(mesh.indices[j]) * 3;
        const xz = stamp(item, Number(mesh.positions[v]), Number(mesh.positions[v + 2]));
        const i = Number(mesh.indices[j]) * 4;
        const rgb = mesh.colors?.subarray(i, i + 3);
        values.push({ ...xz, y: item.at.y + Number(mesh.positions[v + 1]), rgb });
      }
    }
  }
  return values;
}

it("varies only inferred private timber sections, never an authored roof or land-use veto", async () => {
  const ask = createResolver();
  const home = {
    classId: "house", providerId: "russia.izba", id: "stock-check", lod: 1 as const, seed: 1829,
    context: { region: "russia" as const }, maxWidth: 14, maxDepth: 18,
  };
  const inferred = { ...home, frontage: "private" as const };
  const variants = await Promise.all([
    ask(home), ask({ ...inferred, context: { region: "american" } }),
    ask({ ...inferred, context: { ...home.context, urbanDetail: 0 } }),
    ask({ ...inferred, context: { ...home.context, landUse: "industrial" } }),
    ask({ ...inferred, context: { ...home.context, landUse: "service" } }),
    ask({ ...inferred, frontage: "retail" }),
  ]);
  for (const reply of variants) {
    if (!reply.asset) throw Error("Lost the original timber supplier");
    expect(reply.asset.params).toEqual(variants[0]?.asset?.params);
    expect(reply.asset.params?.pitch).toBe(35);
  }
  const explicit = await ask({ ...inferred, params: { hip: 0, attic: 0, pitch: 42 } });
  expect(explicit.asset?.params).toEqual({ ...variants[0]?.asset?.params, hip: 0, attic: 0, pitch: 42 });
  const controlled = await ask({ ...inferred, params: { depth: 9.5, doorPosition: 0.5 } });
  expect(controlled.asset?.params?.depth).toBe(9.5);
  expect(controlled.asset?.params?.doorPosition).toBe(0.5);
  expect(controlled.asset?.params?.pitch).not.toBe(35);
});

/** Inspect native signed parts, not declarations alone. The real masonry
 * core, two roof hips and pair of stacks distinguish a two-storey house;
 * a converted loft has both the side cheek and the second gable light. */
function timberShape(home: Instance) {
  const p = home.params;
  if (!p) throw Error("Missing timber construction record");
  const has = (part: string) => points(home, key => key === part).length > 0;
  expect(has("front.f1.entrance.deck")).toBe(true);
  expect(has("roof.flue0")).toBe(true);
  expect(p.front).toBe(3);
  expect(Math.round(Number(p.doorPosition) * 2)).toBe(1);
  if (p.floors === 2) {
    expect(has("roof.front")).toBe(true);
    expect(has("roof.rear")).toBe(true);
    expect(has("roof.flue1")).toBe(true);
    expect(has("roof.dormer.cheek")).toBe(false);
    expect(home.meshes.some(m => m.stock === p.lower && m.surfaces?.some(s =>
      s.part === "front.f1.back"))).toBe(true);
    expect(home.meshes.some(m => m.stock === "timber" && m.surfaces?.some(s =>
      s.part === "front.f2.back"))).toBe(true);
    return "mixed";
  }
  expect(has("roof.front.window0.pane")).toBe(true);
  const loft = has("roof.dormer.cheek");
  expect(has("roof.front.window1.pane")).toBe(loft);
  expect(has("roof.dormer.pane")).toBe(loft);
  expect(Number(p.pitch)).toBeGreaterThanOrEqual(loft ? 39 : 27);
  expect(Number(p.pitch)).toBeLessThanOrEqual(loft ? 43 : 31);
  return loft ? "loft" : "low";
}

/** A dormer can split a native slope along its length. Only the four
 * outside deck corners and top ridge ends constrain its distant silhouette. */
async function compareRoof(seed: number, snow: number) {
  const map = district(seed);
  const run = openVectorGeneration({ ...map, context: { ...map.context, snow, winter: snow } });
  let houses = 0, peaks = 0, delta = 0, bytes = 0, tris = 0;
  let inns = 0, timber = 0, maxTimberGap = 0, timberTris = 0, redHome = 0;
  const roofShapes = new Set<string>();
  const timberTypes = [];
  for (const x of [0, -1]) {
    const page = { x, z: 0 };
    const source = await run.page({ page, lod: 2 });
    const distant = { x: 2 * x, z: 0 };
    const horizon = await run.page({ page: distant, lod: 2, horizon: true });
    expect(source.issues).toEqual([]);
    expect(horizon.issues).toEqual([]);
    const mark = { page: distant, lod: 2 as const, horizon: true as const, revision: 1, epoch: 1 };
    const size = packetBytes(readPacket({ result: horizon, stamp: mark, elapsedMs: 0 }, mark));
    expect(size).toBeLessThan(1.5 * 1024 * 1024);
    bytes += size;
    for (const home of source.instances) {
      if (home.classId === "tavern") {
        // Inns share the entrance tally, not the residential roof kit.
        // Still prove that each silhouette and its actual gate exist.
        expect(source.instances.some(i => i.id === home.id + ":gate-path")).toBe(true);
        expect(horizon.instances.some(i => points(i, k => k === home.id).length > 0)).toBe(true);
        inns++;
        continue;
      }
      if (home.classId !== "house") continue;
      if (home.providerId === "russia.izba") {
        const shot = timberRoof(home, horizon.instances);
        timberTypes.push({ id: home.id, type: timberShape(home), pitch: home.params?.pitch });
        timber++;
        maxTimberGap = Math.max(maxTimberGap, shot.delta);
        timberTris += shot.triangles;
        const gate = source.instances.find(row => row.id === home.id + ":gate-path");
        if (seed === 138 && gate && Math.hypot(gate.at.x - 35.4864, gate.at.z - 46.9686) < 0.01) {
          expect(Math.hypot(gate.at.x - home.at.x, gate.at.z - home.at.z)).toBeCloseTo(0.5, 5);
          redHome++;
          console.log("SignedRed", JSON.stringify({ id: home.id, provider: home.providerId,
            at: home.at, yaw: home.yaw, width: home.params?.width, depth: home.params?.depth,
            pitch: home.params?.pitch, verge: home.params?.verge, hip: home.params?.hip, ...shot }));
        }
        continue;
      }
      expect(home.providerId).toBe("buildings.houses");
      const local = points(home, key => key.startsWith("roof.") && key.endsWith(".deck"));
      const remote = horizon.instances.flatMap(b => points(b, key => key === home.id));
      if (!remote.length || !local.length) throw Error("Unmatched roof " + home.id);
      const eave = Math.min(...local.map(v => v.y)), top = Math.max(...local.map(v => v.y));
      expect(top - eave).toBeGreaterThan(0.8);
      const projected = Math.max(...remote.map(v => v.y));
      const tint = Number(home.params?.roofColour);
      const roofMatches = remote.some(p => p.y === projected && p.rgb &&
        [16, 8, 0].every((shift, channel) =>
          Math.abs((((tint >>> shift) & 255) / 255) ** 2.2 - Number(p.rgb?.[channel])) < 1e-6));
      expect(roofMatches).toBe(true);
      const ends = local.filter(p => p.y === top || p.y === eave);
      roofShapes.add(String(home.params?.roof));
      for (const v of ends) {
        delta = Math.max(delta, Math.min(...remote.map(t => Math.hypot(t.x-v.x, t.z-v.z, t.y-v.y))));
        peaks++;
      }
      delta = Math.max(delta, Math.abs(top - projected));
      houses++;
      tris += remote.length / 3;
    }
  }
  console.log("RidgeProof", JSON.stringify({ seed, snow, houses, peaks, delta, bytes, tris, inns, timber, maxTimberGap, timberTris }));
  expect(houses + timber + inns).toBe(seed === 138 ? 39 : 20);
  if (seed === 138) {
    expect(timber).toBe(17);
    expect(redHome).toBe(1);
  }
  expect(maxTimberGap).toBeLessThan(0.001);
  expect(roofShapes).toEqual(new Set(["hip", "gable"]));
  expect(houses).toBe(seed === 138 ? 14 : 7);
  expect(delta).toBeLessThan(0.001);
  return timberTypes;
}

it("keeps the eaves and the direction of real compact roof ridges in the skyline", async () => {
  const clear = await compareRoof(138, 0);
  expect(await compareRoof(138, 1)).toEqual(clear);
  const other = await compareRoof(909, 1);
  const shapes = [...clear, ...other].map(t => t.type);
  console.log("TimberSections", JSON.stringify(shapes));
  expect(new Set(shapes)).toEqual(new Set(["low", "loft", "mixed"]));
}, 30000);
/** Izbas are not in buildings.houses. Read the native east/west finish
 * planes at their signed peak ends and four outer eave corners, not the
 * (intentionally lower) curved midspan or little ridge-cover steel.
 * All owners are tested, including those off the matched camera. */
function timberRoof(home: Instance, horizon: readonly Instance[]) {
  const local = points(home, k => k === "roof.east" || k === "roof.west");
  const remote = horizon.flatMap(b => points(b, key => key === home.id));
  if (!remote.length || !local.length) throw Error("Unmatched timber roof " + home.id);
  const base = Math.min(...local.map(v => v.y)), peak = Math.max(...local.map(v => v.y));
  const outer = local.filter(p => p.y === peak || p.y === base);
  const ends = new Map<number, (typeof outer)[number]>();
  for (const v of outer) {
    // Select extreme local Z independently in each half of each eave.
    const x = v.x - home.at.x, z = v.z - home.at.z;
    const c = Math.cos(home.yaw), s = Math.sin(home.yaw);
    const across = x * c - z * s, run = x * s + z * c;
    const key = (v.y === peak ? 4 : across < 0 ? 0 : 2) + Number(run > 0);
    const old = ends.get(key);
    if (!old || Math.abs(run) > Math.abs((old.x-home.at.x)*s + (old.z-home.at.z)*c))
      ends.set(key, v);
  }
  expect(ends.size).toBe(6);
  const projected = Math.max(...remote.map(v => v.y));
  const tint = Number(home.params?.roofColour);
  expect(remote.some(p => p.y === projected && p.rgb && [16,8,0].every((shift, i) =>
    Math.abs((((tint >>> shift) & 255) / 255) ** 2.2 - Number(p.rgb?.[i])) < 1e-6))).toBe(true);
  const delta = Math.max(Math.abs(peak - projected), ...Array.from(ends.values(), v =>
    Math.min(...remote.map(t => Math.hypot(t.x - v.x, t.z - v.z, t.y - v.y)))));
  return { delta, triangles: remote.length / 3 };
}
