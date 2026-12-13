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

// Original field frame, including rock beneath the lowest supported reach.
const bottom = -10.875;

/** @param source - Exact retained inclines between level turns.
 * @param spacing - Horizontal sample pitch in metres, dividing every
 * grade interval. @param elevation - Vertical sample pitch in metres.
 * @returns A single vertical translation for the entire field, in metres.
 * A shallow ramp landing exactly on a lattice vertex can create a stripe
 * of near-vertical triangles: the extractor deliberately moves endpoint
 * ties one fraction into the void. Moving the *sampling frame* before
 * extraction avoids treating those walls as usable floor.
 *
 * The four inclines have the same slope. Drop the level turns; the full
 * set of floor heights at sample columns is one arithmetic progression.
 * Fold that progression modulo one Y interval. The centre of its largest
 * empty arc maximises separation from the nearest level. Work in 1/4096 m
 * (an eighth-metre pitch times the extractor's 1/512 crossing resolution)
 * to keep the complete frame translation binary exact in both directions. */
function floorPhase(source: readonly Reach[], spacing: number, elevation: number): number {
  const units = 4096,
    period = elevation * units;
  const rows: number[] = [];
  for (const r of source) {
    // Reuse the same finite grade intervals as the solid field. Each flat
    // terminal shares its level with one of the sampled ramp endpoints.
    const steps = (r.end - r.margin) / spacing;
    for (let i = 0; i <= steps; i++) {
      const y = r.start[1] - r.fall * i * spacing;
      rows.push(Math.round((y - bottom) * units) % period);
    }
  }
  // Retain a well-separated old grid. Sixteen units (3.91 mm) exceed
  // two endpoint substeps on the largest admitted vertical interval.
  if (rows.every((h) => Math.min(h, period - h) >= 16)) return 0;
  rows.sort((a, b) => a - b);
  let largest = 0,
    shift = 0;
  for (let i = 0; i < rows.length; i++) {
    const a = Number(rows[i]),
      b = rows[i + 1] ?? Number(rows[0]) + period;
    const m = Math.floor((a + b) / 2) % period;
    const offset = m > period / 2 ? m - period : m;
    if (b - a > largest || (b - a === largest && Math.abs(offset) < Math.abs(shift))) {
      largest = b - a;
      shift = offset;
    }
  }
  return shift / units;
}

/** @param plan - Folded axis within the retained dry pad.
 * @param seed - Stable geology stream, independent of tessellation.
 * @param detail - Only this representation is sampled.
 * @param phased - Permit the single installation-owned sampling offset.
 * @returns A single open ring under the throat and the remaining inward
 * facing walls. Access is granted separately by the indexed readback. */
export function bore(
  plan: DescentRoute,
  seed: number,
  detail: 8 | 16 | 32,
  phased = false,
): VoidContour {
  const spacing = detail === 8 ? 0.75 : detail === 16 ? 0.5 : 0.375;
  // Radial detail costs mainly vertical crossing edges. Sample height
  // independently: a supported plane is reproduced by linear interpolation
  // even with a sparser Y lattice. The rock thickness test still decides
  // whether this approximation leaves the shelf or a passage too narrow.
  const elevation = detail === 8 ? 0.875 : detail === 16 ? 0.75 : 0.625;
  const source = runs(plan);
  const shift = phased ? floorPhase(source, spacing, elevation) : 0;
  const phase = 6.28 * noise(seed, 151, 8),
    tilt = 6.28 * noise(seed, 47, 511);
  const left = plan.side > 0 ? -3 : -plan.wing - 3;
  const boundary = traceVoidBoundary(
    {
      // Y is offset by an eighth to avoid placing a complete landing
      // exactly on a sample at each detail. The extra halo only shades it.
      origin: [left, bottom, -plan.back - 3],
      spacing: [spacing, elevation, spacing],
      cells: [(plan.wing + 6) / spacing, Math.ceil(10.5 / elevation), plan.back / spacing],
      sample(x, h0, z) {
        // Density, support and all three gradient axes use the exact same
        // frame. Do not move the recipe's floor or the grading envelope.
        const y = h0 + shift;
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
  // Return the field in the original owner frame before joining the rim.
  // A rigid translation leaves every sampled normal, index and attribute
  // intact; there is no projection of selected vertices onto a plane.
  if (shift) {
    const p = boundary.contour.positions;
    for (let i = 1; i < p.length; i += 3) p[i] = Number(p[i]) + shift;
  }
  return boundary.contour;
}
