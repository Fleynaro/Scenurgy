import { exactDecimal } from "../values/decimal";
import type { SparseField, Vec2 } from "./shape";

/** Explicit target in the normalized field's own XZ frame, in canonical metres. No implicit
 * transformation, centre substitution, polygon rasterization or context lookup occurs here. */
export type SparseFieldGeometry =
  | { readonly kind: "point"; readonly position: Vec2 }
  | { readonly kind: "rectangle"; readonly min: Vec2; readonly max: Vec2 };

/** Host may lower the supported cell count, never authorize an unbounded sparse read. */
export interface SparseFieldReadOptions {
  readonly maxCells?: number;
  readonly signal?: AbortSignal;
}

/** Sample values retain the channel's canonical unit. A caller may compare these extrema with
 * its own authorized policy; this helper does not turn a preference into a hard constraint. */
export type SparseFieldRead =
  | {
      readonly kind: "Complete";
      readonly min: number;
      readonly max: number;
      readonly cells: number;
    }
  | {
      readonly kind: "Unknown";
      readonly reason: "OutsideBounds" | "MissingSample" | "InvalidField" | "InvalidGeometry";
    }
  | { readonly kind: "BudgetExceeded" }
  | { readonly kind: "Cancelled" };

const maxFieldReadCells = 65_536;
const stopped = { kind: "Cancelled" } as const;

/** Signed decimal integer × 10^exponent. Binary64 input is bounded to at most a few dozen source
 * characters and a power near ±324; no caller-controlled arbitrary exponent expansion occurs. */
interface DecimalTicks {
  readonly signed: bigint;
  readonly exponent: number;
}

/** @param metres - Already admitted finite metres, never raw director text.
 * @returns The exact decimal represented by the gateway's canonical round-trip spelling. */
function ticks(metres: number): DecimalTicks {
  const d = exactDecimal(String(metres), "/field/read");
  return { signed: (d.negative ? -1n : 1n) * BigInt(d.digits), exponent: d.exponent };
}

/** @param coordinate - Admitted coordinate on one axis.
 * @param origin - Cell zero's lower face on that axis. @param size - Positive cell width.
 * @param exclusiveUpper - An upper rectangle face should include only cells with positive overlap.
 * @returns Exact floor((x-o)/c) for points/lower faces, or ceil((x-o)/c)-1 for upper faces.
 * BigInt division rounds toward zero: negative noninteger quotients require a floor correction.
 * Computing the ratio in binary64 instead could move an exact decimal face into the wrong cell. */
function cell(
  coordinate: number,
  origin: DecimalTicks,
  size: DecimalTicks,
  exclusiveUpper: boolean,
): bigint {
  const x = ticks(coordinate),
    common = Math.min(x.exponent, origin.exponent, size.exponent);
  const scale = (d: DecimalTicks): bigint => d.signed * 10n ** BigInt(d.exponent - common);
  const numerator = scale(x) - scale(origin),
    denominator = scale(size);
  const quotient = numerator / denominator,
    remainder = numerator % denominator;
  const floor = remainder < 0n ? quotient - 1n : quotient;
  return exclusiveUpper && remainder === 0n ? floor - 1n : floor;
}

/** @param samples - Gateway-normalized sparse triples sorted first by X then Z.
 * @param x - Integral column. @param z - First row of interest. @returns Insertion position of
 * (x,z); logarithmic regardless of field's world extent or distance to the nearest paint. */
function lowerBound(samples: SparseField["samples"], x: number, z: number): number {
  let lo = 0,
    hi = samples.length;
  while (lo < hi) {
    const middle = lo + Math.floor((hi - lo) / 2),
      s = samples[middle];
    if (s && (s[0] < x || (s[0] === x && s[1] < z))) lo = middle + 1;
    else hi = middle;
  }
  return lo;
}

/** Read a scalar cell-constant field over a point or an axis-aligned positive-area rectangle.
 * A point on a face belongs to the cell *starting* there. A rectangle touching a neighbouring
 * cell at an edge alone does NOT include it. Its entire positive-area support must be covered.
 * @param field - Immutable canonical sparse field produced by the semantic gateway; it already
 * validated unique sorted samples, channel, interpolation, values and units. This is not a wire
 * decoder. The caller must bind the exact frame, channel and contextual version before use.
 * @param geometry - Exact target coordinates in that frame. @param options - Cumulative cell
 * ceiling for this read and optional cancellation. Invalid host limits throw RangeError.
 * @returns Extrema only after a complete read. Any missing or outside cell stays unknown;
 * an oversized read fails before any sample probes. No full lattice or per-cell objects are built. */
export function scanSparseField(
  field: SparseField,
  geometry: SparseFieldGeometry,
  options: SparseFieldReadOptions = {},
): SparseFieldRead {
  const quota = options.maxCells ?? maxFieldReadCells;
  if (!Number.isSafeInteger(quota) || quota < 0)
    throw new RangeError("Invalid sparse field read budget");
  if (options.signal?.aborted) return stopped;
  const [bx, bz, ex, ez] = field.bounds;
  if (
    ![bx, bz, ex, ez].every(Number.isSafeInteger) ||
    bx >= ex ||
    bz >= ez ||
    !Number.isFinite(field.cellSize) ||
    field.cellSize <= 0 ||
    !field.origin.every(Number.isFinite)
  )
    return { kind: "Unknown", reason: "InvalidField" };
  const rectangle = geometry.kind === "rectangle";
  const lo = rectangle ? geometry.min : geometry.position,
    hi = rectangle ? geometry.max : geometry.position;
  if (
    ![lo[0], lo[1], hi[0], hi[1]].every(Number.isFinite) ||
    (rectangle && (lo[0] >= hi[0] || lo[1] >= hi[1]))
  )
    return { kind: "Unknown", reason: "InvalidGeometry" };
  const originX = ticks(field.origin[0]),
    originZ = ticks(field.origin[1]),
    spacing = ticks(field.cellSize);
  const x0 = cell(lo[0], originX, spacing, false),
    z0 = cell(lo[1], originZ, spacing, false);
  const x1 = rectangle ? cell(hi[0], originX, spacing, true) : x0,
    z1 = rectangle ? cell(hi[1], originZ, spacing, true) : z0;
  if (x0 < BigInt(bx) || x1 >= BigInt(ex) || z0 < BigInt(bz) || z1 >= BigInt(ez))
    return { kind: "Unknown", reason: "OutsideBounds" };
  // The product can exceed both a safe JS integer and the total cells anyone can afford.
  // Only narrow to Number after bounding it, and narrow coordinates after proving membership.
  const count = (x1 - x0 + 1n) * (z1 - z0 + 1n);
  if (count > BigInt(Math.min(quota, maxFieldReadCells))) return { kind: "BudgetExceeded" };
  const firstZ = Number(z0),
    lastZ = Number(z1),
    lastX = Number(x1);
  let min = Infinity,
    max = -Infinity;
  for (let x = Number(x0); x <= lastX; x++) {
    let index = lowerBound(field.samples, x, firstZ);
    for (let z = firstZ; z <= lastZ; z++) {
      if (options.signal?.aborted) return stopped;
      const s = field.samples[index++];
      if (!s || s[0] !== x || s[1] !== z) return { kind: "Unknown", reason: "MissingSample" };
      if (!Number.isFinite(s[2])) return { kind: "Unknown", reason: "InvalidField" };
      min = Math.min(min, s[2]);
      max = Math.max(max, s[2]);
    }
  }
  return { kind: "Complete", min, max, cells: Number(count) };
}
