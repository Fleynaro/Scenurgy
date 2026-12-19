import { deepStrictEqual } from "node:assert/strict";
import { expect, it } from "vitest";
import {
  pointInPolygon, segmentDistance, signedPolygonDistance,
} from "../../../asset-packs/generation/core/geometry";
import {
  LIMITS, openVectorGeneration, type PageResult, type ProjectedMesh, type VectorMap,
} from "@scenurgy/generation-pack";
import { buffers, packetBytes, readPacket, type Stamp } from "../../../apps/client/generation/packet";

const points = (pairs: readonly (readonly [number, number])[]) => pairs.map(([x, z]) => ({ x, z }));
const river = { id: "literal-river", kind: "line", role: "river", width: 58,
  points: points([[-282, 20], [-84, 36], [109, 57], [268, 46]]) } as const;
const lake = { id: "literal-lake", kind: "area", role: "lake",
  points: points([[-99, -107], [73, -108], [82, -61], [-43, -30], [-92, -46]]) } as const;
const remoteSea = { id: "distant-coast", kind: "area", role: "sea",
  points: points([[462, -903], [1518, -986], [1614, 782], [459, 801]]) } as const;
const sketch = (role: "river" | "lake", seed: number, marine: boolean): VectorMap => ({
  version: 1, mode: "exterior", seed, context: { region: "russia", era: "modern", density: 0 },
  features: [role === "river" ? river : lake, ...(marine ? [remoteSea] : [])],
});

function stock(result: PageResult, part: "water" | "terrain") {
  const occurrence = result.instances.find(i => i.meshes.some(m => m.part === part));
  if (!occurrence) throw Error("Missing native stock " + part);
  return { occurrence, mesh: sole(occurrence.meshes.filter(m => m.part === part)) };
}

function sole(meshes: readonly ProjectedMesh[]) {
  const mesh = meshes[0];
  if (!mesh || meshes.length !== 1) throw Error("Expected one homogeneous mesh");
  return mesh;
}

/** Signed address, bathymetry, and the actual material streams along X=0. */
function seam(result: PageResult) {
  expect(result.issues).toEqual([]);
  const water = stock(result, "water"), soil = stock(result, "terrain");
  const { material, opacity, color, roughness, clearFinish, colors, positions } = water.mesh;
  const depth = new Map<number, number>();
  for (let k = 0; k < soil.mesh.positions.length; k += 3) {
    if (Number(soil.mesh.positions[k]) + soil.occurrence.at.x !== 0) continue;
    depth.set(Number(soil.mesh.positions[k + 2]) + soil.occurrence.at.z, -Number(soil.mesh.positions[k + 1]));
  }
  const bank = [];
  for (let k = 0; k < positions.length; k += 3) {
    if (Number(positions[k]) + water.occurrence.at.x !== 0) continue;
    const z = Number(positions[k + 2]) + water.occurrence.at.z;
    bank.push({ z, y: Number(positions[k + 1]), depth: depth.get(z) ?? 0,
      rgba: Array.from(colors?.subarray(4 * k / 3, 4 * k / 3 + 4) ?? []) });
  }
  bank.sort((a, b) => a.z - b.z);
  return { material, opacity, color, roughness, clearFinish, bank };
}

it.each([["river",8721,0,17],["lake",7823,-1,18]] as const)(
  "keeps the same %s and depth on both signed owners without borrowing the distant sea",
  async (role, seed, z, stations) => {
    const source = sketch(role, seed, true);
    const run = openVectorGeneration(source), alone = openVectorGeneration(sketch(role, seed, false));
    const reverse = openVectorGeneration({ ...source, features: [...source.features].reverse() });
    const west = { x: -1, z }, east = { x: 0, z };
    for (const lod of [2, 0, 1] as const) {
      // The starting owner and feature order are not an optical input.
      const a = await run.page({ page: east, lod }), b = await run.page({ page: west, lod });
      const c = await reverse.page({ page: west, lod }), d = await alone.page({ page: east, lod });
      const line = seam(a);
      expect(line).toMatchObject({ material: "basin-water", opacity: .86 });
      expect(line.bank).toHaveLength(stations);
      expect(Math.max(...line.bank.map(s => s.depth))).toBe(6);
      expect(seam(b)).toEqual(line);
      expect(seam(c)).toEqual(line);
      expect(seam(d)).toEqual(line);
      // The distant unrelated sea cannot change the whole east basin
      // output, not merely the edge or a shader fade on the edge.
      expect(stock(a, "water")).toEqual(stock(d, "water"));
      expect(stock(a, "terrain")).toEqual(stock(d, "terrain"));
    }
    const south = Math.floor(z / 2) * 2;
    const left = await run.page({ page: { x: -2, z: south }, lod: 2, horizon: true });
    const right = await run.page({ page: { x: 0, z: south }, lod: 2, horizon: true });
    expect(seam(left)).toEqual(seam(right));
    expect(seam(right)).toMatchObject({ material: "basin-water", opacity: .86 });
  }, 18_000,
);

it("continues the real coastal stock up the connected freshwater system outside the sea halo", async () => {
  const source = sketch("river", 8721, true);
  const extended = { ...river, points: [...river.points, { x: 545, z: 44 }] };
  const joined = { id: "joined-flood-basin", kind: "area", role: "lake", points: points([
    [-92, 48], [-23, 55], [75, 58], [70, 120], [-63, 117],
  ]) } as const;
  const run = openVectorGeneration({ ...source, features: [remoteSea, joined, extended] });
  const a = seam(await run.page({ page: { x: -1, z: 0 }, lod: 2 }));
  const b = seam(await run.page({ page: { x: 0, z: 0 }, lod: 2 }));
  expect(a).toEqual(b);
  expect(a.material).toBe("marine-water");
  const lakeInterior = a.bank.find(p => p.z === 92);
  expect(lakeInterior?.depth).toBe(6);
  expect(lakeInterior?.rgba).toHaveLength(4);
  // Only freshwater pigments; the connecting river cannot make white
  // surf hundreds of metres inland at a tranquil basin.
  expect(Math.max(...a.bank.map(p => Number(p.rgba[0])))).toBeLessThan(.058);
}, 10_000);

function faceSignature(mesh: ProjectedMesh, dx = 0, dz = 0) {
  const signature = [];
  for (let j = 0; j < mesh.indices.length; j += 3) {
    const face = [];
    for (let k = j; k < j + 3; k++) {
      const i = Number(mesh.indices[k]) * 3;
      face.push([Number(mesh.positions[i]) + dx, mesh.positions[i + 1], Number(mesh.positions[i + 2]) + dz]);
    }
    signature.push(JSON.stringify(face));
  }
  return signature.sort();
}

it("groups truly mixed water once per finish without changing physical triangles or doubling transfer geometry", async () => {
  const offshore = { ...remoteSea, points: points([[124, 124], [301, 124], [300, 290], [124, 292]]) };
  const pond = { ...lake, points: points([[.2, .2], [6.8, .2], [6.8, 6.8], [.2, 6.8]]) };
  const base = sketch("lake", 78323, false);
  const page = { x: 0, z: 0 }, lod = 0;
  const [mix, ocean, inland] = await Promise.all([[offshore, pond], [offshore], [pond]]
    .map(features => openVectorGeneration({ ...base, features }).page({ page, lod })));
  if (!mix || !ocean || !inland) throw Error("Missing three physical controls");
  for (const p of [mix, ocean, inland]) expect(p.issues).toEqual([]);
  const occurrence = mix.instances.find(i => i.classId === "water");
  if (!occurrence) throw Error("Missing water sheet");
  const coast = occurrence.meshes.find(m => m.material === "marine-water");
  const basin = occurrence.meshes.find(m => m.material === "basin-water");
  if (!coast || !basin) throw Error("The separate pond inherited the sea finish");
  expect(occurrence.meshes).toHaveLength(2);
  expect(coast.positions).toBe(basin.positions);
  expect(coast.normals).toBe(basin.normals);
  expect(faceSignature(coast)).toEqual(faceSignature(stock(ocean, "water").mesh));
  expect(faceSignature(basin)).toEqual(faceSignature(stock(inland, "water").mesh));
  const stamp: Stamp = { page, lod, revision: 1, epoch: 1 };
  const packet = structuredClone(readPacket({ result: mix, stamp, elapsedMs: 0 }, stamp));
  const packed = packet.result.instances.find(i => i.classId === "water")?.meshes[0];
  if (!packed) throw Error("Missing packed geometry");
  const transfer = buffers(packet);
  expect(transfer.filter(b => b === packed.positions.buffer)).toHaveLength(1);
  expect(packetBytes(packet)).toBeLessThan(LIMITS.pageBytes);
}, 10_000);

it("matches signed polygon distance at edges, concavity and coordinate limits", () => {
  const elbow = points([[0, 0], [12, 0], [12, 12], [6, 12], [6, 4], [0, 4]]);
  const signedLimit = points([
    [-1_048_576, 1_048_536], [-1_048_519, 1_048_537],
    [-1_048_518, 1_048_576], [-1_048_576, 1_048_575],
  ]);
  const repeated = points([[0, 0], [0, 0], [8, 0], [8, 8], [0, 8]]);
  const shapes = [elbow, signedLimit, repeated, [], points([[0, 0]])];
  for (const shape of shapes) {
    for (const ring of [shape, [...shape].reverse()]) {
      const anchor = ring[0] ?? { x: 0, z: 0 };
      const cases = [
        ...ring.flatMap(({ x, z }) => [{ x, z }, { x: x + 1e-8, z }, { x, z: z - 1e-8 }]),
        ...Array.from({ length: 111 }, (_, i) => ({
          x: anchor.x + (i % 13) * 5.37 - 7,
          z: anchor.z + Math.floor(i / 13) * 5.53 - 11,
        })),
      ];
      for (const p of cases) {
        let before = ring.at(-1), closest = Infinity;
        for (const at of ring) {
          if (before) closest = Math.min(closest, segmentDistance(p, before, at));
          before = at;
        }
        // Old two-pass path: first the distance, then the classification.
        const expected = pointInPolygon(p, ring) ? -closest : closest;
        expect(signedPolygonDistance(p, ring)).toBe(expected);
      }
    }
  }
  expect(signedPolygonDistance({ x: 3, z: 7 }, elbow)).toBe(3);
  expect(signedPolygonDistance({ x: 0, z: 2 }, elbow)).toBe(-0);
  expect(signedPolygonDistance({ x: -0.5e-8, z: 2 }, elbow)).toBe(-0.5e-8);
  expect(signedPolygonDistance({ x: -2e-8, z: 2 }, elbow)).toBe(2e-8);
});

it("keeps parallel signed freshwater owners identical to sequential snapshots", async () => {
  const source = sketch("lake", 63271, false);
  const a = { page: { x: -1, z: -1 }, lod: 2 } as const;
  const b = { page: { x: 0, z: -1 }, lod: 2 } as const;
  const shared = openVectorGeneration(source), serial = openVectorGeneration(source);
  const [west, east] = await Promise.all([shared.page(a), shared.page(b)]);
  const eastFirst = await serial.page(b), westSecond = await serial.page(a);
  expect(west.issues).toEqual([]);
  expect(east.issues).toEqual([]);
  deepStrictEqual(west, westSecond);
  deepStrictEqual(east, eastFirst);
});
