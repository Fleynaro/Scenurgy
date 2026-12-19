import { describe, expect, it } from "vitest";
import { LIMITS, openVectorGeneration, owner, pageBounds, type Instance, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
/* eslint-disable no-restricted-imports -- Verify ordinary terrain contact and effective authored work use. */
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { serviceFringe } from "../../../asset-packs/generation/terrain/service-fringe";
import { surfaceFor } from "../../../asset-packs/generation/terrain";
import { distance } from "../../../asset-packs/generation/terrain/fields";
/* eslint-enable no-restricted-imports */

const drawing = russiaWorldExamples.find(({ map }) => map.seed === 1467)?.map;
if (!drawing) throw Error("Missing service-yard example");
const service = drawing.features.find(f => f.id === "East-service-yard");
if (service?.kind !== "area") throw Error("Missing original authored contour");
const sides = [{ x: 6, z: -1 }, { x: 7, z: -1 }];
const work = ["industrial", "service"] as const;
const dry = (i: Instance) => i.providerId === "generation:edge-flora" && i.params?.dryVerge !== undefined;

/** Measure the actual rooted stock, including all slanted stems. */
function span(item: Instance) {
  const c = Math.cos(item.yaw), s = Math.sin(item.yaw);
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, reach = 0, triangles = 0;
  for (const mesh of item.meshes) {
    triangles += mesh.indices.length / 3;
    for (let j = 0; j < mesh.positions.length; j += 3) {
      const u = Number(mesh.positions[j]), v = Number(mesh.positions[j + 2]);
      const x = item.at.x + c * u + s * v, z = item.at.z - s * u + c * v;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x);
      z0 = Math.min(z0, z); z1 = Math.max(z1, z);
      reach = Math.max(reach, Math.hypot(u, v));
    }
  }
  const footprint: XZ[] = [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }];
  return { footprint, reach, triangles };
}

/** @param map - The complete editable example. @param id - Unique new author source.
 * @param points - Authored polygon in signed world metres.
 * @returns The same drawing with one historical era override, not a new settlement. */
function withHistory(map: VectorMap, id: string, points: readonly XZ[]): VectorMap {
  return { ...map, features: [...map.features, { id, kind: "area", role: "context", points, context: { era: "medieval" } }] };
}

/** @param root - Root from the ordinary native verge.
 * @returns The already-admitted 2.04 m stock envelope, not just its blade hull. */
function vergeEnvelope(root: XZ) {
  const min = { x: root.x - 2.04, z: root.z - 2.04 };
  const max = { x: root.x + 2.04, z: root.z + 2.04 };
  return { min, max, loop: [min, { x: max.x, z: min.z }, max, { x: min.x, z: max.z }] };
}

/** @param compiled - The real canonical survey. @param p - A native admitted root.
 * @returns The production shape selector's answer on its own signed Mid owner. */
function probeVerge(compiled: NonNullable<ReturnType<typeof prepareMap>["prepared"]>, p: XZ) {
  const page = owner(p);
  const choose = serviceFringe({
    lod: 1, bounds: pageBounds(page), map: compiled.forPage(page), contextAt: compiled.contextAt,
    ...(compiled.protectedLand && { protectedLand: compiled.protectedLand }),
    ...(compiled.landUseOverlap && { landUseOverlap: compiled.landUseOverlap }),
  });
  return choose?.(p, compiled.contextAt(p), vergeEnvelope(p));
}

describe("Rooted Russian work-verge transitions", () => {
  it("keeps two shapes on a genuinely dry signed service edge across both native owners", async () => {
    const prepared = prepareMap(drawing).prepared;
    if (!prepared?.landUseOverlap) throw Error("Missing authoritative zoning");
    const world = openVectorGeneration(drawing);
    const roots: string[][] = [];
    for (const lod of [1, 0] as const) {
      const ids: string[] = [], shapes = new Set<string>();
      for (const page of sides) {
        const generated = await world.page({ page, lod });
        expect(generated.issues).toEqual([]);
        const stamp = { page, lod, epoch: 1, revision: 1 };
        expect(packetBytes(readPacket({ result: generated, stamp, elapsedMs: 0 }, stamp))).toBeLessThan(LIMITS.pageBytes);
        const land = surfaceFor(prepared.forPage(page));
        const ground = new SurfaceGrid(pageBounds(page));
        for (const i of generated.instances) {
          if (i.classId === "terrain" || i.classId === "water" || i.classId === "road" || i.classId === "junction") {
            for (const mesh of i.meshes) for (const _ of ground.add(i, mesh)) { /* register finished contacts */ }
          }
        }
        const forms = generated.instances.filter(dry);
        expect(forms.length).toBeGreaterThanOrEqual(2);
        for (const i of forms) {
          ids.push(i.id); shapes.add(String(i.params?.dryVerge));
          expect(owner(i.at)).toEqual(page);
          expect(distance(i.at, service)).toBeGreaterThanOrEqual(10);
          expect(distance(i.at, service)).toBeLessThan(46);
          const sphere = span(i);
          expect(sphere.reach).toBeLessThanOrEqual(2.04);
          expect(sphere.triangles).toBeLessThanOrEqual(lod === 0 ? 108 : 36);
          expect(prepared.landUseOverlap(sphere.footprint, work)).toBe(false);
          expect(land.wetDistance(i.at)).toBeGreaterThan(10);
          expect(land.waterAt(i.at)).toBeUndefined();
          const seat = ground.sample(i.at.x, i.at.z, i.at.y + .4);
          expect(seat?.kind).toBe("terrain");
          expect(Math.abs((seat?.y ?? Infinity) - i.at.y)).toBeLessThanOrEqual(.13);
        }
      }
      expect(ids.length).toBeGreaterThanOrEqual(10);
      expect(shapes).toEqual(new Set(["stubble", "tussocks"]));
      roots.push(ids.sort());
    }
    expect(roots[0]).toEqual(roots[1]);
  }, 25000);

  it("keeps a distant historic area independent but protects a locally overlapped planting envelope", async () => {
    const distant = withHistory(drawing, "Far-heritage", [
      { x: 1720, z: 340 }, { x: 1770, z: 340 }, { x: 1770, z: 396 }, { x: 1720, z: 396 },
    ]);
    const active = prepareMap(distant).prepared;
    if (!active?.protectedLand) throw Error("Distant authored medieval area did not install the world-era survey");
    expect(active.protectedLand([{ x: 1744, z: 365 }])).toBe("Far-heritage");

    const world = openVectorGeneration(distant);
    const east = sides[1]!;
    const witness = '["margin",203,-4]';
    const sibling = '["margin",207,-5]';
    const observed = new Map<number, { root: Instance; away: Instance }>();
    for (const lod of [1, 0] as const) {
      for (const page of sides) {
        const part = await world.page({ page, lod });
        expect(part.issues).toEqual([]);
        const plants = part.instances.filter(dry);
        // Both genuinely signed owners must still receive their dry edge;
        // map-wide callback presence used to empty every one of these sets.
        expect(plants.length).toBeGreaterThanOrEqual(2);
        for (const i of plants) expect(active.protectedLand(vergeEnvelope(i.at).loop)).toBeUndefined();
        if (page === east) {
          const root = plants.find(i => i.id === witness);
          const away = plants.find(i => i.id === sibling);
          if (!root || !away) throw Error("Missing established dry-verge witness root or adjacent control");
          observed.set(lod, { root, away });
        }
      }
    }
    const native = observed.get(1);
    if (!native) throw Error("Missing signed Mid proof");
    const p = native.root.at;
    expect(probeVerge(active, p)).toBe(native.root.params?.dryVerge);
    // A real positive-area historic strip wholly inside the footprint, away
    // from its root and all corners. The depot and its tracks are >70 m away.
    const adjoining = withHistory(distant, "Narrow-heritage", [
      { x: p.x + 1.10, z: p.z - .52 }, { x: p.x + 1.53, z: p.z - .52 },
      { x: p.x + 1.53, z: p.z + .52 }, { x: p.x + 1.10, z: p.z + .52 },
    ]);
    const blocked = prepareMap(adjoining).prepared;
    if (!blocked?.protectedLand) throw Error("Missing overlapping historical survey");
    const footprint = vergeEnvelope(p).loop;
    expect(blocked.contextAt(p).era).not.toBe("medieval");
    for (const corner of footprint) expect(blocked.protectedLand([corner])).toBeUndefined();
    expect(blocked.protectedLand(footprint)).toBe("Narrow-heritage");
    expect(probeVerge(blocked, p)).toBeUndefined();
    expect(probeVerge(blocked, native.away.at)).toBe(native.away.params?.dryVerge);

    const crossed = openVectorGeneration(adjoining);
    for (const lod of [1, 0] as const) {
      const held = observed.get(lod);
      if (!held) throw Error("Missing ordinary reference tier");
      const part = await crossed.page({ page: east, lod });
      expect(part.issues).toEqual([]);
      const old = part.instances.find(i => i.id === witness);
      if (!old) throw Error("Local era protection must not delete the already-admitted plant");
      expect(old.providerId).toBe(held.root.providerId);
      expect(old.at).toEqual(held.root.at);
      expect(old.yaw).toBe(held.root.yaw);
      expect(old.params?.dryVerge).toBeUndefined();
      // The old root still uses its ordinary stock, not either lighter dry
      // shape. The neighboring plant's published direct mesh is unchanged.
      expect(old.meshes.map(m => m.indices.length)).not.toEqual(held.root.meshes.map(m => m.indices.length));
      expect(part.instances.find(i => i.id === sibling)).toEqual(held.away);
    }
  }, 25000);

  it("does not add a profile at Far or in explicit no-cover, winter or mixed-use controls", async () => {
    const page = sides[1]!;
    const trials = [
      [drawing, 2],
      [{ ...drawing, context: { ...drawing.context, plantCover: 0 } }, 1],
      [{ ...drawing, context: { ...drawing.context, winter: 1, snow: .75 } }, 1],
      [{ ...drawing, features: drawing.features.map(f => f.id === service.id
        ? { ...f, context: { ...f.context, landUse: "mixed" as const } } : f) }, 1],
    ] as const;
    for (const [map, lod] of trials) {
      const result = await openVectorGeneration(map).page({ page, lod });
      expect(result.issues).toEqual([]);
      expect(result.instances.some(dry)).toBe(false);
    }
  }, 20000);
});