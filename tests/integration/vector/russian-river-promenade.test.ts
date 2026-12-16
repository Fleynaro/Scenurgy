import {
  createResolver, LIMITS, openVectorGeneration, owner, pageBounds,
  type Bounds, type Page, type VectorMap, type XZ,
} from "@scenurgy/generation-pack";
import { caveReservations, prepareExcavations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { frontages, publicWay, relative, streets } from "@scenurgy/generation-pack/urban";
import { expect, it } from "vitest";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
/* eslint-disable no-restricted-imports -- Inspect a signed bank and native plot ownership without a new public API. */
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import type { PageInput } from "../../../asset-packs/generation/contracts";
import { corners, occupies, offset } from "../../../asset-packs/generation/urban/metric";
import { expand, touches } from "../../../asset-packs/generation/core/spatial";
import { accessCourses, type AccessCurve } from "../../../asset-packs/generation/urban/quay-access-paving";
import { quayAccess } from "../../../asset-packs/generation/urban/quay-access";
import { allocate } from "../../../asset-packs/generation/urban/projection";
import { riverPromenades } from "../../../asset-packs/generation/urban/river-promenade";
import { conflict } from "../../../asset-packs/generation/urban/wayside";
/* eslint-enable no-restricted-imports */

const resolve = createResolver([], { domain: "exterior" });
const example = russiaWorldExamples.find(e => e.map.seed === 23041);
if (!example) throw Error("Missing signed river-town example");
const map = example.map;

function survey(drawing: VectorMap, page: Page) {
  const { prepared, issues } = prepareMap(drawing);
  expect(issues).toEqual([]);
  if (!prepared) throw Error("Missing prepared signed map");
  expect(prepared.obligations).toHaveLength(0);
  const excavations = prepareExcavations(prepared.map, prepared.featuresFor);
  const at = (bounds: Bounds, candidate = prepared.featuresFor(bounds)) => {
    const surface = surfaceFor(candidate, excavations);
    return { bounds, map: candidate, surface, reservations: caveReservations(candidate, surface),
      ...(prepared.protectedLand && { protectedLand: prepared.protectedLand }) };
  };
  const surveyAt = (p: XZ) => { const q = owner(p); return at(pageBounds(q), prepared.forPage(q)); };
  const box = at(pageBounds(page), prepared.forPage(page));
  const input: PageInput = { ...box, lod: 1, page, resolve, contextAt: prepared.contextAt };
  const plan = streets({ ...input, surveyAt, transitAt: at }, box.surface);
  const { layout } = publicWay(plan, input, box.surface);
  return { plan, layout, surface: box.surface, lots: frontages(plan, layout, box.surface) };
}

it("continues an authored lower river terrace in fit, unoccupied upper reaches only", () => {
  const seen = new Set<string>();
  let joints = 0;
  for (const z of [-2, -1, 0, 1]) {
    const page = { x: 2, z };
    const { plan, layout, surface, lots } = survey(map, page);
    const bank = lots.filter(p => p.promenade && p.roadWidth === 0);
    for (const lot of bank) {
      const here = owner(lot.at);
      if (here.x !== page.x || here.z !== page.z) continue;
      expect(seen.has(lot.id)).toBe(false);
      seen.add(lot.id);
      const loop = corners(lot.at, lot.yaw, lot.width, lot.depth);
      expect(plan.paved.some(({ run }) => occupies(loop, run))).toBe(false);
      const toe = offset(lot.at, lot.yaw, 0, lot.depth / 2);
      expect(surface.riverfrontAt(toe)).toBeGreaterThanOrEqual(0.35);
      expect(surface.riverfrontAt(offset(toe, lot.yaw, 0, 13))).toBeGreaterThanOrEqual(0.35);
      expect(surface.wetDistance(toe)).toBeGreaterThanOrEqual(23.74);
      expect(lot.promenade?.start && lot.promenade.end).toBe(false);
      for (const other of lots)
        // Connector AABBs are not the curved physical pavement. Prove their
        // real shape and exact permitted join independently below.
        if (!other.quayAccess && other.corridor !== lot.corridor &&
            touches(expand(lot.bounds, 0.2), other.bounds))
          expect(conflict(lot, other)).toBe(false);
      if (lot.promenade?.end) continue;
      const next = bank.find(q => q.block === lot.block && q.corridor === lot.corridor && q.station === lot.station + 1);
      if (!next) throw Error("Missing following river station");
      expect(next.promenade?.start).toBe(false);
      expect(relative(lot.at, lot.yaw, next.at).x).toBeCloseTo(lot.width, 6);
      expect(relative(lot.at, lot.yaw, next.at).z).toBeCloseTo(0, 6);
      joints++;
    }
    if (!bank.length) continue;
    const prior = lots.filter(p => !bank.includes(p));
    for (const reset of [{ region: "american" }, { density: 0 }, { riverfront: 0 }] as const) {
      const changed = { ...layout, contextAt: (p: XZ) => ({ ...layout.contextAt(p), ...reset }) };
      expect(riverPromenades(prior, plan, changed, surface, expand(layout.bounds, 32))).toHaveLength(0);
    }
    const unmarked = { ...layout, map: { ...layout.map, context: { ...layout.map.context, riverfront: 1 },
      features: layout.map.features.filter(f => !f.context?.riverfront) } };
    expect(riverPromenades(prior, plan, unmarked, surface, expand(layout.bounds, 32))).toHaveLength(0);
  }
  expect(joints).toBeGreaterThanOrEqual(3);
}, 20_000);

it("keeps native planted river paving on the urban shoulder with a continuous return to grade", async () => {
  const session = openVectorGeneration(map);
  const page = { x: 2, z: 0 }, lod = 1;
  const result = await session.page({ page, lod });
  expect(result.issues).toEqual([]);
  const stamp = { page, lod, revision: 1, epoch: 1 } as const;
  expect(packetBytes(readPacket({ result, stamp, elapsedMs: 0 }, stamp))).toBeLessThanOrEqual(LIMITS.pageBytes);
  const bank = result.instances.filter(i => i.id.includes("upper-bank"));
  const walks = bank.filter(i => i.classId === "public-paving" && i.params?.layout === "promenade");
  const trees = bank.filter(i => i.classId === "tree");
  expect(walks.length).toBeGreaterThanOrEqual(2);
  expect(trees.length).toBeGreaterThanOrEqual(walks.length);
  for (const tree of trees) expect(tree.at.y).toBeCloseTo(5.04, 4);
  for (const walk of walks) {
    expect(walk.at.y).toBeCloseTo(5, 4);
    const strip = walk.meshes.find(m => m.part === "avenue-walk");
    if (!strip) throw Error("Missing walk surface");
    const p = strip.positions;
    expect(walk.params).toBeDefined();
    const { capStart, capEnd } = walk.params ?? {};
    for (let i = 0; i <= 8; i++) {
      expect(p[i * 9 + 1]).toBeCloseTo(0, 5);
      expect(p[i * 9 + 4]).toBeCloseTo(0.04, 5);
      const clear = Number(p[i * 9 + 5]) - Number(p[i * 9 + 8]);
      if ((capStart && i < 2) || (capEnd && i > 6)) expect(clear).toBeGreaterThan(0.35);
      else expect(clear).toBeGreaterThan(2.049);
    }
  }
}, 20_000);

/** Positive overlapping ground, not an AABB hit or a shared joint. */
function overlapArea(walk: readonly XZ[], property: readonly XZ[]) {
  let shape = [...walk];
  for (let j = 0; j < property.length; j++) {
    const a = property[j], b = property[(j + 1) % property.length];
    if (!a || !b || !shape.length) return 0;
    const side = (p: XZ) => (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x);
    const cut: XZ[] = [];
    for (let i = 0; i < shape.length; i++) {
      const p = shape[i], q = shape[(i + 1) % shape.length];
      if (!p || !q) continue;
      const x = side(p), y = side(q);
      if (x >= 0) cut.push(p);
      if ((x >= 0) !== (y >= 0)) {
        const f = x / (x - y);
        cut.push({ x: p.x + f * (q.x - p.x), z: p.z + f * (q.z - p.z) });
      }
    }
    shape = cut;
  }
  return Math.abs(shape.reduce((n, p, i) => {
    const q = shape[(i + 1) % shape.length] ?? p;
    return n + p.x * q.z - p.z * q.x;
  }, 0)) / 2;
}

// Preserve the former through-spur as an independently authored street.
// Do not make crossing rights depend on the new gallery preset ending at a T.
const withSpur: VectorMap = {
  ...map,
  features: map.features.map(f => f.kind === "line" && f.id === "Main-boulevard"
    ? { ...f, points: [...f.points, { x: 346, z: 51 }] } : f),
};

it.each([["explicit spur", withSpur], ["T junction", map]] as const)(
  "joins a signed high bank to an actual sidewalk: %s", async (_name, drawing) => {
  const page = { x: 2, z: 0 }, lod = 1;
  const { plan, layout, surface, lots } = survey(drawing, page);
  const links = lots.filter(l => l.quayAccess && owner(l.at).x === page.x && owner(l.at).z === page.z);
  const neighbours = [survey(drawing, { x: 2, z: -1 }), survey(drawing, { x: 2, z: 1 })];
  const allLots = [...new Map([...lots, ...neighbours.flatMap(n => n.lots)].map(p => [p.id, p])).values()];
  const jointOwner = neighbours.some(n => n.lots.some(p => links.some(l =>
    l.id === p.id && JSON.stringify(l.quayAccess) === JSON.stringify(p.quayAccess))));
  expect(jointOwner).toBe(true);
  const banks = lots.filter(l => l.roadWidth === 0 && l.promenade);
  expect(links.length).toBeGreaterThan(0);
  const closed = banks.filter(p => (p.promenade?.start && !p.promenade.gateStart) ||
    (p.promenade?.end && !p.promenade.gateEnd));
  expect(closed.length).toBeGreaterThan(0);
  const cleared = { ...layout, contextAt: (p: XZ) => ({ ...layout.contextAt(p), riverfront: 0 }) };
  expect(quayAccess([], banks, plan, cleared, surface).some(p => p.quayAccess)).toBe(false);
  const session = openVectorGeneration(drawing);
  const result = await session.page({ page, lod });
  expect(result.issues).toEqual([]);
  for (const link of links) {
    const instance = result.instances.find(i => i.id === link.id);
    const mesh = instance?.meshes.find(m => m.part === "quay-accessible-ramp");
    const args = link.quayAccess?.options[0]?.params;
    if (!instance || !mesh || !args) throw Error("Missing native approach paving");
    const curve: AccessCurve = [{ x: Number(args.ax), z: Number(args.az) },
      { x: Number(args.bx), z: Number(args.bz) }, { x: Number(args.cx), z: Number(args.cz) },
      { x: Number(args.dx), z: Number(args.dz) }];
    const sections = accessCourses(curve);
    expect(sections).toHaveLength(13);
    const road = plan.pieces.find(p => p.id === link.corridor);
    const span = road?.route.links[0];
    if (!road || !span) throw Error("Missing native receiving span");
    expect(Math.min(allocate(span).walkLeft ?? 0, allocate(span).walkRight ?? 0))
      .toBeGreaterThanOrEqual(1.05);
    const [first, last] = [sections[0], sections[12]];
    if (!first || !last) throw Error("Missing two open joints");
    const absolute = (p: XZ) => ({ x: p.x + link.at.x, z: p.z + link.at.z });
    for (const p of [last.left, last.right])
      expect(Math.abs(relative(road.at, road.yaw, absolute(p)).x)).toBeCloseTo(span.width / 2, 6);
    const from = absolute(first);
    const entrance = banks.find(b => {
      const p = relative(b.at, b.yaw, from);
      return Math.abs(p.z - 3.46) < 0.0001 &&
        ((Math.abs(p.x - b.width / 2) < 0.0001 && b.promenade?.gateEnd) ||
          (Math.abs(p.x + b.width / 2) < 0.0001 && b.promenade?.gateStart));
    });
    if (!entrance) throw Error("No measured promenade gate at the ramp start");
    const sense = Math.sign(relative(entrance.at, entrance.yaw, from).x);
    expect(instance.at.y).toBeCloseTo(5, 6);
    expect(mesh.positions[1]).toBeCloseTo(0.04, 6);
    expect(mesh.positions[12 * 18 + 1]).toBeCloseTo(0.23, 6);
    for (const [i, a] of sections.entries()) {
      const b = sections[i + 1];
      if (!b) continue;
      const quad = [a.left, a.right, b.right, b.left].map(absolute);
      for (const p of quad) {
        expect(surface.wetDistance(p)).toBeGreaterThanOrEqual(23.74);
        expect(sense * relative(entrance.at, entrance.yaw, p).x).toBeGreaterThan(entrance.width / 2 - 1e-7);
      }
      expect(plan.paved.some(p => p.id !== road.id && occupies(quad, p.run))).toBe(false);
      for (const other of allLots) {
        if (other.id === link.id || !touches(link.bounds, other.bounds)) continue;
        // An independently admitted second access cannot share this envelope.
        expect(other.quayAccess).toBeUndefined();
        const reach = other.verge + other.kerbReach;
        const land = corners(offset(other.at, other.yaw, 0, reach / 2), other.yaw,
          Math.max(other.width, other.pavingWidth), other.depth + reach);
        // Includes the intended bank parcel. Its zero-area common joint
        // is allowed, its walking or planted area may not be consumed.
        expect(overlapArea(quad, land)).toBeLessThan(1e-7);
      }
    }
  }
  const capped = result.instances.filter(i => i.params?.capEnd || i.params?.capStart);
  if (drawing === withSpur) {
    expect(capped.length).toBeGreaterThan(0);
    const road = new SurfaceGrid(result.bounds);
    for (const i of result.instances) if (i.classId === "road" || i.classId === "junction")
      for (const m of i.meshes) Array.from(road.add(i, m));
    expect(road.sample(339, 51)?.kind).toBe("road");
  } else expect(capped).toHaveLength(0);
  for (const cap of capped) {
    const mesh = cap.meshes.find(m => m.part === "avenue-walk");
    if (!mesh) throw Error("Missing terminating walk");
    if (cap.params?.capStart) expect(mesh.positions[2]).toBeCloseTo(4.18, 6);
    if (cap.params?.capEnd) expect(mesh.positions[8 * 9 + 2]).toBeCloseTo(4.18, 6);
  }
}, 20_000);

it("ends the gallery boulevard on the quay, not across the planted west-bank walk", async () => {
  const examples = russiaWorldExamples.filter(e => e.map.seed === 23041);
  expect(examples).toHaveLength(2);
  const page = { x: 2, z: 0 };
  for (const { map: town } of examples) {
    const session = openVectorGeneration(town);
    for (const lod of [0, 1, 2] as const) {
      const result = await session.page({ page, lod });
      expect(result.issues).toEqual([]);
      const stamp = { page, lod, revision: 1, epoch: 1 };
      const bytes = packetBytes(readPacket({ result, stamp, elapsedMs: 0 }, stamp));
      expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
      const road = new SurfaceGrid(result.bounds), walk = new SurfaceGrid(result.bounds);
      const ramps: { start: XZ; end: XZ; from: XZ; into: XZ }[] = [];
      const slope = new SurfaceGrid(result.bounds);
      const courses: number[] = [];
      for (const i of result.instances) {
        if (i.classId === "road" || i.classId === "junction") {
          for (const m of i.meshes) Array.from(road.add(i, m));
        }
        if (i.classId !== "public-paving") continue;
        if (i.params?.layout === "quay-access") {
          const apron = i.meshes.find(m => m.part === "quay-accessible-ramp");
          if (!apron) throw Error("Expected physical ramp on the built bank");
          Array.from(slope.add(i, apron));
          const p = apron.positions;
          const center = (j: number) => offset(i.at, i.yaw,
            (Number(p[j * 18]) + Number(p[j * 18 + 3])) / 2,
            (Number(p[j * 18 + 2]) + Number(p[j * 18 + 5])) / 2);
          ramps.push({ start: center(0), end: center(12), from: center(1), into: center(11) });
        }
        if (i.params?.layout !== "promenade" || !i.id.includes("upper-bank")) continue;
        courses.push(Math.round(i.at.z));
        for (const m of i.meshes) if (m.part === "avenue-walk") Array.from(walk.add(i, m));
      }
      console.log("WestBank", JSON.stringify({ lod, winter: town.context?.winter, bytes, courses, ramps }));
      // A T with a real drivable approach and both riverside exits.
      for (const [x, z] of [[301, 51], [324, 51], [323, 28], [323, 75]] as const)
        expect(road.sample(x, z)?.kind).toBe("road");
      expect(road.sample(339, 51)).toBeUndefined();
      // West bank of the 42 m Sikora segment (410,-53) -> (383,97).
      // Follow the actual path, not its green heel or the terrain beneath
      // it. Both shoulders and the central lane must clear the old spur.
      const bankSlope = 27 / 150;
      for (let z = 31; z <= 68; z += 0.25) for (const dx of [-0.68, 0, 0.68]) {
        const x = 410 - bankSlope * (z + 53) - 46.29 * Math.hypot(1, bankSlope) + dx;
        const surface = walk.sample(x, z);
        expect(surface?.kind, "quay continuity at " + z).toBe("walk");
        expect(surface?.y).toBeCloseTo(5.04, 4);
        expect(road.sample(x, z)).toBeUndefined();
      }
      // Probe each side of both physical joins; inspecting only the
      // signed footprint would miss a disconnected or hovering sleeve.
      expect(ramps).toHaveLength(2);
      for (const { start, end, from, into } of ramps) {
        for (const [row, edge, neighbor, y] of [[walk, start, from, 5.04], [road, end, into, 5.23]] as const) {
          const d = Math.hypot(edge.x - neighbor.x, edge.z - neighbor.z);
          const dx = 0.03 * (edge.x - neighbor.x) / d, dz = 0.03 * (edge.z - neighbor.z) / d;
          const outer = row.sample(edge.x + dx, edge.z + dz);
          const inner = slope.sample(edge.x - dx, edge.z - dz);
          expect(outer?.kind).toBe("walk");
          expect(outer?.y).toBeCloseTo(y, 4);
          expect(inner?.kind).toBe("walk");
          expect(Math.abs(Number(inner?.y) - y)).toBeLessThan(0.002);
        }
      }
    }
  }
}, 30000);
