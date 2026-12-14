import { Vector4 } from "@babylonjs/core/Maths/math.vector";

// Wrap in lattice space, not metres: the same translation has a different
// period along each oblique bed, plank and wave vector. A power of two leaves
// integer cells exactly representable in GLSL on either side of a seam.
const period = 2048;
/** @param n - Signed offset after a linear projection, in texture cells.
 * @returns Reduced phase, retaining its fractional cell in CPU double precision. */
function phase(n: number): number {
  return n - period * Math.floor(n / period + 0.5);
}

/** Wrap the integer cell of EACH corner, not its local interpolation weight.
 * Otherwise crossing the last cell introduces a discontinuity at the wrap. */
export const wrapFinishCell = `v -= ${period.toFixed(1)}*floor(v/${period.toFixed(1)} + 0.5);`;

/** One set of reduced phase offsets per live survey. Geometry remains in the
 * rebased frame. A point always samples its logical finish, even when the
 * origin is far beyond the precision of an uploaded Float32 position. */
export class FinishFrame {
  public readonly earth = new Vector4();
  public readonly wood = new Vector4();
  public readonly water = new Vector4();
  public readonly grain = new Vector4();
  public readonly vein = new Vector4();
  public layer = 0;
  /** @param origin - Displayed signed easting/southing in metres. Omit on exit.
   * Apply only at handoff. No trigonometry or projection per tile or frame. */
  public move(origin?: readonly [number, number]): void {
    const x = origin?.[0] ?? 0,
      z = origin?.[1] ?? 0;
    // These are the horizontal terms of the material projections; heights
    // and nonlinear local warps are evaluated once in the existing shader.
    this.earth.set(phase(5.3 * x), phase(5.3 * z), phase(0.62 * x), phase(0.62 * z));
    const along = x + 0.8 * z,
      across = 0.36 * z;
    this.wood.set(phase(along), phase(across), phase(1.2 * along), phase(15 * across));
    this.water.set(phase(0.13 * x), phase(0.62 * z), (0.83 * x + 2.43 * z) % (2 * Math.PI), 0);
    const u = 0.77 * x + 0.64 * z,
      v = 0.09 * x - 0.12 * z;
    this.grain.set(phase(1.7 * x), phase(1.7 * z), phase(3.1 * u), phase(6.8 * v));
    this.vein.set(phase(17 * x), phase(17 * z), phase(92 * u), phase(92 * v));
    this.layer = (6 * v) % 1;
  }
}
