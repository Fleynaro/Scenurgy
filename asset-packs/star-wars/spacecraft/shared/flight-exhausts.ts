import { emissionRating, type GalleryMesh, type GalleryEmissionControl } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import type { ExhaustShape } from "./flight-contract";

/** A round patch of luminous aperture, never a thrust, physics or damage
 * source. Position and radius are builder metres; direction is an outward
 * unit vector. RGB describes the hot finish even in a cold drawing. */
export interface FlightExhaust {
  /** Optional optical source. Ordinary independent outlets retain this
   * address through concentric-sample reduction and subsequent mesh cuts. */
  readonly owner?: string;
  readonly position: Vec3;
  readonly direction: Vec3;
  readonly radius: number;
  readonly rgb: number;
}

class Patch {
  left = Infinity;
  right = -Infinity;
  low = Infinity;
  high = -Infinity;
  back = Infinity;
  front = -Infinity;
  /** A range can point into only part of a merged material batch. */
  include(m: GalleryMesh, first: number, count: number) {
    for (let k = first; k < first + count; k++) {
      const i = m.indices[k];
      if (i === undefined) continue;
      const x = m.positions[3 * i],
        y = m.positions[3 * i + 1],
        z = m.positions[3 * i + 2];
      if (x === undefined || y === undefined || z === undefined) continue;
      this.left = Math.min(this.left, x);
      this.right = Math.max(this.right, x);
      this.low = Math.min(this.low, y);
      this.high = Math.max(this.high, y);
      this.back = Math.min(this.back, z);
      this.front = Math.max(this.front, z);
    }
  }
}

/** The repeated engines in some older drawings share one material range
 * with no separate IDs. A gap in the X projections of *triangles* proves
 * these bells are distinct. A gap between vertices alone proves nothing. */
function row(m: GalleryMesh, first: number, count: number) {
  const strips = [];
  for (let i = first; i < first + count; i += 3) {
    const t = new Patch();
    t.include(m, i, 3);
    strips.push({ i, left: t.left });
  }
  strips.sort((a, b) => a.left - b.left);
  const ranges: Patch[] = [];
  for (const t of strips) {
    let last = ranges.at(-1);
    if (!last || t.left > last.right) {
      last = new Patch();
      ranges.push(last);
    }
    last.include(m, t.i, 3);
  }
  return ranges;
}

/** An arc is two rails with matching XZ coordinates on both edges. Read
 * the emitted rail, not the hull radius: changing beam makes it elliptical.
 * Sample actual segment positions and normals even with fewer LOD sectors. */
function arc(m: GalleryMesh, first: number, count: number, rgb: number): FlightExhaust[] {
  const rail = new Map<number, number>();
  const patch = new Patch();
  patch.include(m, first, count);
  for (let k = first; k < first + count; k++) {
    const i = m.indices[k];
    if (i === undefined) continue;
    const x = m.positions[3 * i],
      z = m.positions[3 * i + 2];
    if (x !== undefined && z !== undefined) rail.set(x, z);
  }
  const points = [...rail].sort(([a], [b]) => a - b);
  const n = Math.min(20, points.length - 1);
  const radius = (patch.high - patch.low) * 0.5;
  const result: FlightExhaust[] = [];
  if (!(radius > 0)) return result;
  for (let i = 0; i < n; i++) {
    const u = ((i + 0.5) * (points.length - 1)) / n;
    const a = points[Math.floor(u)],
      b = points[Math.floor(u) + 1];
    if (!a || !b) continue;
    const dx = b[0] - a[0],
      dz = b[1] - a[1];
    const mag = Math.hypot(dx, dz);
    if (!(dx > 0)) continue;
    const t = u - Math.floor(u);
    result.push({
      position: [a[0] + dx * t, patch.low + radius, a[1] + dz * t],
      direction: [dz / mag, 0, -dx / mag],
      radius,
      rgb,
    });
  }
  return result;
}

/** Reject a side-on or degenerate strip instead of guessing its axis.
 * For a long slit use several small patches so a round plume never
 * spills above or below the authored grille. */
function outlets(p: Patch, rgb: number, down: boolean): FlightExhaust[] {
  const w = p.right - p.left;
  const height = p.high - p.low,
    depth = p.front - p.back;
  const h = down ? depth : height,
    thickness = down ? height : depth;
  if (!(Math.min(w, h) > 0 && thickness < Math.min(w, h))) return [];
  const n = w > 2 * h ? Math.min(5, Math.ceil(w / h)) : 1;
  const radius = Math.min(w / n, h) / 2;
  return Array.from({ length: n }, (_, i) => {
    const x = p.left + (w * (i + 0.5)) / n;
    return {
      position: down ? [x, p.low, p.back + h / 2] : [x, p.low + h / 2, p.back],
      direction: down ? [0, -1, 0] : [0, 0, -1],
      radius,
      rgb,
    };
  });
}

/** @param meshes - Unpartitioned representation before mounting.
 * @param engines - Only installed engine controls, never the cabin bus.
 * @param shape - Author-selected layout of those surface ranges.
 * @returns Hot optical samples in unshifted local metres. Preserve the
 * widest rated lip when a single aperture has a separate ring and core. */
export function projectExhausts(
  meshes: readonly GalleryMesh[],
  engines: readonly GalleryEmissionControl[],
  shape: ExhaustShape = "aft",
): FlightExhaust[] {
  const result: FlightExhaust[] = [];
  for (const c of engines) {
    const owners = new Set(c.parts);
    for (const m of meshes) {
      if (m.background) continue;
      const collect = (part: string, first: number, count: number, slot?: string) => {
        if (!owners.has(part)) return;
        const rating = emissionRating(c, m, slot);
        if (!rating) return;
        const rgb = rating.rgb ?? m.color.reduce((acc, v) => acc * 256 + Math.round(v * 255), 0);
        if (shape === "arc") {
          const samples = arc(m, first, count, rgb);
          // Ignore a much thinner highlight in the same ribbon.
          if ((samples[0]?.radius ?? 0) > (result[0]?.radius ?? 0))
            result.splice(0, result.length, ...samples);
          return;
        }
        if (shape === "row") {
          for (const patch of row(m, first, count)) result.push(...outlets(patch, rgb, false));
          return;
        }
        const patch = new Patch();
        patch.include(m, first, count);
        for (const e of outlets(patch, rgb, shape === "down")) result.push({ ...e, owner: part });
      };
      if (m.surfaces?.length)
        for (const s of m.surfaces)
          collect(s.sourcePart ?? s.part, s.firstIndex, s.indexCount, s.slot);
      else collect(m.part, 0, m.indices.length);
    }
  }
  if (shape === "arc") return result;
  // Nozzle rim, annulus and centre can be different owners. A single
  // concentric aperture only needs one plume. Compare in builder metres.
  result.sort((a, b) => b.radius - a.radius);
  const visible: FlightExhaust[] = [];
  const down = shape === "down";
  for (const e of result) {
    const [x, y, z] = e.position;
    if (
      !visible.some((other) => {
        const [u, v, w] = other.position;
        // A declared single row can have long recesses behind narrow collars.
        // On separate mountings keep distinct outlets at different depths.
        return (
          Math.hypot(x - u, down ? z - w : y - v) < 0.05 * other.radius &&
          (shape === "row" || Math.abs(down ? y - v : z - w) < other.radius)
        );
      })
    )
      visible.push(e);
  }
  return visible;
}

/** Rebuild lights and optical outlets from retained *rated* surfaces only.
 * A surviving painted engine housing is not evidence that its lamp/nozzle
 * remains. Reuse the same source ranges, slots and layout as the normal LOD. */
export function retainedFlightDrives(
  meshes: readonly GalleryMesh[],
  authored: readonly GalleryEmissionControl[],
  shape?: ExhaustShape,
) {
  const ownership = new Map(authored.flatMap((engine) =>
    engine.parts.map((part) => [part, engine] as const)));
  const live = new Set<string>();
  for (const mesh of meshes) {
    if (mesh.background || !mesh.indices.length) continue;
    const retain = (part: string, slot?: string) => {
      const engine = ownership.get(part);
      if (engine && !live.has(part) && emissionRating(engine, mesh, slot)) live.add(part);
    };
    if (mesh.surfaces?.length) {
      for (const s of mesh.surfaces)
        if (s.indexCount) retain(s.sourcePart ?? s.part, s.slot);
    } else retain(mesh.part);
  }
  const engines = authored.flatMap((engine) => {
    const parts = engine.parts.filter((p) => live.has(p));
    return parts.length ? [{ ...engine, parts }] : [];
  });
  return { engines, exhausts: projectExhausts(meshes, engines, shape) };
}
