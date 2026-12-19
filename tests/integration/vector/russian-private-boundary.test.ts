import {
  LIMITS, createResolver, openVectorGeneration, owner, type Instance, type Lod, type Page, type VectorMap, type XZ,
  type ProjectedMesh,
} from "@scenurgy/generation-pack";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { offset, relative } from "../../../asset-packs/generation/urban/metric";
import { expect, it } from "vitest";

const mark = ":private-boundary:";
const compact: VectorMap = {
  version: 1, mode: "exterior", seed: 909,
  context: { region: "russia", era: "modern", density: 0.47, urbanDetail: 0.91, cost: 0.36 },
  features: [{ id: "Ural", kind: "area", role: "settlement", points: [
    { x: -174, z: -166 }, { x: 310, z: -166 }, { x: 310, z: 306 }, { x: -174, z: 306 },
  ] }],
};
const pages: readonly Page[] = [{ x: 0, z: 0 }, { x: -1, z: 0 }];
type Foot = readonly [number, number, number];
const feet = (i: Instance): readonly Foot[] => JSON.parse(String(i.params?.survey)) as Foot[];
const pt = (i: Instance, p: Foot) => offset(i.at, i.yaw, p[0], p[2]);
const dist = (a: XZ, b: XZ) => Math.hypot(a.x - b.x, a.z - b.z);

/** @param i - Native fence draw owner. @param part - Signed construction
 * ID. @returns Only actually referenced mesh positions for that member. */
function points(i: Instance, part: string) {
  return i.meshes.flatMap(m => (m.surfaces ?? []).filter(s => s.part.startsWith(part)).flatMap(s =>
    Array.from(m.indices.subarray(s.firstIndex, s.firstIndex + s.indexCount), k => {
      const p = offset(i.at, i.yaw, Number(m.positions[k * 3]), Number(m.positions[k * 3 + 2]));
      return { ...p, y: i.at.y + Number(m.positions[k * 3 + 1]) };
    })));
}

/** @param meshes - Captured native or projected material batches.
 * @param borrowed - Post IDs owned by the previous piece/front. @returns
 * A part-by-part list of actual indexed extents and triangle costs. */
function signedMembers(meshes: readonly ProjectedMesh[], borrowed: readonly number[] = []) {
  const parts = new Map<string, { extent: number[]; triangles: number }>();
  for (const m of meshes) for (const range of m.surfaces ?? []) {
    if (borrowed.some(k => range.part.startsWith("pier." + k + "."))) continue;
    const extent = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let j = range.firstIndex; j < range.firstIndex + range.indexCount; j++) {
      const from = 3 * Number(m.indices[j]);
      for (const a of [0, 1, 2] as const) {
        const v = Number(m.positions[from + a]);
        extent[a] = Math.min(extent[a] ?? Infinity, v);
        extent[a + 3] = Math.max(extent[a + 3] ?? -Infinity, v);
      }
    }
    expect(parts.has(range.part)).toBe(false);
    parts.set(range.part, { extent, triangles: range.indexCount / 3 });
  }
  return parts;
}

/** @param lod - Real native tier. @returns Every unchanged route/corner
 * certificate in the two stock owners, independent of render geometry. */
async function verify(lod: Lod) {
  const generator = openVectorGeneration(compact), native = new Map<string, Instance>();
  const exactSupplier = lod < 2 ? createResolver() : undefined;
  const loaded = new Set<string>();
  const roads = new SurfaceGrid({ min: { x: -256, z: -128 }, max: { x: 256, z: 384 } });
  let bytes = 0;
  async function read(page: Page, onlyRoad: boolean) {
    const id = JSON.stringify(page);
    if (loaded.has(id)) return;
    loaded.add(id);
    const result = await generator.page({ page, lod });
    expect(result.issues).toEqual([]);
    if (!onlyRoad) {
      const stamp = { page, lod, epoch: 1, revision: 1 };
      const cost = packetBytes(readPacket({ result, stamp, elapsedMs: 0 }, stamp));
      expect(cost).toBeLessThanOrEqual(LIMITS.pageBytes);
      bytes += cost;
    }
    for (const i of result.instances) {
      if (!onlyRoad) { expect(native.has(i.id)).toBe(false); native.set(i.id, i); }
      if (i.classId === "road" || i.classId === "junction" || (!onlyRoad && i.params?.layout === "gate-path"))
        for (const m of i.meshes) Array.from(roads.add(i, m));
    }
  }
  for (const page of pages) await read(page, false);
  const groups = new Map<string, Instance[]>();
  for (const i of native.values()) if (i.id.includes(mark)) {
    const key = i.id.split(mark)[0] ?? "";
    const group = groups.get(key) ?? [];
    group.push(i); groups.set(key, group);
  }
  expect([...native.values()].filter(i => i.params?.layout === "gate-path")).toHaveLength(20);
  expect(groups.size).toBe(5);
  expect(groups.size).toBeLessThan(20);
  const proofs = [];
  const finish = new Set<string>();
  let newTriangles = 0, previousTriangles = 0, minOpening = Infinity, maxSeam = 0, posts = 0;
  let exactTopRails = 0, exactFoundations = 0, squareLowerRails = 0, squarePickets = 0;
  const costs = [];
  for (const [key, runs] of groups) {
    const path = native.get(key + ":gate-path"), home = native.get(key);
    const west = native.get(key + ":gate-west"), east = native.get(key + ":gate-east");
    if (!path || !home || !west || !east) throw Error("A private enclosure cannot substitute its own access");
    const start = Number(path.params?.start), end = Number(path.params?.end),
      width = Number(path.params?.width), rise = Number(path.params?.rise);
    expect(dist(offset(home.at, home.yaw, 0, Number(home.params?.depth) / 2), offset(path.at, path.yaw, 0, start))).toBeLessThan(1e-5);
    for (const x of [-35, 0, 35]) await read(owner(offset(path.at, path.yaw, x, end + 0.18)), true);
    const pad = width / 2 - 0.064;
    for (const x of [-pad, 0, pad]) {
      for (let k = 0; k < 45; k++) {
        const u = (k + 0.5) / 45;
        const p = offset(path.at, path.yaw, x, start + u * (end - start));
        const road = roads.sample(p.x, p.z);
        expect(road?.kind).toBe("walk");
        expect(road?.y).toBeCloseTo(5.03 + u * (rise - 0.03), 3);
      }
      const p = offset(path.at, path.yaw, x, end + 0.018);
      const near = offset(path.at, path.yaw, x, end - 0.018);
      const [before, road] = [roads.sample(near.x, near.z), roads.sample(p.x, p.z)];
      expect(road?.kind).toBe(rise === 0.08 ? "road" : "walk");
      const step = Math.abs(Number(road?.y) - Number(before?.y));
      expect(step).toBeLessThan(0.001);
      maxSeam = Math.max(maxSeam, step);
    }
    runs.sort((a, b) => a.id.localeCompare(b.id));
    let terminal: XZ | undefined;
    const chain: XZ[] = [];
    const first = (r: Instance, k: number) => pt(r, [Number(r.params?.bays) * Number(r.params?.pitch) / 2 * k, 0, 0]);
    for (const [r, run] of runs.entries()) {
      expect(run.providerId).toBe("streetscape.fence");
      expect(owner(run.at)).toEqual(owner(home.at));
      const pts = feet(run);
      const left = pts[0], right = pts.at(-1);
      if (!left || !right) throw Error("Missing physical native return");
      expect(dist(pt(run, left), terminal ?? first(west, -1))).toBeLessThan(1e-5);
      terminal = pt(run, right);
      const postWidth = Number(run.params?.post);
      const h = Number(run.params?.height);
      for (const [k, p] of pts.entries()) {
        const visible = points(run, "pier." + k + ".post.shaft");
        const borrowed = k === 0 || (r === runs.length - 1 && k === pts.length - 1);
        expect(Boolean(visible.length)).toBe(!borrowed);
        if (!borrowed) {
          posts++;
          const feet = visible.filter(v => v.y < 5.002);
          expect(feet.length).toBeGreaterThan(2);
          expect(feet.every(v => Math.abs(v.y - 5) < 1e-5 && dist(v, pt(run, p)) < postWidth)).toBe(true);
        }
        if (k < pts.length - 1) {
          const next = pts[k + 1];
          if (!next) throw Error("Invalid end index");
          const a = pt(run, p), b = pt(run, next);
          const rail = points(run, "panel." + k + ".rail.");
          expect(rail.length).toBeGreaterThan(4);
          for (const joint of [a, b]) expect(rail.some(v => dist(v, joint) < postWidth * 0.7 &&
            v.y > 5 + h * 0.12 && v.y < 5 + h * 0.9)).toBe(true);
        }
        const pl = relative(path.at, path.yaw, pt(run, p));
        if (pl.z > start - 0.1) minOpening = Math.min(minOpening, Math.abs(pl.x) - postWidth);
        if (r === 0 || k > 0) chain.push(pl);
      }
      const after = run.meshes.reduce((n, m) => n + m.indices.length / 3, 0);
      newTriangles += after;
      if (exactSupplier) {
        const pins = { ...run.params }; delete pins.lod;
        const original = await exactSupplier({ id: run.id, classId: "fence", providerId: run.providerId, lod,
          params: pins, seed: compact.seed, ...(run.context && { context: run.context }) });
        if (!original.asset) throw Error("Missing unoptimised native fence witness " + original.issue.message);
        const old = signedMembers(original.asset.meshes, r === runs.length - 1 ? [0, pts.length - 1] : [0]);
        const now = signedMembers(run.meshes);
        expect([...now.keys()]).toEqual([...old.keys()]);
        let before = 0, boxed = 0;
        for (const [part, then] of old) {
          const seen = now.get(part);
          expect(seen?.extent).toEqual(then.extent);
          if (seen?.triangles !== then.triangles) {
            expect(part).toMatch(/^panel\.\d+\.(rail|picket)\.\d+$/);
            expect(seen?.triangles).toBe(12);
            if (part.includes(".rail.")) {
              if (lod === 0) expect(part.endsWith(".rail.0")).toBe(true);
              squareLowerRails++;
            } else squarePickets++;
            boxed++;
          } else {
            if (part.endsWith(".rail.1")) exactTopRails++;
            if (part.startsWith("pier.")) exactFoundations++;
          }
          before += then.triangles;
        }
        expect(boxed).toBeGreaterThan(0);
        previousTriangles += before;
        costs.push([run.id, before, after, boxed]);
      }
    }
    if (!terminal) throw Error("No sealed rear boundary");
    expect(dist(terminal, first(east, 1))).toBeLessThan(1e-5);
    expect(chain.some(p => p.z < -6 && p.x < -3)).toBe(true);
    expect(chain.some(p => p.z < -6 && p.x > 3)).toBe(true);
    expect(chain.every((p, k) => k === 0 || dist(p, chain[k - 1] ?? p) <= 3.12 + 1e-5)).toBe(true);
    finish.add(String(west.params?.picketStock));
    proofs.push([key, chain]);
  }
  expect(minOpening).toBeGreaterThan(2.2);
  if (lod === 1) expect(previousTriangles).toBe(33024);
  if (lod === 0) {
    expect(previousTriangles).toBe(49536);
    expect(exactTopRails).toBeGreaterThan(85);
    expect(exactFoundations).toBe(184);
    expect(squarePickets).toBeGreaterThan(650);
  }
  console.log("PrivateYards", JSON.stringify({ lod, plots: groups.size, finish: [...finish].sort(),
    bytes, newTriangles, previousTriangles, exactTopRails, exactFoundations, squareLowerRails, squarePickets, costs, posts, minOpening, maxSeam, cases: [...groups.keys()] }));
  if (lod === 1) {
    // Demand only a rear bay on the unaltered owner, not the whole full-page
    // lease. The source's front and its public apron are out of that crop.
    const course = [...groups.values()][0]?.[1];
    if (!course) throw Error("Missing independent rear crop");
    const [a, b] = feet(course);
    if (!a || !b) throw Error("Missing rear crop bay endpoints");
    const u = pt(course, a), v = pt(course, b);
    const target = { x: (u.x + v.x) / 2, z: (u.z + v.z) / 2 };
    const crop = { min: { x: target.x - 0.012, z: target.z - 0.012 },
      max: { x: target.x + 0.012, z: target.z + 0.012 } };
    const clipped = await generator.page({ page: owner(course.at), lod, crop });
    expect(clipped.issues).toEqual([]);
    const kept = clipped.instances.find(i => i.id === course.id);
    expect(kept?.params).toEqual(course.params);
    expect(kept?.meshes.map(m => Array.from(m.indices))).toEqual(course.meshes.map(m => Array.from(m.indices)));
    expect(kept?.meshes.map(m => Array.from(m.positions))).toEqual(course.meshes.map(m => Array.from(m.positions)));
    const key = course.id.split(mark)[0];
    expect(clipped.instances.some(i => i.id === key + ":gate-path")).toBe(false);
  }
  return { proofs, newTriangles, cap: groups.size * 4800 };
}

it("closes real compact private plots, one upright per join and existing approach intact at all LODs", async () => {
  const mid = await verify(1), far = await verify(2), near = await verify(0);
  expect(near.proofs).toEqual(mid.proofs);
  expect(far.proofs).toEqual(mid.proofs);
  expect(mid.newTriangles).toBeLessThan(mid.cap);
  expect(far.newTriangles).toBeLessThan(far.cap);
  expect(near.newTriangles).toBeLessThan(near.cap);
}, 31_500);

it("does not clone public stock, a non-Russian region or a modern author detail veto", async () => {
  for (const context of [{ urbanDetail: 0 }, { region: "american" as const }, { urbanRelief: 0.67 }]) {
    const changed = openVectorGeneration({ ...compact, context: { ...compact.context, ...context } });
    const result = await changed.page({ page: { x: 0, z: 0 }, lod: 1 });
    expect(result.issues).toEqual([]);
    expect(result.instances.some(i => i.id.includes(mark))).toBe(false);
  }
}, 11_000);
