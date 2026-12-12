import type { Vec3 } from "@scenurgy/contracts";

export type LiteralRim = readonly [Vec3, Vec3, Vec3];
export interface LiteralMouth {
  readonly geometry: LiteralRim;
  readonly collision: LiteralRim;
}
export type LiteralSeam =
  | { readonly kind: "Verified"; readonly widthMetres: number }
  | {
      readonly kind: "Rejected";
      readonly reason: "Profile" | "Scope" | "Gap";
      readonly stream?: "geometry" | "collision";
    };

type Axis = 0 | 2;
type Limit = readonly [number, number];

/** @param rim - Three independently observed vertices in one *shared* frame.
 * @param along - Road axis that should be constant on an ordinary cardinal rim.
 * @returns The actual span of a level non-retracing rim, not its nominal width.
 * @remarks Inexact transforms, turns and cambered or angled rims require a different
 * adapter; they must not be replaced with a rounded line. */
function span(rim: LiteralRim, along: Axis) {
  const [left, middle, right] = rim;
  if (!rim.every((point) => point.every((v) => Number.isFinite(v) && Math.abs(v) <= 64))) return;
  if (
    left[along] !== middle[along] ||
    right[along] !== middle[along] ||
    left[1] !== middle[1] ||
    right[1] !== middle[1]
  )
    return;
  const across = along === 0 ? 2 : 0;
  const limits: Limit = [
    Math.min(left[across], right[across]),
    Math.max(left[across], right[across]),
  ];
  if (!(limits[0] < middle[across] && middle[across] < limits[1])) return;
  return { station: middle[along], height: middle[1], axis: middle[across], limits };
}

// Exact binary64 coordinate in units of 2^-1074. Direct subtraction can round a
// one-ULP shoulder loss back to the requested width. Input bounds precede decoding.
const bits = new DataView(new ArrayBuffer(8));
const fraction = (1n << 52n) - 1n;
function ticks(n: number): bigint {
  bits.setFloat64(0, n);
  const word = bits.getBigUint64(0);
  const exp = Number((word >> 52n) & 2047n);
  const mantissa = word & fraction;
  const scaled = exp === 0 ? mantissa : (mantissa | (1n << 52n)) << BigInt(exp - 1);
  return word >> 63n ? -scaled : scaled;
}

/**
 * Accept a narrower literal sleeve on a measured old rim. A sibling shoulder
 * does not need the same nominal width or dyadic coordinate as the new deck,
 * but the complete proposed rim must lie on its exact shared support, at the
 * same eye-independent station and height. Compare raw loaded geometry and
 * native streams separately, never inferred from the renderer or paint flag.
 *
 * This is a bounded geometric check, not evidence the whole route works or a
 * right to attach to an occupied edge. The caller must authenticate both
 * mouths and provide precisely the same local reference frame.
 */
export function verifyLiteralRoadSeam(
  old: LiteralMouth,
  next: LiteralMouth,
  along: Axis,
  minWidth: number,
): LiteralSeam {
  if (![0, 2].includes(along) || !Number.isFinite(minWidth) || minWidth <= 0 || minWidth > 16)
    return { kind: "Rejected", reason: "Profile" };
  let displayed: ReturnType<typeof span>;
  const minimum = ticks(minWidth);
  let width = Infinity;
  for (const stream of ["geometry", "collision"] as const) {
    const from = span(old[stream], along),
      to = span(next[stream], along);
    if (
      !from ||
      !to ||
      from.station !== to.station ||
      from.height !== to.height ||
      from.axis !== to.axis
    )
      return { kind: "Rejected", reason: "Scope", stream };
    if (
      displayed &&
      (displayed.station !== to.station ||
        displayed.height !== to.height ||
        displayed.axis !== to.axis ||
        displayed.limits[0] !== to.limits[0] ||
        displayed.limits[1] !== to.limits[1])
    )
      return { kind: "Rejected", reason: "Scope", stream };
    displayed = to;
    const inside: Limit = [
      Math.max(from.limits[0], to.limits[0]),
      Math.min(from.limits[1], to.limits[1]),
    ];
    if (
      inside[0] !== to.limits[0] ||
      inside[1] !== to.limits[1] ||
      ticks(inside[1]) - ticks(inside[0]) < minimum
    )
      return { kind: "Rejected", reason: "Gap", stream };
    width = Math.min(width, inside[1] - inside[0]);
  }
  return { kind: "Verified", widthMetres: width };
}
