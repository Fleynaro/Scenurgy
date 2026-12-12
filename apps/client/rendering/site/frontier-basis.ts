import type { Cell, SitePlan } from "@scenurgy/settlement-pack";
import { frontierOrigin, frontierSide } from "@scenurgy/settlement-pack/frontier";
import type { SiteContactSource } from "./physical-surfaces";

/** An exactly representable native origin plus the displacement of the
 * nominal block centre. The display and player use the very same origin. */
export interface FrontierBasis {
  readonly origin: Cell;
  readonly shift: Cell;
}

/** @param plan - Verified survey (pitch 1..10 m). @param cell - Signed block.
 * @returns The nearest integral-metre basis for a derived street, or the
 * historical centre otherwise. Adjacent stock can be cooked weeks apart.
 * Independently rounding local coordinates and translating the two native
 * meshes by e.g. 30.4 m leaves a sub-millimetre slot exposing lower soil.
 * Use the same metre phase everywhere, without merging bodies or changing
 * the path, camera, station coordinates, coverage, or walker policy. */
export function frontierBasis(plan: SitePlan, cell: Cell): FrontierBasis {
  if (!plan.feeders && !plan.avenue) return { origin: frontierOrigin(plan, cell), shift: [0, 0] };
  // The accepted pitch is a binary64 >= 1. Scaling by 2^52 therefore leaves
  // an exact integer. Multiply doubled station addresses before division so
  // even cells near +/-2^31 keep the full fractional metre of the pitch.
  // BigInts live only for these two scalar conversions, never per vertex.
  const scaled = BigInt(plan.cellSize * 2 ** 52),
    metre = 1n << 53n;
  const axis = (i: number) => {
    const distance = BigInt((2 * i + 1) * frontierSide - plan.size) * scaled;
    const residue = Number(distance % metre) / 2 ** 53;
    const round = Math.round(residue);
    return [Number(distance / metre) + round, residue - round] as const;
  };
  const [x, dx] = axis(cell[0]),
    [z, dz] = axis(cell[1]);
  return { origin: [x, z], shift: [dx, dz] };
}

/** @param source - Verified original physical receipt, never mutated.
 * @param basis - Block-local basis. @returns Precisely the same indexed
 * faces in the common quantization phase. No extra apron, cut, normal or
 * collision proxy is inserted. The temporary vertex stream can die as soon
 * as the native shape is cooked; its integer origin remains with the lease. */
export function inFrontierBasis(
  source: SiteContactSource,
  basis: FrontierBasis,
): SiteContactSource {
  const [x, z] = basis.shift;
  if (!x && !z) return source;
  const positions = source.positions.slice();
  for (let i = 0; i < positions.length; i += 3) {
    positions[i] = Number(positions[i]) + x;
    positions[i + 2] = Number(positions[i + 2]) + z;
  }
  return { ...source, positions };
}
