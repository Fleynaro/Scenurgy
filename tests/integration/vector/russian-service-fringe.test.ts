import { describe, expect, it } from "vitest";
import { LIMITS, openVectorGeneration, owner, pageBounds, type Instance, type XZ } from "@scenurgy/generation-pack";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
/* eslint-disable no-restricted-imports -- Verify ordinary terrain contact and effective authored work use. */
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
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