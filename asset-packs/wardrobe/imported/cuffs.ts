import type { WearableFitContext } from "@scenurgy/asset-sdk";
import { araBinding } from "@scenurgy/characters-pack/ara-binding";
import { shaftSections } from "./shaft";

type Point = readonly [number, number, number];
type Lanes = readonly [number, number, number];

/** @param a - First frame vector. @param b - Second frame vector. */
const dot = (a: Point, b: Point): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** @param a - Terminal point. @param b - Origin. */
const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/**
 * @param a - Start of blend. @param b - End of blend. @param v - Candidate value.
 * @returns A clamped C¹ blend, so correction dies away before the normal sleeve.
 */
function smooth(a: number, b: number, v: number): number {
  const x = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return x * x * (3 - 2 * x);
}

/**
 * @param p - First sample corner. @param q - Second sample corner.
 * @param r - Third corner for the barycenter, or omit to use an edge midpoint.
 */
function interpolate(p: Point, q: Point, r?: Point): Point {
  if (!r) return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
  return [(p[0] + q[0] + r[0]) / 3, (p[1] + q[1] + r[1]) / 3, (p[2] + q[2] + r[2]) / 3];
}

/**
 * @param ctx - Same wearer, morphed rig and skin solids used to register this shirt.
 * @param points - Original fitted proxy corners (metres); updated in place in a narrow wrist band.
 * @param quads - The same original cuff quads later used to emit source triangles.
 *
 * Per-vertex fit alone misses straight textile triangles crossing the curved
 * wrist between otherwise clear corners, particularly with a coarse body.
 * Sample the actual emitted diagonals, centers and edge halfpoints; propagate
 * the worst local clearance demand to the owning corners. No axial extension,
 * coverage edits, UV changes, added geometry or second skinning pass.
 */
export function clearCuffs(
  ctx: WearableFitContext,
  points: Point[],
  quads: Uint16Array,
): void {
  const stature = ctx.body.target.stature / 1.74;
  const liningEase = 0.004 * stature;
  const room = 0.012 * stature;
  const stock = araBinding(ctx.body);
  const positions = ctx.body.sourceChart?.points;
  if (!positions) throw Error("Missing signed Ara source coordinates");
  for (const side of ["left", "right"] as const) {
    const sign = side === "left" ? 1 : -1;
    const wrist = ctx.body.anchors[side + "Hand"]?.at;
    const elbow = ctx.body.anchors[side + "Forearm"]?.at;
    if (!wrist || !elbow) throw Error("Missing source cuff landmarks");
    const origin = wrist;
    const axis = sub(elbow, origin);
    const length = dot(axis, axis);
    if (!(length > 0.01)) throw Error("Invalid cuff forearm");
    const candidates = new Map<number, { outward: Point; pad: number }>();

    /** @param p - Cloth vertex or in-triangle witness in native bind space. */
    function potential(p: Point): { outward: Point; pad: number } | undefined {
      // The explicit joint is not the cuff edge: as the hand or cloth
      // changes shape, a true edge can lie slightly distal of the datum.
      if (sign * p[0] < 0) return;
      const delta = sub(p, origin);
      const t = dot(delta, axis) / length;
      if (t <= -0.16 || t >= 0.38) return;
      const ortho: Point = [delta[0] - t * axis[0], delta[1] - t * axis[1], delta[2] - t * axis[2]];
      const radius = Math.hypot(...ortho);
      if (radius <= 0.008 * stature || radius > 0.068 * stature) return;
      return {
        outward: [ortho[0] / radius, ortho[1] / radius, ortho[2] / radius],
        pad: smooth(-0.16, -0.075, t) * (1 - smooth(0.17, 0.38, t)),
      };
    }

    const probes: { p: Point; corners: readonly number[] }[] = [];
    for (const [i, p] of points.entries()) {
      const c = potential(p);
      if (!c) continue;
      candidates.set(i, c);
      probes.push({ p, corners: [i] });
    }

    // Original quads can triangulate a crease across a shallow part of the
    // wrist. Probe their real diagonals rather than a surface reconstructed
    // from raster normals (which may point nearly sideways at an open cuff).
    const edges = new Set<string>();
    /** @param ids - The three source corner indices of one emitted triangle. */
    function inspect(ids: Lanes): void {
      const a = points[ids[0]], b = points[ids[1]], c = points[ids[2]];
      if (!a || !b || !c || !ids.some(i => candidates.has(i))) return;
      const center = interpolate(a, b, c);
      if (potential(center)) probes.push({ p: center, corners: ids });
      for (const [j,k] of [[0,1],[1,2],[0,2]] as const) {
        const min = Math.min(ids[j], ids[k]), max = Math.max(ids[j], ids[k]);
        const key = min + "/" + max;
        if (edges.has(key)) continue;
        edges.add(key);
        const p = points[min], q = points[max];
        if (!p || !q || (!candidates.has(min) && !candidates.has(max))) continue;
        const mid = interpolate(p, q);
        if (potential(mid)) probes.push({ p: mid, corners: [min,max] });
      }
    }
    for (let i = 0; i < quads.length; i += 4) {
      const a = quads[i], b = quads[i+1], c = quads[i+2], d = quads[i+3];
      if (a === undefined || b === undefined || c === undefined || d === undefined)
        throw Error("Incomplete source cuff quad");
      inspect([a,b,c]); inspect([a,c,d]);
    }

    // The visible wrist at Far can cut a subtly different silhouette,
    // even for the same actor. Fit a single garment against the worst
    // genuine contact at any level, not three camera-dependent copies.
    // Keep sections separate: merging the surfaces into one ray call
    // would accidentally take the nearest hit from the inner LOD.
    const probePoints = probes.map(row => row.p);
    const demand = new Map<number, number>();
    for (const level of [0, 1, 2] as const) {
      const shell = [side + "Forearm", side + "Hand"].map(part => ({
        positions, indices: stock.triangles(part, level),
      }));
      const measured = shaftSections(shell, origin, elbow, probePoints);
      for (const [i, probe] of probes.entries()) {
        const hit = measured[i];
        // Two finite skin intersections with the wrist axis are needed;
        // a miss on an exposed hand region must not inflate cloth.
        if (!hit || hit.depth + liningEase <= 0) continue;
        const expand = Math.min(room, hit.depth + liningEase);
        for (const vertex of probe.corners)
          demand.set(vertex, Math.max(demand.get(vertex) ?? 0, expand));
      }
    }
    for (const [vertex, amount] of demand) {
      const p = points[vertex], c = candidates.get(vertex);
      if (!p || !c) continue;
      const g = amount * c.pad, v = c.outward;
      points[vertex] = [p[0] + v[0] * g, p[1] + v[1] * g, p[2] + v[2] * g];
    }
  }
}
