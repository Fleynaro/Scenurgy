import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { describe, expect, it } from "vitest";
import {
  buildGrievousBridgeExterior,
  isGrievousBridgeExteriorSurveyOwner,
} from "../../../asset-packs/star-wars/levels/invisible-hand/grievous-bridge/exterior";
import {
  buildGrievousBridge,
  buildGrievousCabin,
  buildGrievousEnvelope,
} from "../../../asset-packs/star-wars/levels/invisible-hand/grievous-bridge";
import { buildGrievousStructure } from "../../../asset-packs/star-wars/levels/invisible-hand/grievous-bridge/structure";
import { grievousSurface } from "../../../asset-packs/star-wars/levels/invisible-hand/grievous-bridge/structure-surfaces";
import { finishes as invisibleHandFinishes } from "../../../asset-packs/star-wars/spacecraft/ships/invisible-hand/materials";

type Triangle = readonly [Vec3, Vec3, Vec3];
const lods = [0, 1, 2] as const;
const sub = ([x, y, z]: Vec3, [a, b, c]: Vec3): Vec3 => [x - a, y - b, z - c];
const cross = ([x, y, z]: Vec3, [a, b, c]: Vec3): Vec3 => [y * c - z * b, z * a - x * c, x * b - y * a];
const dot = ([x, y, z]: Vec3, [a, b, c]: Vec3): number => x * a + y * b + z * c;
const plus = ([x, y, z]: Vec3, [a, b, c]: Vec3, s: number): Vec3 => [x + a * s, y + b * s, z + c * s];

/**
 * Read actual renderer triangles, not the handcrafted section tables.
 * @param mesh - Verified gallery buffer. @returns Triangles in room metres.
 */
function triangles(mesh: GalleryMesh): Triangle[] {
  const pos = (i: number): Vec3 => [
    mesh.positions[3 * i] ?? NaN,
    mesh.positions[3 * i + 1] ?? NaN,
    mesh.positions[3 * i + 2] ?? NaN,
  ];
  const out: Triangle[] = [];
  for (let i = 0; i < mesh.indices.length; i += 3)
    out.push([pos(mesh.indices[i] ?? -1), pos(mesh.indices[i + 1] ?? -1), pos(mesh.indices[i + 2] ?? -1)]);
  return out;
}

/**
 * Two-sided Möller–Trumbore with a metre-scaled origin and unit direction.
 * @param origin - World ray start. @param direction - Unit ray direction.
 * @param triangle - Candidate render triangle. @returns Hit distance or infinity.
 */
function hit(origin: Vec3, direction: Vec3, [a, b, c]: Triangle): number {
  const e1 = sub(b, a), e2 = sub(c, a);
  const p = cross(direction, e2);
  const det = dot(e1, p);
  if (Math.abs(det) < 1e-9) return Infinity;
  const from = sub(origin, a);
  const u = dot(from, p) / det;
  if (u < -1e-6 || u > 1 + 1e-6) return Infinity;
  const q = cross(from, e1);
  const v = dot(direction, q) / det;
  const t = dot(e2, q) / det;
  return v >= -1e-6 && u + v <= 1 + 1e-6 && t > 1e-6 ? t : Infinity;
}

/** @param mesh - Stock draw whose authoring must supply finite, explicit vertex normals.
 * @returns The real vertex normals; omission is a failed geometry witness. */
function requiredNormals(mesh: GalleryMesh): Float32Array {
  if (!mesh.normals) throw new Error("Missing required bridge vertex normals: " + mesh.part);
  return mesh.normals;
}

const nearest = (tri: readonly Triangle[], a: Vec3, d: Vec3): number =>
  tri.reduce((best, t) => Math.min(best, hit(a, d, t)), Infinity);

/**
 * Probe rays bidirectionally about several points on the original glass.
 * @param panes - The actual pressure glazing. @param stock - The new opaque hull.
 * @returns Counts of glass witnesses and of obstructed witnesses.
 */
function paneClearance(panes: readonly Triangle[], stock: readonly Triangle[]): [number, number] {
  let sampled = 0;
  let obstructed = 0;
  for (const [a, b, c] of panes) {
    const ab = sub(b, a), ac = sub(c, a);
    const n0 = cross(ab, ac), l = Math.hypot(...n0);
    if (l < 1e-5) continue;
    const n = plus([0, 0, 0], n0, 1 / l);
    for (const [u, v] of [[0.33, 0.33], [0.12, 0.76], [0.76, 0.12], [0.12, 0.12]] as const) {
      // The centre of every sample lies on a true surveyed glass triangle.
      // Measure ten centimetres across it, ignoring the original glazing hit.
      const p = plus(plus(a, ab, u), ac, v);
      if (nearest(stock, plus(p, n, -0.05), n) < 0.10) obstructed++;
      sampled++;
    }
  }
  return [sampled, obstructed];
}

describe("Grievous command bridge opaque weather shell", () => {
  it("reduces real stock detail and keeps complete construction/finish bindings", () => {
    const counts: number[] = [];
    const owners: Set<string>[] = [];
    for (const lod of lods) {
      const meshes = buildGrievousBridgeExterior(lod);
      const again = buildGrievousBridgeExterior(lod);
      expect(meshes).toEqual(again);
      const metal = meshes.filter(m => !m.emission);
      const lenses = meshes.filter(m => !!m.emission);
      expect(metal.length).toBeLessThanOrEqual(6);
      expect(lenses).toHaveLength(1);
      expect(lenses[0]?.material).toBe("star-wars:grievous.amber");
      expect(new Set(lenses[0]?.surfaces?.map(range => range.part))).toEqual(
        new Set(["grievous.exterior.roof-equipment.forward.beacon.lens"]),
      );
      const ids = new Set<string>();
      let tris = 0;
      for (const mesh of meshes) {
        expect(mesh.material).toMatch(/^star-wars:grievous\./);
        expect(mesh.opacity ?? 1).toBe(1);
        expect(mesh.nonSolid ?? false).toBe(false);
        const normals = requiredNormals(mesh);
        expect(mesh.positions.length).toBe(normals.length);
        expect([...mesh.positions, ...normals].every(Number.isFinite)).toBe(true);
        let cursor = 0;
        for (const range of mesh.surfaces ?? []) {
          expect(range.firstIndex).toBe(cursor);
          expect(range.indexCount % 3).toBe(0);
          expect(range.indexCount).toBeGreaterThan(0);
          expect(range.slot).toMatch(/^grievous\.exterior\./);
          ids.add(range.part);
          cursor += range.indexCount;
        }
        expect(cursor).toBe(mesh.indices.length);
        for (const index of mesh.indices) expect(index * 3).toBeLessThan(mesh.positions.length);
        for (const [a, b, c] of triangles(mesh))
          expect(Math.hypot(...cross(sub(b, a), sub(c, a)))).toBeGreaterThan(1e-8);
        tris += mesh.indices.length / 3;
      }
      counts.push(tris);
      owners.push(ids);
    }
    const [near, mid, far] = counts;
    expect(near).toBeGreaterThan(mid ?? Infinity);
    expect(mid).toBeGreaterThan(far ?? Infinity);
    expect(near).toBeLessThan(4000);
    expect(far).toBeLessThan(400);
    for (const owner of owners[2] ?? []) {
      expect(owners[0]?.has(owner)).toBe(true);
      expect(owners[1]?.has(owner)).toBe(true);
    }
  });


  it.each(lods)("matches exposed ship stock but preserves original coupling optics at LOD %s", (lod) => {
    const meshes = buildGrievousBridgeExterior(lod);
    const linear = (x: number) => Math.pow(x, 2.2);
    const evaluateColor = (mesh: GalleryMesh, i: number): number[] => {
      const vertex = mesh.indices[i] ?? -1;
      return mesh.color.map((v, c) => linear(v) * (mesh.colors?.[4 * vertex + c] ?? 1));
    };
    for (const mesh of meshes) {
      const finish = mesh.material.split(".").at(-1) ?? "";
      const protectedRanges = mesh.surfaces?.filter((x) => x.part.startsWith("grievous.exterior.portal.")) ?? [];
      expect(mesh.colors?.every((x) => Number.isFinite(x) && x >= 0 && x <= 1) ?? true).toBe(true);
      if (mesh.emission) {
        expect(mesh.colors).toBeUndefined();
        expect(mesh.surfaceMap).toBeUndefined();
      }
      if (!protectedRanges.length) continue;
      expect(["graphite", "bulkhead", "frame"]).toContain(finish);
      const old = grievousSurface(finish, lod, mesh.positions, requiredNormals(mesh));
      expect(mesh.roughness).toBe(old.roughness);
      expect(mesh.metallic).toBe(old.metallic);
      expect(sameBuffer(mesh.surfaceMap?.rgba, old.surfaceMap?.rgba)).toBe(true);
      expect(sameBuffer(mesh.surfaceMap?.uv, old.surfaceMap?.uv)).toBe(true);
      for (const range of protectedRanges)
        for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i++)
          expect(evaluateColor(mesh, i).every((x, c) => Math.abs(x - linear(old.color[c] ?? NaN)) < 1e-7)).toBe(true);
    }
    const crown = meshes.find((m) => m.material.endsWith(".alloy"))!;
    const rim = crown.surfaces?.find((x) => x.part === "grievous.exterior.roof.edge.port")!;
    const shell = invisibleHandFinishes(0)["star-wars:ih-shell"]!;
    expect(rim).toBeDefined();
    for (const [c, x] of evaluateColor(crown, rim.firstIndex).entries())
      expect(x).toBeCloseTo(linear(((shell.rgb >> ((2 - c) * 8)) & 255) / 255), 6);
    expect(crown.roughness).toBe(shell.roughness);
    expect(crown.metallic).toBe(shell.metallic);
    expect(!!crown.surfaceMap).toBe(lod !== 2);
    if (crown.surfaceMap) {
      expect(crown.surfaceMap.repeatV).toBe(true);
      expect(crown.surfaceMap.grain).toBeGreaterThan(0);
      expect(crown.surfaceMap.rgba.every((c, i) => i % 4 === 3 ? c === 255 : c >= 235)).toBe(true);
      expect(new Set(crown.surfaceMap.rgba).size).toBeGreaterThan(7);
    }
  });

  it("blocks flank/underside rays but leaves the surveyed pane and rear passage genuinely open", () => {
    const glass = buildGrievousStructure(2)
      .filter((mesh) => mesh.material === "star-wars:grievous.glass")
      .flatMap(triangles);
    expect(isGrievousBridgeExteriorSurveyOwner("glass.starboard.upper")).toBe(true);
    expect(isGrievousBridgeExteriorSurveyOwner("visor.frame.port")).toBe(true);
    expect(isGrievousBridgeExteriorSurveyOwner("bulkhead.aft.portal.starboard")).toBe(false);
    expect(isGrievousBridgeExteriorSurveyOwner("roof.crown")).toBe(false);
    for (const lod of lods) {
      const stock = buildGrievousBridgeExterior(lod).flatMap(triangles);
      for (const side of [-1, 1] as const) {
        for (const z of [-6.25, -7.2, -8.35, -9.60]) {
          for (const y of [0.2, 1.1, 2.2])
            expect(nearest(stock, [16 * side, y, z], [-side, 0, 0])).toBeLessThan(14);
        }
        for (const x of [1.4, 3.4, 5.4]) {
          expect(nearest(stock, [x * side, -3, -1.3], [0, 1, 0])).toBeLessThan(1.7);
          expect(nearest(stock, [x * side, 6, -1.3], [0, -1, 0])).toBeLessThan(2.2);
        }
        // Outside a real jamb we should hit opaque stock, not see a false
        // portal the full width of the aft cap.
        expect(nearest(stock, [2.78 * side, 1.19, -10.60], [0, 0, 1])).toBeLessThan(0.65);
      }
      for (const x of [-2.30, -1.0, 0, 1.0, 2.30]) {
        for (const y of [0.035, 0.55, 1.47, 2.25, 2.40])
          expect(nearest(stock, [x, y, -10.62], [0, 0, 1])).toBeGreaterThan(3.55);
      }
      const [samples, blocked] = paneClearance(glass, stock);
      expect(samples).toBeGreaterThan(150);
      expect(blocked).toBe(0);
    }
  });
});



/** Compare the exact uploaded bytes without invoking a matcher per vertex. */
function sameBuffer(a: ArrayBufferView | undefined, b: ArrayBufferView | undefined): boolean {
  if (!a || !b) return a === b;
  if (a.byteLength !== b.byteLength) return false;
  const left = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  const right = new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
  return left.every((byte, i) => byte === right[i]);
}

/** A different draw address must not alter a measured surface's geometry. */
function sameGeometry(a: GalleryMesh, b: GalleryMesh | undefined): boolean {
  return !!b &&
    a.material === b.material &&
    a.opacity === b.opacity &&
    sameBuffer(a.positions, b.positions) &&
    sameBuffer(a.normals, b.normals) &&
    sameBuffer(a.indices, b.indices);
}

describe("Grievous permanent envelope / optional cabin split", () => {
  it.each(lods)("partitions every measured surface exactly once in LOD %s", (lod) => {
    const source = buildGrievousStructure(lod);
    const originalGlass = source.filter((m) => m.material === "star-wars:grievous.glass");
    const envelope = buildGrievousEnvelope(lod).meshes;
    const cabin = buildGrievousCabin(lod).meshes;
    const windows = envelope.filter((m) => m.material === "star-wars:grievous.glass");
    const survey = (draws: readonly GalleryMesh[]) =>
      new Map(draws.flatMap((m) => (m.surfaces ?? []).map((s) => [s.slot, s.indexCount])));
    const restored = [...envelope, ...cabin].filter((m) => m.part.startsWith("grievous.structure."));
    const allOwners = restored.flatMap((m) => (m.surfaces ?? []).map((s) => s.slot));
    expect(new Set(allOwners).size).toBe(allOwners.length);
    expect(survey(restored)).toEqual(survey(source));
    expect(windows.length).toBeGreaterThan(0);
    expect(windows.length).toBe(originalGlass.length);
    expect(windows.every((m, i) => sameGeometry(m, originalGlass[i]))).toBe(true);
    expect(cabin.every((m) => m.material !== "star-wars:grievous.glass")).toBe(true);
    expect(cabin.some((m) => m.part.startsWith("grievous.fitting."))).toBe(true);
    expect(envelope.every((m) => !m.part.startsWith("grievous.fitting."))).toBe(true);
    const ids = [...envelope, ...cabin].map((m) => m.part);
    expect(new Set(ids).size).toBe(ids.length);
    const complete = buildGrievousBridge(lod).meshes;
    const canonical = [...envelope, ...cabin];
    expect(complete.map((m) => m.part)).toEqual(ids);
    expect(complete.every((m, i) => sameGeometry(m, canonical[i]))).toBe(true);
    expect(survey(complete)).toEqual(survey(canonical));
  });
});
