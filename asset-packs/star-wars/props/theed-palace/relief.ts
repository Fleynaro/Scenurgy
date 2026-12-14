import type { Vec3 } from "@scenurgy/contracts";
import { curve, type Profile, type Station } from "./profiles";

/**
 * @param stations - Monotone heights and elliptical radii with optional XZ
 * offsets. The lower half of a wall lamp deliberately runs the other way.
 * @param steps - Number of subintervals along each original lathe interval.
 * @returns All authored sections plus monotone cubic interpolation between
 * them. Do not overshoot at a flared lip, or pinch the side of a concavity.
 * Use one-sided gradients at the two ends and a limited harmonic mean at
 * interior stations. Compute slopes in axial space: equal steps in the
 * control list can represent a broad foot and a very narrow moulding.
 */
export function fair(stations: readonly Station[], steps: number): Station[] {
  const key = (i: number): Station => {
    const s = stations[i];
    if (!s) throw RangeError("Missing axial key");
    return s;
  };
  const out: Station[] = [];
  for (let i = 0; i + 1 < stations.length; i++) {
    const a = key(i),
      b = key(i + 1),
      dy = b[0] - a[0];
    if (!dy) throw RangeError("Duplicate axial key");
    out.push(a);
    for (let j = 1; j < steps; j++) {
      const t = j / steps,
        s = 1 - t;
      const at = (channel: number) => {
        const value = (k: number) => key(k)[channel] ?? 0;
        const slope = (k: number) => (value(k + 1) - value(k)) / (key(k + 1)[0] - key(k)[0]);
        const tangent = (k: number) => {
          if (k === 0) return slope(0);
          if (k === stations.length - 1) return slope(k - 1);
          const left = slope(k - 1),
            right = slope(k);
          return left * right <= 0 ? 0 : (2 * left * right) / (left + right);
        };
        // Two position and two tangent basis functions of cubic Hermite.
        return (
          value(i) * s * s * (1 + 2 * t) +
          value(i + 1) * t * t * (1 + 2 * s) +
          dy * s * t * (s * tangent(i) - t * tangent(i + 1))
        );
      };
      out.push([a[0] + dy * t, at(1), at(2), at(3), at(4)]);
    }
  }
  out.push(key(stations.length - 1));
  return out;
}

/**
 * @param a - Horizontal half-span. @param b - Vertical half-span.
 * @param bevel - Radius of a rolled corner in the section plane.
 * @param steps - Quarter-circle sampling. @param place - Lift to the
 * normalized frame of the furniture. @returns A convex closed contour
 * without duplicated endpoints. Straight sides preserve the original box
 * dimensions, while the curved corners give the velvet a rolled edge.
 */
function contour(
  a: number,
  b: number,
  bevel: number,
  steps: number,
  place: (u: number, v: number) => Vec3,
) {
  const r = Math.min(bevel, 0.95 * a, 0.95 * b);
  return [0, 1, 2, 3].flatMap((q) =>
    curve(steps, (t) => {
      const angle = ((q + t) * Math.PI) / 2;
      return place(
        (q === 0 || q === 3 ? 1 : -1) * (a - r) + r * Math.cos(angle),
        (q < 2 ? 1 : -1) * (b - r) + r * Math.sin(angle),
      );
    }),
  );
}

/** @param face - Normal axis: Z for the chair back, Y for the seat top.
 * @param x - Horizontal centre. @param y - Vertical or fore/aft centre.
 * @param width - Full local width. @param length - Full local span.
 * @param back - Backing plane. @param front - Top plane of the cushion.
 * @param radius - Rolled corner size. @param steps - Relief tier.
 * @returns A closed pad with a rounded return between side and face.
 * Put the roll inside the existing slab so mounting and seat heights
 * survive a quality change. Winding follows the actual section centre.
 */
export function pad(
  face: "front" | "top",
  x: number,
  y: number,
  width: number,
  length: number,
  back: number,
  front: number,
  radius: number,
  steps: number,
): Profile {
  const roll = Math.min(radius * 0.67, Math.abs(front - back) * 0.39);
  return {
    bend: true,
    round: true,
    rows: curve(steps * 2 + 1, (t) => {
      const a = (t - 0.5) * Math.PI;
      const inset = roll * (1 - Math.cos(a));
      const along = (a < 0 ? back + roll : front - roll) + roll * Math.sin(a);
      return contour(width / 2 - inset, length / 2 - inset, radius - inset, steps, (u, v) =>
        face === "front" ? [x + u, y + v, along] : [x + u, along, y + v],
      );
    }),
  };
}

/** @param h - Arch spring height, in fractions of the total.
 * @param rx - Horizontal radius. @param ry - Vertical radius.
 * @param span - Angular interval in radians, excluding the actual seam.
 * @param inner - Opening as fraction of outer radius. @param steps - Tier.
 * @returns One upholstered petal with a rounded radial/depth profile and a
 * shallow bulge in the centre. Keep the exterior radius at the stone reveal;
 * a full torus or a circular cap would intrude into the seam on narrow fans.
 */
export function fan(
  h: number,
  rx: number,
  ry: number,
  span: readonly [number, number],
  inner: number,
  steps: number,
): Profile {
  const radius = (1 - inner) / 2;
  return {
    bend: true,
    round: true,
    rows: curve(steps * 3, (t) => {
      const theta = span[0] + t * (span[1] - span[0]);
      const loft = 0.008 * Math.sin(t * Math.PI);
      return contour(radius, 0.0585, 0.028, steps, (u, v) => {
        const ratio = 1 - radius + u;
        return [
          rx * ratio * Math.cos(theta),
          h + ry * ratio * Math.sin(theta),
          -0.1215 + v + ((v + 0.0585) / 0.117) * loft,
        ];
      });
    }),
  };
}

/** @param profile - Turned stock. @param centreZ - Lathe origin in depth.
 * @param strength - Inward fluting depth as a fraction of the local radius.
 * @param envelope - Weight of the reed at each height.
 * @returns Eight shallow concave channels. Cardinal meridians stay exactly
 * on the authored envelope; never grow into the surrounding support or trim. */
export function reeded(
  profile: Profile,
  centreZ: number,
  strength: number,
  envelope: (y: number) => number,
): Profile {
  return {
    ...profile,
    rows: profile.rows.map((row) =>
      row.map(([x, y, z], i): Vec3 => {
        const scale = 1 - strength * envelope(y) * Math.sin((8 * Math.PI * i) / row.length) ** 2;
        return [x * scale, y, centreZ + (z - centreZ) * scale];
      }),
    ),
  };
}
