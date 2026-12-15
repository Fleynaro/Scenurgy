import type { XZ } from "../contracts";
import type { Knot } from "./fields";

/** Fractions of the intertidal profile. The remainder is sediment.
 * Neither channel changes ownership of a single wet or dry point. */
export type Bank = Readonly<{ rock: number; marsh: number }>;
type Survey = Pick<Knot, "sea" | "forest" | "mountain">;
const step = 24;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
function ramp(value: number, lower: number, upper: number) {
  const u = Math.min(1, Math.max(0, (value - lower) / (upper - lower)));
  return u * u * (3 - 2 * u);
}

/** Sheltered channels, exposed headlands and mountainous coasts should not
 * all inherit kilometre-long uniform sand ribbons. Resolve a small metric
 * stencil once per 24 m patch, then share it between land pigment, dry
 * relief and the whole family of access/activity queries. The source is
 * the analytic sea survey: no camera, ownership, page order or recursion.
 */
export class Littoral {
  private readonly cells = new Map<number, Bank>();
  constructor(private readonly survey: (p: XZ) => Survey) {}

  private measure(i: number, j: number): Bank {
    const key = (i + 65536) * 131072 + j + 65536;
    const hit = this.cells.get(key);
    if (hit) return hit;
    const x = i * step,
      z = j * step;
    const signed = (dx: number, dz: number) =>
      this.survey({ x: x + dx, z: z + dz }).sea;
    const sample = this.survey({ x, z });
    // The displacement of the nearest signed contour approximates an
    // onshore normal. A pinched channel has no room for a surf beach.
    const dx = signed(8, 0) - signed(-8, 0);
    const dz = signed(0, 8) - signed(0, -8);
    const length = Math.hypot(dx, dz);
    const u = length > 0.01 ? dx / length : 0,
      v = length > 0.01 ? dz / length : 0;
    const at = (side: number, depth: number) =>
      signed(
        u * (depth - sample.sea) - v * side,
        v * (depth - sample.sea) + u * side,
      );
    // Two flank probes measure protrusion, not coastline point spacing.
    // Open water off the face favours a mobile sand bench. A constricted
    // fetch or an opposing shore favours sediment traps and salt vegetation.
    const span = (r: number) => -(at(r, 0) + at(-r, 0)) * 0.5;
    // Combine local and bay-scale curvature. A long headland may have a
    // flat face: the shoulders of the cape, not just its tip, face surf.
    const point = Math.max(ramp(span(54), 2.5, 12), ramp(span(103), 10, 32));
    // Finite fetch along three rays. A ray ending back out at sea after
    // crossing another island is still obstructed at the nearer station.
    const fetch = (side: number) =>
      Math.min(
        ramp(-at(side * 0.5, -76), 13, 52),
        ramp(-at(side, -154), 18, 75),
      );
    const open = 0.5 * fetch(0) + 0.25 * (fetch(83) + fetch(-83));
    const high = 1 - ramp(sample.mountain, 0, 59);
    const wooded = 1 - ramp(sample.forest, 0, 38);
    const headland = Math.max(high, point * (0.27 + 0.73 * open));
    const sheltered = Math.max(
      1 - ramp(open, 0.19, 0.86),
      wooded * 0.92,
      length < 2 ? 1 : 0,
    );
    const cell = { rock: headland, marsh: (1 - headland) * sheltered };
    this.cells.set(key, cell);
    return cell;
  }

  /** @param p - World address. @returns Continuous headland and quiet-water
   * weights even where an authored segment bends or is split into strokes. */
  at(p: XZ): Bank {
    const i = Math.floor(p.x / step),
      j = Math.floor(p.z / step);
    const tx = p.x / step - i,
      tz = p.z / step - j;
    const a = this.measure(i, j),
      b = this.measure(i + 1, j),
      c = this.measure(i, j + 1),
      d = this.measure(i + 1, j + 1);
    const read = (k: keyof Bank) =>
      mix(mix(a[k], b[k], tx), mix(c[k], d[k], tx), tz);
    return { rock: read("rock"), marsh: read("marsh") };
  }
}
