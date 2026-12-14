import { describe, expect, it } from "vitest";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Feature, VectorMap, XZ } from "@scenurgy/generation-pack/authoring";
import { pageBounds } from "@scenurgy/generation-pack/authoring";
import { surfaceFor, surfaceMeshes } from "@scenurgy/generation-pack/terrain";

const map = (...features: Feature[]): VectorMap => ({
  version: 1,
  seed: 51772,
  mode: "exterior",
  features,
});
const sample = (input: VectorMap, x: number, z: number) =>
  surfaceMeshes(pageBounds({ x, z }), surfaceFor(input), () => false);
function mesh(instances: ReturnType<typeof sample>, classId: string) {
  const result = instances.find((i) => i.classId === classId)?.meshes[0];
  if (!result) throw Error("Missing " + classId);
  return result;
}

/** Independent renderer-space barycentric probes. In particular this does
 * not read the terrain field's diagonal, plant or water declarations. */
function hits(g: GalleryMesh, p: XZ) {
  const out: number[] = [];
  const { indices: ix, positions: v } = g;
  for (let j = 0; j < ix.length; j += 3) {
    const a = 3 * Number(ix[j]),
      b = 3 * Number(ix[j + 1]),
      c = 3 * Number(ix[j + 2]);
    const x = Number(v[a]),
      z = Number(v[a + 2]);
    const ux = Number(v[b]) - x,
      uz = Number(v[b + 2]) - z,
      vx = Number(v[c]) - x,
      vz = Number(v[c + 2]) - z;
    const d = ux * vz - uz * vx;
    if (Math.abs(d) < 1e-12) continue;
    const u = ((p.x - x) * vz - (p.z - z) * vx) / d,
      w = ((p.z - z) * ux - (p.x - x) * uz) / d;
    if (u >= -1e-7 && w >= -1e-7 && u + w <= 1 + 1e-7)
      out.push((1 - u - w) * Number(v[a + 1]) + u * Number(v[b + 1]) + w * Number(v[c + 1]));
  }
  return out;
}

function seam(g: GalleryMesh, x: number) {
  const points: number[][] = [];
  for (let i = 0; i < g.positions.length; i += 3) {
    if (g.positions[i] === x)
      points.push([
        Number(g.positions[i + 2]),
        Number(g.positions[i + 1]),
        ...(g.normals?.slice(i, i + 3) ?? []),
        ...(g.colors?.slice((i / 3) * 4, (i / 3) * 4 + 4) ?? []),
      ]);
  }
  return points.sort((a, b) => Number(a[0]) - Number(b[0]));
}

const river: Feature = {
  kind: "line",
  role: "river",
  id: "bend",
  width: 13,
  points: [
    { x: -142, z: 8 },
    { x: 8, z: 59 },
    { x: 195, z: 13 },
  ],
};
const region: Feature = {
  kind: "area",
  role: "mountain",
  id: "ridge",
  points: [
    { x: -170, z: -50 },
    { x: 205, z: -50 },
    { x: 205, z: 155 },
    { x: -170, z: 155 },
  ],
};

describe("Vector terrain | actual surface packets", () => {
  it("matches independently built wet/dry borders, normals and pigment across zero", () => {
    const a = sample(map(river, region), -1, 0);
    const b = sample(map(region, river), 0, 0);
    for (const id of ["terrain", "water"]) {
      const left = seam(mesh(a, id), 128),
        right = seam(mesh(b, id), 0);
      expect(left.length).toBeGreaterThan(2);
      expect(left).toEqual(right);
    }
    expect(mesh(sample(map(region, river), -1, 0), "water")).toEqual(mesh(a, "water"));
  });
  it("cuts only wetted triangles with matching queried heights on both diagonals", () => {
    const input = map(river, region, {
      kind: "area",
      id: "pond",
      role: "lake",
      points: [
        { x: 21, z: 72 },
        { x: 89, z: 87 },
        { x: 90, z: 122 },
        { x: 30, z: 91 },
      ],
    });
    const field = surfaceFor(input),
      packet = sample(input, 0, 0);
    const land = mesh(packet, "terrain"),
      water = mesh(packet, "water");
    let dry = 0,
      wet = 0,
      peak = 0;
    for (let i = 0; i < 160; i++) {
      const p = { x: (17.479 * i + 1.7) % 128, z: (9.119 * i + 1.3) % 128 };
      const y = Number(hits(land, p)[0]);
      expect(field.groundAt(p)).toBeCloseTo(y, 5);
      const waterHits = hits(water, p);
      expect(waterHits.length > 0).toBe(y < 0);
      expect(field.wetDistance(p) < 0).toBe(y < 0);
      expect(field.waterAt(p)).toBe(y < 0 ? 0 : undefined);
      peak = Math.max(peak, y);
      if (y < 0) wet++;
      else dry++;
    }
    expect(wet).toBeGreaterThan(9);
    expect(dry).toBeGreaterThan(60);
    expect(peak).toBeGreaterThan(30);
  });
  it("keeps the shared apron out of a river cut and does not flatten remote land", () => {
    const road: Feature = {
      kind: "line",
      id: "track",
      role: "road",
      points: [
        { x: 0, z: -8 },
        { x: 0, z: 129 },
      ],
    };
    const surface = surfaceFor(map(river, road, region));
    expect(surface.groundAt({ x: 0, z: 56 })).toBeLessThan(0);
    expect(surface.groundAt({ x: 3.25, z: 16 })).toBe(5);
    const remote = map();
    const far = sample(remote, -1744, 2082);
    expect(far).toHaveLength(1);
    const g = mesh(far, "terrain");
    expect(g.indices.length).toBe(32 * 32 * 6);
    const heights = g.positions.filter((_, i) => i % 3 === 1);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(1);
    expect(surfaceFor(remote).wetDistance({ x: 0, z: 0 })).toBe(Infinity);
    expect(g.positions.every(Number.isFinite)).toBe(true);
  });
});
