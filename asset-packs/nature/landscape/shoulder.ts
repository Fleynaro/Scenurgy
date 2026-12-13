import { ramp } from "./climate";
import { hillsideLimits, hillsideCrown } from "./hillside";

/** @param height - Open-grown leader in metres.
 * @param pressure - Largest rise in the open-grown reservation.
 * @param base - Basal height as a fraction of the unfitted leader.
 * @param droop - Fraction of branch length lost to sag.
 * @param lift - Fraction of available height used by the tips.
 * @returns More horizontal room and a lower branching point on the free
 * side. If even the tightest tree could reach the service ceiling, start
 * from the 1.10 escape profile. There the directional response can raise
 * uphill vertices but never lower or move them horizontally. */
export function sideGrowth(
  height: number,
  pressure: number,
  base: number,
  droop: number,
  lift: number,
) {
  const prior = hillsideCrown(height, pressure, base, droop, lift);
  if (!pressure) return prior;
  const extreme = ramp(0.8, 1, (pressure * hillsideLimits.width) / (0.72 * hillsideLimits.leader));
  if (extreme === 1) return prior;
  const grow = ramp(0.02, 0.45, pressure / height);
  const blend = (x: number, y: number) => x + (y - x) * extreme;
  const step = (x: number, y: number) => Math.round(100 * blend(x, y)) / 100;
  const leader = Math.max(height, Math.min(hillsideLimits.leader, pressure * 1.04));
  return {
    // The longest hanging spray spans about a fifth of an unfitted leader.
    // Reserve its skirt even on a gentle slope; the root collar cannot rise.
    crownBase: step(Math.max(base, 0.235 * ramp(0, 0.026, pressure / height)), prior.crownBase),
    lift: step(lift + (1 - lift) * grow * 0.19, prior.lift),
    droop: step(droop * (1 - 0.58 * grow), prior.droop),
    width: blend(
      Math.max(hillsideLimits.width, Math.min(1, (0.76 * leader) / pressure)),
      prior.width,
    ),
    height: blend(leader, prior.height),
  };
}

/** The stem is offset (x,z) metres from the station. 'above' is that
 * station's height minus the collar height. Edges are the row-major
 * 3x3 endpoint rises above the station divided by half a pitch. */
export interface CrownSector {
  readonly x: number;
  readonly z: number;
  readonly above: number;
  readonly gain: number;
  readonly edges: readonly number[];
}

type Lift = { height: number; xx: number; yy: number; zz: number };

/** @param sector - Dry fan measured before choosing the LOD.
 * @param dx - X offset from the collar after yaw. @param dz - Corresponding Z offset.
 * @param y - Open branch height above the root. @param height - Bounded leader height.
 * @param out - Optional scratch owned by one synchronous tree walk. A
 * successful call replaces the previous values; never share this object
 * with submitted geometry. A flat vertex returns no displacement.
 * @returns Final height and the second row of its local Jacobian.
 * The other two rows are identity. Each incident plane uses the axis
 * endpoint and its adjacent diagonal, not bilinear interpolation. */
export function shoulderLift(
  sector: CrownSector,
  dx: number,
  dz: number,
  y: number,
  height: number,
  out?: Lift,
) {
  if (y <= 0) return;
  const x = sector.x + dx,
    z = sector.z + dz;
  const i = x < 0 ? 0 : 2,
    j = z < 0 ? 0 : 6;
  const gx = Number(sector.edges[3 + i]),
    gz = Number(sector.edges[j + 1]),
    corner = Number(sector.edges[i + j]);
  const alongX = Math.abs(x) >= Math.abs(z);
  const sx = (x < 0 ? -1 : 1) * (alongX ? gx : corner - gz),
    sz = (z < 0 ? -1 : 1) * (alongX ? corner - gx : gz);
  const rise = sector.above + sx * x + sz * z;
  if (rise <= 0) return;
  // Compress the free vertical interval at an uphill tip instead of moving
  // the whole whorl. The ceiling leaves at least nine percent thickness.
  const gain = 1.06 * sector.gain;
  const level = (gain * rise) / height,
    roof = Math.min(0.91, level);
  const free = height - y;
  // Anchor the root ring and grow smoothly to the full pressure response
  // above five percent of the leader. Every shared endpoint uses one map.
  const q = Math.min(1, y / (0.05 * height));
  const w = q * q * (3 - 2 * q),
    d = (6 * q * (1 - q)) / (0.05 * height);
  const arc = ((level >= 0.91 ? 0 : gain) * free * w) / height;
  const result = out ?? { height: 0, xx: 0, yy: 0, zz: 0 };
  result.height = y + free * roof * w;
  result.xx = sx * arc;
  result.yy = 1 + roof * (free * d - w);
  result.zz = sz * arc;
  return result;
}
