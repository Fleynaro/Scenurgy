import { face, readBank } from "./water-bank";
import type { BankPoint, LakeBank } from "./water-bank";

/** A tile-local rectangle in integer millimetres. U follows the guide's axis, V crosses the banks. */
export interface PatchDomain {
  readonly axis: "x" | "z";
  readonly minU: number;
  readonly maxU: number;
  readonly minV: number;
  readonly maxV: number;
}
/** An emitted referenced vertex, not a sample from an idealized height function. */
export interface PatchPoint {
  readonly u: number;
  readonly v: number;
  readonly yM: number;
}
/** Knots and heights of a verified full rectangular triangulation. It may use either diagonal per quad. */
export interface RectangularPatch {
  readonly along: readonly number[];
  readonly across: readonly number[];
  readonly points: ReadonlyMap<number, PatchPoint>;
}

/** @param u - Local millimetre coordinate on the length axis. @param v - Local lateral millimetres.
 * @returns An exact, collision-free key inside the closed 64 m tile, including its far corner. */
export const pointKey = (u: number, v: number): number => u * 64001 + v;

/** @param bank - The actual, bounded, indexed substrate or emitted candidate water triangles.
 * @param domain - Closed rectangular patch which must be completely covered.
 * @param only - Water cannot introduce other geometry; terrain outside the local survey is ignored.
 * @returns A proof of once-only coverage or undefined when the actual faces do not support that proof.
 *
 * Positive area alone cannot certify a patch: duplicated faces can exactly cancel a missing face
 * in that statistic. Reconstruct all Cartesian cells from actual knots, require two complementary
 * half-cells per cell and a single Y at shared positions. This finite edition deliberately refuses
 * crossing or irregular faces instead of extrapolating point samples or calling them a contradiction.
 */
export function rectangularPatch(
  bank: LakeBank,
  domain: PatchDomain,
  only: boolean,
): RectangularPatch | undefined {
  const source = readBank(bank, 0);
  const { axis, minU, maxU, minV, maxV } = domain;
  const points = new Map<number, PatchPoint>();
  const along = new Set([minU, maxU]),
    across = new Set([minV, maxV]);
  const faces: (readonly [PatchPoint, PatchPoint, PatchPoint])[] = [];

  // Decode once from Float32 metres. Millimetre coordinates must be exact on the bounded
  // supported lattice; silently rounding a shoreline or boundary would enlarge the proof.
  const read = (p: BankPoint): PatchPoint => ({
    u: 1000 * (axis === "x" ? p.x : p.z),
    v: 1000 * (axis === "x" ? p.z : p.x),
    yM: -p.depth,
  });
  for (let i = 0; i < bank.indices.length; i += 3) {
    const [a, b, c] = face(source, bank.indices, i);
    const tri = [read(a), read(b), read(c)] as const;
    const [p, q, r] = tri;
    const loU = Math.min(p.u, q.u, r.u),
      hiU = Math.max(p.u, q.u, r.u);
    const loV = Math.min(p.v, q.v, r.v),
      hiV = Math.max(p.v, q.v, r.v);
    if (hiU <= minU || loU >= maxU || hiV <= minV || loV >= maxV) {
      // Faces that only touch a boundary do not cover an open piece of the survey.
      if (only) return undefined;
      continue;
    }
    if (loU < minU || hiU > maxU || loV < minV || hiV > maxV) return undefined;
    for (const point of tri) {
      if (!Number.isInteger(point.u) || !Number.isInteger(point.v)) return undefined;
      const key = pointKey(point.u, point.v),
        prior = points.get(key);
      if (prior && prior.yM !== point.yM) return undefined;
      points.set(key, point);
      along.add(point.u);
      across.add(point.v);
    }
    faces.push(tri);
  }

  const us = [...along].sort((a, b) => a - b),
    vs = [...across].sort((a, b) => a - b);
  // Test the product BEFORE allocating cell masks. An irregular input with many unique X
  // and Z values must not turn a bounded index count into a quadratic allocation.
  const columns = us.length - 1,
    cells = columns * (vs.length - 1);
  if (faces.length !== 2 * cells) return undefined;
  const iu = new Map(us.map((u, i) => [u, i])),
    iv = new Map(vs.map((v, i) => [v, i]));
  const masks = new Uint8Array(cells);
  for (const tri of faces) {
    const [a, b, c] = tri;
    const u = Math.min(a.u, b.u, c.u),
      v = Math.min(a.v, b.v, c.v);
    const i = iu.get(u),
      j = iv.get(v);
    if (i === undefined || j === undefined) return undefined;
    const hiU = us[i + 1],
      hiV = vs[j + 1];
    let corners = 0;
    for (const p of tri) {
      if ((p.u !== u && p.u !== hiU) || (p.v !== v && p.v !== hiV)) return undefined;
      corners |= 1 << (Number(p.u !== u) + 2 * Number(p.v !== v));
    }
    // For a regular quad each triangle misses one of its four corners. Opposite missing
    // corners (bits 1+8 or 2+4) tile the rectangle exactly; adjacent ones overlap and leave a gap.
    const missing = 15 ^ corners,
      k = j * columns + i;
    const prior = masks[k];
    if (prior === undefined || (prior & missing) !== 0) return undefined;
    masks[k] = prior | missing;
  }
  if (masks.some((mask) => mask !== 9 && mask !== 6)) return undefined;
  return { along: us, across: vs, points };
}
