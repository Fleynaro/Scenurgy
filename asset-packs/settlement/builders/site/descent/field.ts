import { traceVoidBoundary, type VoidContour } from "@scenurgy/nature-pack";
import { noise, type SitePoint } from "../stream";
import type { DescentRoute } from "./route";

/** A finite run of supported air. Its floor is the same plane over
 * the strip; neither its geological variation nor its gradient is
 * obtained from a visual normal texture. */
interface Reach {
  readonly start: SitePoint;
  readonly ux: number;
  readonly uz: number;
  readonly length: number;
  readonly margin: number;
  readonly fall: number;
  readonly end: number;
}

/** @param plan - Selected full route, not a new chamber graph.
 * @returns Individual descending runs. Preserve the complete flat upper
 * ledge through to the first slope. The flattened turn regions carry
 * the same elevation on either side; no step is hidden at their union. */
function runs(plan: DescentRoute): Reach[] {
  const out: Reach[] = [];
  for (let k = 0; k < 4; k++) {
    const i = 1 + 3 * k;
    const a = plan.route[k === 0 ? 0 : i],
      b = plan.route[i + 3];
    if (!a || !b) throw Error("Unterminated rock run");
    const dx = b[0] - a[0],
      dz = b[2] - a[2],
      length = Math.hypot(dx, dz);
    const margin = k === 0 ? 4.5 : 1.5;
    out.push({
      start: a,
      ux: dx / length,
      uz: dz / length,
      length,
      margin,
      fall: (a[1] - b[1]) / (length - margin - 1.5),
      end: length - 1.5,
    });
  }
  return out;
}

/** @param plan - Folded axis within the retained dry pad.
 * @param seed - Stable geology stream, independent of tessellation.
 * @param detail - Only this representation is sampled.
 * @returns A single open ring under the throat and the remaining inward
 * facing walls. Access is granted separately by the indexed readback. */
export function bore(plan: DescentRoute, seed: number, detail: 8 | 16 | 32): VoidContour {
  const spacing = detail === 8 ? 0.75 : detail === 16 ? 0.5 : 0.375;
  // Radial detail costs mainly vertical crossing edges. Sample height
  // independently: a supported plane is reproduced by linear interpolation
  // even with a sparser Y lattice. The rock thickness test still decides
  // whether this approximation leaves the shelf or a passage too narrow.
  const elevation = detail === 8 ? 0.875 : detail === 16 ? 0.75 : 0.625;
  const source = runs(plan);
  const phase = 6.28 * noise(seed, 151, 8),
    tilt = 6.28 * noise(seed, 47, 511);
  const left = plan.side > 0 ? -3 : -plan.wing - 3;
  const boundary = traceVoidBoundary(
    {
      // Y is offset by an eighth to avoid placing a complete landing
      // exactly on a sample at each detail. The extra halo only shades it.
      origin: [left, -10.875, -plan.back - 3],
      spacing: [spacing, elevation, spacing],
      cells: [(plan.wing + 6) / spacing, Math.ceil(10.5 / elevation), plan.back / spacing],
      sample(x, y, z) {
        let value = 10,
          support = -10;
        // Bedding is in metres. Large asymmetric folds move the actual
        // ribs and crown. Smaller joints weather them less than the reserve
        // above the central support tube. Do not warp the walking floor.
        const fold = Math.sin(0.71 * x + 0.36 * z + 0.41 * y + phase);
        const vein = Math.sin(0.39 * x - 1.32 * z + 2.3 * y + tilt);
        const arch = Math.cos(1.37 * x + 0.55 * z + 0.22 * y + tilt);
        const crack = Math.sin(2.11 * x + 0.74 * z + 2.7 * y + phase);
        const width = 1.93 + 0.18 * fold + 0.11 * arch + 0.06 * crack;
        const shoulder = 0.99 + 0.08 * fold - 0.11 * vein;
        const vault = 1.64 + 0.12 * arch + 0.08 * crack;
        for (const r of source) {
          const dx = x - r.start[0],
            dz = z - r.start[2];
          const u = dx * r.ux + dz * r.uz;
          const v = dz * r.ux - dx * r.uz;
          if (u < -2.25 || u > r.length + 2.25 || Math.abs(v) > 3) continue;
          const h = y - r.start[1] + r.fall * Math.max(0, Math.min(u, r.end) - r.margin);
          const lateral = (v + 0.19 * fold + 0.11 * vein) / width;
          const vertical = (h - shoulder) / vault;
          const taper = Math.max(0, -u, u - r.length) / 1.5;
          const rock = 3.4 * (lateral * lateral + vertical * vertical + taper * taper - 1);
          // Negative means air. Intersect each passage with its support
          // half-space before taking the union, never after: a lower gallery
          // can pass beneath the upper floor with real rock between them.
          // Reserve the walking strip in the *unclipped* void too. Testing
          // only points above ground lets a round side wall below the sole
          // steepen a lower lattice endpoint and move the computed crossing
          // upwards. At least 1.10 m covers both shoulders and the adjacent
          // coarse lattice column; 3.5 times 0.35 m covers a full Y interval
          // plus the grade over that column. The upper bound stays below
          // the natural central crown. No surface is projected after meshing.
          const inner =
            3.5 * Math.max(Math.abs(v) - 1.1, Math.max(0, -u, u - r.length) - 1.1, h - 2.14);
          value = Math.min(value, Math.max(Math.min(rock, inner), -h));
          // A lateral bulge of the *next* run can be wider than the
          // turn landing. Preserve the supporting rock of every ramp
          // immediately upstream, even under that adjacent air volume.
          // Clamp only across the protected 1.10 m walking half-strip
          // and the thin slab below this floor. The lower room must
          // remain open where the first and last centre lines cross.
          const guard = 3.5 * Math.min(1.1 - Math.abs(v), u + 1.1, r.length - u + 1.1, h + 1.35);
          support = Math.max(support, Math.min(-h, guard));
        }
        return Math.max(value, support);
      },
    },
    { maxFaces: detail === 8 ? 8192 : detail === 16 ? 16384 : 32768 },
  );
  if (boundary.kind !== "Built") throw Error("Rock lattice: " + boundary.reason);
  return boundary.contour;
}
