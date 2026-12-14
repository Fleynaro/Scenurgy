import { applyPose, type GalleryMesh } from "@scenurgy/asset-sdk";
import type { V } from "@scenurgy/buildings-pack/houses/draft";
import { rotation } from "@scenurgy/buildings-pack/houses/mesh";
import type { Shop } from "./stock";

/** Private chart for one turned member, discarded before worker transfer. */
export interface RoundSection {
  /** Centre of any normal section. */ readonly origin: V;
  /** Unit vector along the generator axis. */ readonly axis: V;
  /** Increase in local radius per metre of rise along the axis. */ readonly slope: number;
}

/** @param s - One inspection pass. @returns Nothing. Refine only main posts
 * at close range. Keep the exact same inscribed collision strips, owners and
 * endpoints. A truss stays angle stock, a rectangular cast leg stays cast. */
export function rollPosts(s: Shop) {
  if (s.detail < 2 || s.p.section !== "tube") return;
  const { d } = s,
    n = s.detail === 2 ? 8 : 14;
  // Compact the same schedule in order. A rolled leg has one owner for all
  // polygons, so batching and fracture do not acquire per-facet identities.
  const stock = d.shapes.splice(0);
  for (const member of stock) {
    if (member.type !== "TowerLeg" || member.finish === "wall" || member.points) {
      d.shapes.push(member);
      continue;
    }
    const { id, type, finish, center, size, options } = member;
    const parent = options.parent;
    if (!parent) throw Error("Unparented tower leg");
    const pose = { position: center, rotation: rotation(options) };
    const h = size[0] / 2,
      r = size[1] / 2;
    const at = (y: number, a: number) => applyPose([y, r * Math.cos(a), r * Math.sin(a)], pose);
    const start = applyPose([-h, 0, 0], pose),
      axis: V = [
        (center[0] - start[0]) / h,
        (center[1] - start[1]) / h,
        (center[2] - start[2]) / h,
      ];
    d.group(id, type, center, parent);
    s.round.set(id, { origin: center, axis, slope: 0 });
    s.bearings.push({ id, center, size, orientation: pose.rotation });
    const lower: V[] = [],
      upper: V[] = [];
    for (let j = 0; j < n; j++) {
      const a = (j * 2 * Math.PI) / n,
        b = ((j + 1) * 2 * Math.PI) / n,
        lo = at(-h, a),
        hi = at(h, a);
      lower.push(lo);
      upper.push(hi);
      const outward: V = [lo[0] - start[0], lo[1] - start[1], lo[2] - start[2]];
      d.face(id, type, finish, outward, [lo, hi, at(h, b), at(-h, b)], { parent });
    }
    d.face(id, type, finish, axis, upper, { parent });
    d.face(id, type, finish, [-axis[0], -axis[1], -axis[2]], lower, { parent });
  }
}

/** @param meshes - Fresh, unshared projection. @param charts - Actual turned components.
 * Smooth only tangent strips. Project a vertex onto its normal plane, then
 * use the exact cone normal n = radialUnit − (dr/ds) · axis. Caps are intentionally
 * hard; do not blur neighbouring panel seams or modify authored positions. */
export function smooth(meshes: readonly GalleryMesh[], charts: ReadonlyMap<string, RoundSection>) {
  for (const mesh of meshes) {
    const { indices, positions, normals } = mesh;
    if (!normals) continue;
    for (const r of mesh.surfaces ?? []) {
      const chart = charts.get(r.part);
      if (!chart) continue;
      const {
          axis: [u, v, w],
          origin,
          slope,
        } = chart,
        scale = 1 / Math.hypot(1, slope);
      for (let j = r.firstIndex; j < r.firstIndex + r.indexCount; j++) {
        const i = 3 * (indices[j] ?? 0);
        if (
          Math.abs((normals[i] ?? 0) * u + (normals[i + 1] ?? 0) * v + (normals[i + 2] ?? 0) * w) >
          0.999999
        )
          continue;
        const x = (positions[i] ?? 0) - origin[0],
          y = (positions[i + 1] ?? 0) - origin[1],
          z = (positions[i + 2] ?? 0) - origin[2];
        const axial = x * u + y * v + z * w,
          dx = x - axial * u,
          dy = y - axial * v,
          dz = z - axial * w;
        const radius = Math.hypot(dx, dy, dz);
        if (radius < 1e-8) continue;
        normals[i] = (dx / radius - u * slope) * scale;
        normals[i + 1] = (dy / radius - v * slope) * scale;
        normals[i + 2] = (dz / radius - w * slope) * scale;
      }
    }
  }
}
