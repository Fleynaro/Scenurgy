import type { Cell, SiteGeometry, SitePlan } from "@scenurgy/settlement-pack";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { fingerprint } from "./wet-rim";
import type { projection } from "./slope-evidence";

type Plot = { mesh: SiteGeometry; offset: Cell };
export type Blade = {
  id: string;
  x: number;
  z: number;
  ground: number;
  before: number;
  after: number;
  oldLow: number;
  foot: number;
  changed: boolean;
  low: number;
  high: number;
  local: Cell;
};
/** @param plan - Restored placement. @param id - Actual blade station identity.
 * @returns A retained eligibility witness; the grade itself must come
 * from triangles. These pitches keep the entire basal rail clear of incisions. */
export function environment(plan: SitePlan, id: string) {
  const [, i, j] = id.split(":").map(Number);
  if (i === undefined || j === undefined) throw Error("Missing grass address");
  if (Math.min(i, j) < 1 || Math.max(i, j) >= plan.size - 1) return "rim";
  for (let v = j - 1; v <= j + 1; v++)
    for (let u = i - 1; u <= i + 1; u++) {
      const t = plan.tiles[v * plan.size + u];
      if (!t || t.excluded || (!t.vegetation && !t.rock) || t.road || t.water || t.bridge)
        return t?.road || t?.bridge ? "path" : t?.water ? "water" : "reserved";
    }
  return "dry";
}
/** @param prior - Real archived edition at this detail.
 * @param page - Geometry submitted after the independent cold read.
 * @param sample - Ray/triangle terrain index including all support owners.
 * @returns Measurements at both actual basal vertices' midpoint. Recover
 * the low pair on the first submitted face by height, not by depending on
 * the producer's private pre-paging vertex order or its terrain stencil. */
export function blades(prior: SiteGeometry, page: Plot, sample: ReturnType<typeof projection>) {
  const {
    mesh,
    offset: [dx, dz],
  } = page;
  const rows: Blade[] = [];
  // Restore only per-strip vertical translations in a scratch copy. Hash
  // equality then seals XZ, colours, winding, metadata, all other plants,
  // dry cliff grooves, wet and road geometry, and protected apron bytes.
  const batches = mesh.batches.map((b, bi) => {
    if (b.material !== "leaf") return b;
    const a = prior.batches[bi];
    if (!a) throw Error("Changed grass batching");
    const positions = b.positions.slice();
    for (const p of b.parts) {
      if (!p.part.includes(":tuft:blade-")) continue;
      const at = (i: number) => 3 * Number(b.indices[i]);
      const start = 3 * p.firstFace;
      const root = [at(start), at(start + 1), at(start + 2)]
        .map((k) => Vector3.FromArray(positions, k))
        .sort((a, b) => a.y - b.y);
      if (!root[0] || !root[1]) throw Error("Missing grass edge");
      const { x: u, y, z: v } = root[0].add(root[1]).scale(0.5);
      const x = u + dx,
        z = v + dz;
      const ground = sample(x, z)?.y;
      if (ground === undefined) throw Error("Uncovered grass station");
      const dy = Number(b.positions[at(start) + 1]) - Number(a.positions[at(start) + 1]);
      let changed = false;
      const foot = Math.min(
        ...root.slice(0, 2).map((v) => {
          const at = sample(v.x + dx, v.z + dz);
          if (!at) throw Error("Uncovered basal endpoint");
          return v.y - at.y;
        }),
      );
      let low = Infinity,
        high = -Infinity,
        oldLow = Infinity;
      for (let i = start; i < start + 3 * p.faceCount; i++) {
        const k = at(i);
        const oldY = Number(a.positions[k + 1]),
          newY = Number(b.positions[k + 1]);
        if (oldY !== newY) changed = true;
        if (Math.abs(newY - oldY - dy) > 0.00001) throw Error("Stretched blade");
        const hit = sample(Number(positions[k]) + dx, Number(positions[k + 2]) + dz);
        if (!hit) throw Error("Uncovered grass vertex");
        low = Math.min(low, newY - hit.y);
        high = Math.max(high, newY - hit.y);
        oldLow = Math.min(oldLow, oldY - hit.y);
        positions[k + 1] = oldY;
      }
      rows.push({
        id: p.part,
        x,
        z,
        ground,
        before: y - dy - ground,
        after: y - ground,
        oldLow,
        foot,
        changed,
        low,
        high,
        local: [u, v],
      });
    }
    return { ...b, positions };
  });
  if (fingerprint({ ...mesh, batches }) !== fingerprint(prior))
    throw Error("Changed non-grass stock or blade frame");
  return rows;
}
