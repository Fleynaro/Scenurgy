import { expect, it } from "vitest";
import {
  LIMITS,
  openVectorGeneration,
  owner,
  pageBounds,
  type Context,
  type Instance,
  type VectorMap,
} from "@scenurgy/generation-pack";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
/* eslint-disable no-restricted-imports -- Independent terrain/water survey for accepted native geometry. */
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { surfaceFor } from "../../../asset-packs/generation/terrain";
/* eslint-enable no-restricted-imports */

function town(seed: number, patch: Context): VectorMap {
  return {
    version: 1,
    mode: "exterior",
    seed,
    context: { region: "russia", era: "modern", density: 0.43, urbanDetail: 0.85, ...patch },
    features: [
      {
        id: "town",
        kind: "area",
        role: "city",
        points: [
          { x: -411, z: -165 },
          { x: -21, z: -164 },
          { x: 14, z: 218 },
          { x: -402, z: 212 },
        ],
      },
      {
        id: "road",
        kind: "line",
        role: "road",
        width: 11,
        points: [
          { x: -336, z: 25 },
          { x: 162, z: 53 },
        ],
      },
      {
        id: "stream",
        kind: "line",
        role: "river",
        width: 13,
        points: [
          { x: 100, z: -95 },
          { x: 91, z: 154 },
        ],
      },
    ],
  };
}
const page = { x: 0, z: 0 };
const chosen = (i: Instance) =>
  i.providerId === "generation:edge-flora" && typeof i.params?.townEdge === "string";

function geometry(i: Instance, soil: ReturnType<typeof surfaceFor>) {
  const c = Math.cos(i.yaw),
    s = Math.sin(i.yaw);
  let highestFoot = -Infinity;
  let triangles = 0,
    top = 0,
    radius = 0;
  for (const m of i.meshes) {
    const slope = -(m.normals?.[2] ?? 0) / (m.normals?.[1] ?? 1);
    triangles += m.indices.length / 3;
    for (let n = 0; n < m.positions.length; n += 3) {
      const x = Number(m.positions[n]),
        z = Number(m.positions[n + 2]);
      radius = Math.max(radius, Math.hypot(x, z));
      const y = Number(m.positions[n + 1]);
      top = Math.max(top, y - z * slope);
      if (y - z * slope < -0.065)
        highestFoot = Math.max(
          highestFoot,
          i.at.y + y - soil.groundAt({ x: i.at.x + c * x + s * z, z: i.at.z - s * x + c * z }),
        );
    }
  }
  return { triangles, top, radius, highestFoot };
}

it.each([613, 1403])(
  "changes physical morphology, not root addresses, with moisture in town %i",
  async (seed) => {
    const shapeCounts: Record<string, number>[] = [];
    const signatures: string[][] = [];
    for (const wetness of [0, 1]) {
      const map = town(seed, { wetness });
      const compiled = prepareMap(map).prepared;
      if (!compiled) throw Error("Invalid editable mixed town");
      const soil = surfaceFor(compiled.forPage(page));
      const gen = openVectorGeneration(map);
      let midIds: string[] = [];
      for (const lod of [1, 0, 2] as const) {
        const result = await gen.page({ page, lod });
        expect(result.issues).toEqual([]);
        const stamp = { page, lod, epoch: 1, revision: 1 };
        expect(packetBytes(readPacket({ result, elapsedMs: 0, stamp }, stamp))).toBeLessThan(
          LIMITS.pageBytes,
        );
        const roots = result.instances.filter(chosen);
        if (lod === 2) {
          expect(roots).toHaveLength(0);
          continue;
        }
        const grid = new SurfaceGrid(pageBounds(page));
        for (const i of result.instances)
          if (["terrain", "water", "road", "junction"].includes(i.classId)) {
            for (const m of i.meshes)
              for (const _ of grid.add(i, m)) {
                /* finished collision triangles */
              }
          }
        const forms: Record<string, number> = {};
        const foundKeys: string[] = [];
        for (const i of roots) {
          const form = String(i.params?.townEdge);
          forms[form] = (forms[form] ?? 0) + 1;
          foundKeys.push(i.id + ":" + form);
          expect(owner(i.at)).toEqual(page);
          expect(soil.waterAt(i.at)).toBeUndefined();
          expect(soil.landscape.survey(i.at).road).toBeGreaterThan(8);
          const seat = grid.sample(i.at.x, i.at.z, i.at.y + 0.4);
          expect(seat?.kind, i.id).toBe("terrain");
          expect(Math.abs((seat?.y ?? Infinity) - i.at.y)).toBeLessThan(0.13);
          const solid = geometry(i, soil);
          expect(Number.isFinite(solid.highestFoot)).toBe(true);
          expect(solid.highestFoot, i.id).toBeLessThan(0);
          expect(solid.radius).toBeLessThanOrEqual(2.04);
          expect(solid.triangles).toBeLessThanOrEqual(lod === 0 ? 260 : 108);
          if (form === "cut") {
            expect(solid.top).toBeLessThan(0.38);
            expect(solid.triangles).toBe(lod === 0 ? 96 : 32);
          }
          if (form === "thin") {
            expect(solid.top).toBeLessThan(0.34);
            expect(solid.triangles).toBe(lod === 0 ? 60 : 20);
          }
          if (form === "long") expect(solid.top).toBeGreaterThan(0.74);
        }
        if (lod === 1) {
          shapeCounts.push(forms);
          midIds = foundKeys;
          signatures.push(
            result.instances
              .filter((i) => i.providerId === "generation:edge-flora")
              .map((i) => JSON.stringify([i.id, i.at, i.yaw])),
          );
          console.log("Town edge", seed, wetness, forms);
        } else expect(foundKeys).toEqual(midIds);
      }
    }
    expect(signatures[1]).toEqual(signatures[0]);
    const [dry, wet] = shapeCounts;
    expect(dry?.cut ?? 0).toBeGreaterThan(0);
    expect(dry?.thin ?? 0).toBeGreaterThan(wet?.thin ?? 0);
    expect(wet?.long ?? 0).toBeGreaterThan(dry?.long ?? 0);
  },
  45_000,
);

it.each([
  { region: "american" as const },
  { landUse: "industrial" as const },
  { landUse: "service" as const },
  { winter: 1 },
  { plantCover: 0 },
])(
  "preserves excluded context %o",
  async (patch) => {
    const result = await openVectorGeneration(town(613, patch)).page({ page, lod: 1 });
    expect(result.issues).toEqual([]);
    expect(result.instances.some(chosen)).toBe(false);
  },
  25_000,
);
