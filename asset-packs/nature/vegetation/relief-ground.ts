import {
  canonicalHash,
  ContractFault,
  isSurfaceCell,
  surfaceCellMetres,
  surfaceGridVersion,
} from "@scenurgy/contracts";
import type { DurableId, SurfaceCell } from "@scenurgy/contracts";
import type { ReliefSampler } from "../terrain/relief";
import type { VegetationGround, VegetationGroundSample } from "./contract";

/** Explicit finalized, closed exclusion rectangle in frame millimetres, not generated hydrology. */
export interface VegetationExclusion {
  readonly kind: "Protected" | "Wet";
  readonly minXMm: number;
  readonly minZMm: number;
  readonly maxXMm: number;
  readonly maxZMm: number;
}

/** A caller certifies the full contents of this window; unknown beyond it never means empty. */
export interface ReliefGroundWindow {
  /** Minimum and maximum source cells, both inclusive. */
  readonly min: SurfaceCell;
  readonly max: SurfaceCell;
  /** Uniform density for this reference adapter; the general ground port admits per-cell density. */
  readonly attemptsPerCell: number;
  /** Complete exclusion set even when empty. Rectangles may extend beyond the declared window. */
  readonly exclusions: readonly VegetationExclusion[];
}
const metres = surfaceCellMetres;
const limitMm = 2 ** 31 * metres * 1000;

/** Test exact closed disc/rectangle overlap using local deltas; tangency counts as excluded. */
function intersects(zone: VegetationExclusion, xMm: number, zMm: number, rMm: number): boolean {
  const dx = Math.max(zone.minXMm - xMm, 0, xMm - zone.maxXMm),
    dz = Math.max(zone.minZMm - zMm, 0, zMm - zone.maxZMm);
  // Reject by axes first: squared arithmetic then stays exact even at the far ends of the frame.
  return dx <= rMm && dz <= rMm && dx * dx + dz * dz <= rMm * rMm;
}

/** Read-only adapter for areas where the caller declares the relief surface final (no unapplied edits). */
export class ReliefVegetationGround implements VegetationGround {
  private constructor(
    private readonly terrain: ReliefSampler,
    private readonly window: ReliefGroundWindow,
    public readonly digest: string,
  ) {}

  /** The pinned terrain frame; independent frames cannot share a projection by matching coordinates. */
  public get frame(): DurableId {
    return this.terrain.frame;
  }

  /** @param terrain - Prepared relief, explicitly approved as final support for this bounded area.
   * @param input - Uniform source density, finite coverage and complete known exclusion rectangles.
   * @returns A detached, content-pinned snapshot; fails before allocating an oversized mask list.
   */
  public static async prepare(
    terrain: ReliefSampler,
    input: ReliefGroundWindow,
  ): Promise<ReliefVegetationGround> {
    if (input.exclusions.length > 64)
      throw new ContractFault(
        "BudgetExceeded",
        "/exclusions",
        "At most 64 vegetation exclusions per projection",
      );
    if (
      !isSurfaceCell(input.min) ||
      !isSurfaceCell(input.max) ||
      input.min.x > input.max.x ||
      input.min.z > input.max.z ||
      !Number.isInteger(input.attemptsPerCell) ||
      input.attemptsPerCell < 0 ||
      input.attemptsPerCell > 64
    )
      throw new ContractFault(
        "InvalidRequirement",
        "/window",
        "Invalid relief ground window or density",
      );
    const exclusions = input.exclusions
      .map((r, index) => {
        if (
          !["Protected", "Wet"].includes(r.kind) ||
          ![r.minXMm, r.maxXMm, r.minZMm, r.maxZMm].every(
            (n) => Number.isSafeInteger(n) && Math.abs(n) <= limitMm,
          ) ||
          r.minXMm > r.maxXMm ||
          r.minZMm > r.maxZMm
        )
          throw new ContractFault(
            "InvalidRequirement",
            "/exclusions/" + String(index),
            "Invalid closed exclusion rectangle",
          );
        return Object.freeze({
          kind: r.kind,
          minXMm: r.minXMm,
          minZMm: r.minZMm,
          maxXMm: r.maxXMm,
          maxZMm: r.maxZMm,
        });
      })
      .sort(
        (a, b) =>
          Number(a.kind === "Wet") - Number(b.kind === "Wet") ||
          a.minXMm - b.minXMm ||
          a.minZMm - b.minZMm ||
          a.maxXMm - b.maxXMm ||
          a.maxZMm - b.maxZMm,
      );
    // A projection is content-addressed, not tied to the sequence in which reservations arrived.
    // Overlapping classifications use stable Protected-before-Wet precedence; both are ineligible.
    const window = Object.freeze({
      min: Object.freeze({ x: input.min.x || 0, z: input.min.z || 0 }),
      max: Object.freeze({ x: input.max.x || 0, z: input.max.z || 0 }),
      attemptsPerCell: input.attemptsPerCell,
      exclusions: Object.freeze(exclusions),
    });
    const digest = await canonicalHash([
      "nature:relief-vegetation-ground/v1",
      surfaceGridVersion,
      terrain.digest,
      window,
    ]);
    const result = new ReliefVegetationGround(terrain, window, digest);
    Object.freeze(result);
    return result;
  }

  /** @param cell - Signed source cell. @returns Known local density; undefined outside supplied bounds. */
  public attempts(cell: SurfaceCell): number | undefined {
    return isSurfaceCell(cell) &&
      cell.x >= this.window.min.x &&
      cell.x <= this.window.max.x &&
      cell.z >= this.window.min.z &&
      cell.z <= this.window.max.z
      ? this.window.attemptsPerCell
      : undefined;
  }

  /** @param xM - Frame-space whole metres. @param zM - Frame-space whole metres.
   * @param radiusMm - Closed trunk radius. @returns Exact exclusion or centre height/gradient;
   * returns undefined if any footprint could intersect unknown exclusions beyond this projection.
   */
  public sample(xM: number, zM: number, radiusMm: number): VegetationGroundSample | undefined {
    if (
      !Number.isSafeInteger(xM) ||
      !Number.isSafeInteger(zM) ||
      Math.abs(xM) > limitMm / 1000 ||
      Math.abs(zM) > limitMm / 1000 ||
      !Number.isInteger(radiusMm) ||
      radiusMm < 1 ||
      radiusMm > 32_000
    )
      throw new ContractFault(
        "InvalidRequirement",
        "/footprint",
        "Invalid vegetation footprint coordinates or radius",
      );
    const x = xM * 1000,
      z = zM * 1000,
      width = metres * 1000;
    if (
      x - radiusMm < this.window.min.x * width ||
      z - radiusMm < this.window.min.z * width ||
      x + radiusMm > (this.window.max.x + 1) * width ||
      z + radiusMm > (this.window.max.z + 1) * width
    )
      return undefined;
    for (const zone of this.window.exclusions)
      if (intersects(zone, x, z, radiusMm)) return { kind: zone.kind };
    // ReliefSampler explicitly supplies the one-metre halo for a centred gradient. Convert
    // mm delta across two metres to rise/run per thousand, rounding upward (conservative).
    const dx = this.terrain.heightMm(xM + 1, zM) - this.terrain.heightMm(xM - 1, zM),
      dz = this.terrain.heightMm(xM, zM + 1) - this.terrain.heightMm(xM, zM - 1);
    return {
      kind: "Supported",
      heightMm: this.terrain.heightMm(xM, zM),
      slopePermille: Math.ceil(Math.hypot(dx, dz) / 2),
    };
  }
}
