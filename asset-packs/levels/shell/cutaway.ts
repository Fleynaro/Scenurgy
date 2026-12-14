import type { GalleryMesh, GalleryModel } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import type { LevelPlan } from "../plan/search";
import { mix, sub, cross } from "./surface";

/** @param m - Complete checked mesh. @param height - Signed distance
 * above the cut. @returns A Gallery-only section preserving original face
 * normals and occurrence IDs. No cap is invented: it is a viewing tool.
 * Clip by a scalar per vertex rather than discarding entire triangles,
 * which would tear diagonal faces apart at portal frames. */
function clip(m: GalleryMesh, height: (p: Vec3) => number): GalleryMesh[] {
  const surfaces: NonNullable<GalleryMesh["surfaces"]>[number][] = [],
    coords: number[] = [],
    normals: number[] = [],
    indices: number[] = [];
  const read = (arr: Float32Array, i: number): Vec3 => [
    arr[i * 3] ?? 0,
    arr[i * 3 + 1] ?? 0,
    arr[i * 3 + 2] ?? 0,
  ];
  if (!m.surfaces || !m.normals) throw new RangeError("Missing level sections");
  for (const s of m.surfaces) {
    const firstIndex = indices.length;
    for (let i = s.firstIndex; i < s.firstIndex + s.indexCount; i += 3) {
      const points = [0, 1, 2].map((k) => read(m.positions, m.indices[i + k] ?? 0));
      const normal = read(m.normals, m.indices[i] ?? 0);
      const poly: Vec3[] = [];
      for (const [j, a] of points.entries()) {
        const b = points[(j + 1) % 3];
        if (!b) throw new RangeError("Invalid level face");
        const da = height(a),
          db = height(b);
        if (da <= 0) poly.push(a);
        if (da * db < 0) poly.push(mix(a, b, da / (da - db)));
      }
      const a = poly[0];
      if (!a) continue;
      for (let k = 2; k < poly.length; k++) {
        const b = poly[k - 1],
          c = poly[k];
        if (!b || !c || Math.hypot(...cross(sub(b, a), sub(c, a))) < 1e-9) continue;
        const v = coords.length / 3;
        coords.push(...a, ...b, ...c);
        normals.push(...normal, ...normal, ...normal);
        indices.push(v, v + 1, v + 2);
      }
    }
    const indexCount = indices.length - firstIndex;
    if (indexCount) surfaces.push({ ...s, firstIndex, indexCount });
  }
  return indices.length
    ? [
        {
          ...m,
          positions: new Float32Array(coords),
          indices: coords.length / 3 < 65536 ? new Uint16Array(indices) : new Uint32Array(indices),
          normals: new Float32Array(normals),
          surfaces,
        },
      ]
    : [];
}
/** @param model - Intact render output. @param plan - Fitted spatial
 * witness. @param fraction - Fraction of nominal clear height to retain.
 * @returns Preview only. Each storey is sectioned independently. Passage
 * grades follow horizontal projection onto the chord; this deliberately
 * approximate display plane never changes the certified contact envelope. */
export function cutaway(model: GalleryModel, plan: LevelPlan, fraction: number): GalleryModel {
  if (fraction >= 1) return model;
  const heights = new Map<string, (v: Vec3) => number>();
  for (const c of plan.rooms)
    heights.set("cell." + c.id, (p) => p[1] - c.at[1] - fraction * c.height);
  for (const r of plan.links) {
    const a = r.a.at,
      b = r.b.at,
      [x, , z] = sub(b, a);
    heights.set("link." + r.id, (p) => {
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[2] - a[2]) * z) / (x * x + z * z)));
      return p[1] - ((a[1] + fraction * r.a.height) * (1 - t) + (b[1] + fraction * r.b.height) * t);
    });
  }
  const meshes = model.meshes.flatMap((m) => {
    const h = heights.get(m.part);
    if (!h) throw new RangeError("Unknown level part");
    return clip(m, h);
  });
  // Do not name a draw owner whose complete surface was cut away.
  const owners = new Set<string>();
  if (model.mechanisms)
    for (const mesh of meshes) for (const surface of mesh.surfaces ?? []) owners.add(surface.part);
  const controls = model.mechanisms?.controls
    .map((control) => ({
      ...control,
      outputs: control.outputs.filter((out) => owners.has(out.part)),
    }))
    .filter((control) => control.outputs.length > 0);
  return {
    meshes,
    ...(controls?.length ? { mechanisms: { schemaVersion: 1, controls } } : {}),
    facts: { ...model.facts, "Inspection cut": String(Math.round(100 * fraction)) + "%" },
  };
}
