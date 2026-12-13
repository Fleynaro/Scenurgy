import type { SitePlan } from "../../site/model";
import { mix, type SitePoint, type Stock } from "./stream";
import type { GroundSample } from "./terrain-surface";

/** One measured frame serves BOTH halves of a steep reach. In this right-handed
 * plan view, u runs downstream and v counts pitches along the left normal. */
export interface SpillReach {
  readonly x: number;
  readonly z: number;
  readonly dx: number;
  readonly dz: number;
  readonly pitch: number;
  readonly high: number;
  readonly drop: number;
  /** Relative freeboard on the two banks, bounded even when one abuts a cliff. */
  readonly bias: number;
}

/** @param p - Already measured survey, never raw noise or an example identifier.
 * @returns One sparse lookup by quad origin. Visit the actual routed lines
 * once, not every station per river. A free lip can only lie strictly within
 * a straight reach. Both half-channels must be available before either one
 * changes: folds, crossings, lake joins, corner turns and the signed rim
 * retain the ordinary hydrograph. No dry sample or clip contour moves. */
export function spillReaches(p: SitePlan): ReadonlyMap<number, SpillReach> {
  const result = new Map<number, SpillReach>();
  const n = p.size,
    pitch = p.cellSize;
  for (const line of p.rivers)
    for (let k = 1; k < line.length - 2; k++) {
      const prev = line[k - 1],
        a = line[k],
        b = line[k + 1],
        next = line[k + 2];
      if (!a || !b || !prev || !next) continue;
      const [x, z] = a,
        dx = b[0] - x,
        dz = b[1] - z;
      if (
        Math.abs(dx) + Math.abs(dz) !== 1 ||
        prev[0] !== x - dx ||
        prev[1] !== z - dz ||
        next[0] !== b[0] + dx ||
        next[1] !== b[1] + dz
      )
        continue;
      const loX = Math.min(x, b[0]),
        loZ = Math.min(z, b[1]);
      if (loX < 1 || loZ < 1 || Math.max(x, b[0]) >= n - 1 || Math.max(z, b[1]) >= n - 1) continue;
      const i = x + z * n,
        j = b[0] + b[1] * n;
      const up = p.tiles[i],
        down = p.tiles[j];
      if (
        !up?.water ||
        !down?.water ||
        up.road ||
        down.road ||
        up.bridge ||
        down.bridge ||
        up.excluded ||
        down.excluded
      )
        continue;
      // The free grade is capped at 0.16. Match the existing optical lip
      // test at 0.20 rather than introducing a second source of hydraulic head.
      const drop = up.y - down.y;
      if (drop <= 0.2 * pitch) continue;
      const bank = (side: number) => {
        const offset = side * (dx * n - dz),
          l = p.tiles[i + offset],
          r = p.tiles[j + offset];
        if (
          !l ||
          !r ||
          l.water ||
          r.water ||
          l.road ||
          r.road ||
          l.bridge ||
          r.bridge ||
          l.excluded ||
          r.excluded
        )
          return;
        return (l.y + r.y - up.y - down.y) / 2;
      };
      const left = bank(1),
        right = bank(-1);
      if (left === undefined || right === undefined) continue;
      const flow = {
        x: (x + 0.5 - n / 2) * pitch,
        z: (z + 0.5 - n / 2) * pitch,
        dx,
        dz,
        pitch,
        high: up.y,
        drop,
        bias: Math.tanh((left - right) / pitch),
      };
      const origin = loX + loZ * n;
      result.set(origin, flow);
      result.set(origin - (dx ? n : 1), flow);
    }
  return result;
}

interface Knot {
  readonly pos: SitePoint;
  readonly field: number;
  readonly tint: number;
}
interface Surface {
  readonly pos: SitePoint;
  readonly normal: SitePoint;
  readonly tint: number;
}

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (t: number) => t * t * (3 - 2 * t);

/** @param f - Directed bedrock step. @param p - One point on the original
 * clipped wet sheet. @returns One displaced optical corner. Accuracy at
 * both banks is structural: XZ never changes, the zero set has zero gain
 * and the two surveyed end sections are copied literally. */
function current(f: SpillReach, p: Knot): Surface {
  const [x, y, z] = p.pos;
  const u = ((x - f.x) * f.dx + (z - f.z) * f.dz) / f.pitch;
  const v = ((z - f.z) * f.dx - (x - f.x) * f.dz) / f.pitch;
  if (u <= 1e-10 || u >= 1 - 1e-10 || p.field === 0)
    return { pos: p.pos, normal: [0, 1, 0], tint: p.tint };
  // A deeper fall accelerates through a shorter reach. Lateral lobes set
  // back the sill under adjacent lanes of water. Their wavelengths depend
  // on grade and the phase shifts with relative bank elevation. The centre
  // is bounded within 0.5 ± 0.14, width <= 0.68, so even extreme profiles
  // leave flat, exactly matching section joins on either end of the reach.
  const grade = f.drop / f.pitch,
    tension = grade / (1 + grade);
  const width = 0.68 - 0.12 * tension;
  const w = 10 + 7 * tension,
    phase = w * v + f.bias;
  const offset = 0.075 * Math.sin(phase) + 0.037 * Math.sin(2.23 * phase) + 0.025 * f.bias;
  const derivative = w * (0.075 * Math.cos(phase) + 0.037 * 2.23 * Math.cos(2.23 * phase));
  const t = clamp(0.5 + (u - 0.5 - offset) / width);
  const gain = smooth(clamp(-p.field * 3.6));
  // A pair of overlapping drops spends the same head, with a shallow
  // shoulder between them. The left and right shelves take different
  // fractions, so neither the crest nor the aerated shoulder is a bar
  // across the full channel. Both functions are monotone with flat ends.
  const plunge = clamp(t / 0.61),
    run = clamp((t - 0.39) / 0.61);
  const first = smooth(plunge),
    last = smooth(run);
  const share = 0.56 + 0.21 * Math.sin(0.81 * phase + tension);
  const shareRate = 0.21 * 0.81 * w * Math.cos(0.81 * phase + tension);
  const head = f.high - f.drop * (share * first + (1 - share) * last);
  const speed =
    (6 * (share * plunge * (1 - plunge) + (1 - share) * run * (1 - run))) / (0.61 * width);
  const slope = grade * speed * gain,
    drift = grade * gain * shareRate * (first - last) - slope * derivative;
  // In the free stream use the analytic tangent plane. Flat reaches and
  // the zero-height displacement at the shoreline blend back to +Y. This
  // is shading only: optics below resolve the exact deformed triangles.
  const a = slope * f.dx - drift * f.dz,
    b = slope * f.dz + drift * f.dx;
  const length = Math.hypot(1, a, b);
  const air = 0.6 + 0.22 * Math.sin(2.1 * phase + t * 3) + 0.16 * Math.cos(4.5 * phase - t * 5);
  const bubbles = clamp(speed * 0.37) * air;
  const impact = clamp(1 - 6 * Math.abs(t - 0.85));
  return {
    pos: [x, y + (head - y) * gain, z],
    normal: [a / length, 1 / length, b / length],
    tint: mix(p.tint, 0xd2ebe7, clamp(gain * (bubbles + impact * 0.58))),
  };
}

/** @param s - Survey writer. @param f - Directed, joint-validated step.
 * @param nodes - Wet side of one already clipped polygon (three or four
 * corners). Refine shared edges by a symmetric endpoint rule. Bank edges
 * and inlet/outlet sections remain unsplit, preserving their neighbour's
 * exact topology. Short edges are never bisected into numerical slivers.
 * Two passes bound one input triangle to 16 facets at either detail. */
export function spillSheet(s: Stock, f: SpillReach, nodes: readonly GroundSample[]): void {
  const cache = new Map<Knot, Surface>();
  const draw = (p: Knot) => {
    let sample = cache.get(p);
    if (!sample) {
      sample = current(f, p);
      cache.set(p, sample);
    }
    return sample;
  };
  const u = (p: Knot) => ((p.pos[0] - f.x) * f.dx + (p.pos[2] - f.z) * f.dz) / f.pitch;
  const split = (a: Knot, b: Knot): Knot | undefined => {
    if (
      (a.field === 0 && b.field === 0) ||
      Math.max(u(a), u(b)) < 1e-10 ||
      Math.min(u(a), u(b)) > 1 - 1e-10
    )
      return;
    if (Math.hypot(a.pos[0] - b.pos[0], a.pos[2] - b.pos[2]) < 0.055 * f.pitch) return;
    return {
      pos: [(a.pos[0] + b.pos[0]) / 2, (a.pos[1] + b.pos[1]) / 2, (a.pos[2] + b.pos[2]) / 2],
      field: (a.field + b.field) / 2,
      tint: mix(a.tint, b.tint, 0.5),
    };
  };
  // First reduce partial splits to the same cyclic orientation so that
  // every child triangle retains the parent winding. Three split edges
  // give the usual midpoint refinement, one/two need only two/three faces.
  const refine = (a: Knot, b: Knot, c: Knot, depth: number): void => {
    if (depth) {
      const ab = split(a, b),
        bc = split(b, c),
        ca = split(c, a);
      if (ab && bc && ca) {
        refine(a, ab, ca, depth - 1);
        refine(ab, b, bc, depth - 1);
        refine(ca, bc, c, depth - 1);
        refine(ab, bc, ca, depth - 1);
        return;
      }
      const bisect = (x: Knot, y: Knot, z: Knot, xy: Knot, yz?: Knot) => {
        refine(x, xy, z, depth - 1);
        if (yz) {
          refine(xy, y, yz, depth - 1);
          refine(xy, yz, z, depth - 1);
        } else refine(xy, y, z, depth - 1);
      };
      if (ab && !ca) {
        bisect(a, b, c, ab, bc);
        return;
      }
      if (bc && !ab) {
        bisect(b, c, a, bc, ca);
        return;
      }
      if (ca && !bc) {
        bisect(c, a, b, ca, ab);
        return;
      }
    }
    const points = [draw(a), draw(b), draw(c)];
    const cascade = points.some(({ pos }, i) => {
      const q = points[(i + 1) % 3]?.pos;
      return q && Math.abs(q[1] - pos[1]) > Math.hypot(q[0] - pos[0], q[2] - pos[2]);
    });
    s.mesh.face(
      null,
      cascade ? "cascade" : a.field === 0 || b.field === 0 || c.field === 0 ? "shallows" : "water",
      "water",
      0,
      points.map((p) => p.pos),
      points.map((p) => p.normal),
      points.map((p) => p.tint),
    );
  };
  const corners = nodes.map((p) => ({
    pos: p.pos,
    field: p.field,
    tint: mix(0x638079, p.water ?? 0x337f84, smooth(clamp(-p.field))),
  }));
  const first = corners[0];
  if (!first) return;
  for (let i = 2; i < corners.length; i++) {
    const b = corners[i - 1],
      c = corners[i];
    if (b && c) refine(first, b, c, 2);
  }
}
