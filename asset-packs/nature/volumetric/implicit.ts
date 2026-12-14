import type { Vec3 } from "@scenurgy/contracts";
import { axes, observed, type VolumeOptions } from "./contract";
import { triangulate, type VoidContour } from "./tetrahedra";

/** Finite, axis-aligned local metre frame. Adjacent crops must use the
 * same spacing, sample field and lattice phase. Negative is air; zero
 * and positive are rock. A missing halo value is not free space. */
export interface VoidWindow {
  readonly origin: Vec3;
  readonly spacing: Vec3;
  readonly cells: Vec3;
  /** @param x - X metres. @param y - Elevation. @param z - Z metres.
   * @returns A finite signed sample or null when context is incomplete.
   * A pure local function: the owner, never the wire, supplies this read. */
  readonly sample: (x: number, y: number, z: number) => number | null;
}

export const voidBoundaryVersion = "nature:void-boundary/v1";
export const voidWindowLimits = Object.freeze({
  cells: 65536,
  axis: 96,
  haloSamples: 120000,
  faces: 32768,
  coordinate: 128,
});

/** This numerical result grants no surface rights. An empty contour is a
 * valid crop in a uniform material. A cap failure never returns a prefix. */
export type VoidBoundary =
  | {
      readonly kind: "Built";
      readonly contour: VoidContour;
      readonly samples: number;
      readonly version: typeof voidBoundaryVersion;
    }
  | { readonly kind: "Unknown"; readonly reason: "Samples" }
  | { readonly kind: "Rejected"; readonly reason: "Inputs" }
  | { readonly kind: "BudgetExceeded"; readonly reason: "Budget" };

/** @param value - Potential local vector from a JavaScript caller.
 * @returns Whether all three coordinates exist and need no coercion. */
function triple(value: unknown): value is Vec3 {
  return Array.isArray(value) && value.length === 3 && axes.every((i) => Number.isFinite(value[i]));
}

/** @param q - One complete field including a one-sample halo on every side.
 * @param options - Existing volume operation diagnostics, abort signal and
 * a caller ceiling in **triangles**. @returns Exact independent buffers,
 * or a classified refusal. Cancellation and sampler faults propagate.
 * Surface attribution, support, protected zones and two-sided contour
 * matching remain obligations of the owner that composes this geometry. */
export function traceVoidBoundary(
  q: VoidWindow,
  options: VolumeOptions<"nature.volume.build"> = {},
): VoidBoundary {
  return observed<VoidBoundary, "nature.volume.build">(options, "nature.volume.build", () => {
    const { axis, coordinate, faces } = voidWindowLimits;
    const cap = options.maxFaces ?? faces;
    if (
      !Number.isInteger(cap) ||
      cap < 1 ||
      cap > faces ||
      typeof q.sample !== "function" ||
      ![q.origin, q.spacing, q.cells].every(triple) ||
      axes.some(
        (i) =>
          !Number.isSafeInteger(q.cells[i]) ||
          q.cells[i] < 1 ||
          !Number.isSafeInteger(q.origin[i] * 8) ||
          !Number.isInteger(q.spacing[i] * 8) ||
          q.spacing[i] < 0.125 ||
          q.spacing[i] > 4 ||
          q.origin[i] < -coordinate ||
          q.origin[i] + q.spacing[i] * q.cells[i] > coordinate,
      )
    )
      return { kind: "Rejected", reason: "Inputs" };
    // Snapshot before the first callback. A mutable density source cannot
    // expand this allocation or alter our loop bounds behind our back.
    const cells: Vec3 = [...q.cells],
      spacing: Vec3 = [...q.spacing],
      origin: Vec3 = [...q.origin];
    const [x, y, z] = cells,
      n = (x + 3) * (y + 3) * (z + 3);
    const fail = { kind: "BudgetExceeded", reason: "Budget" } as const;
    if (
      x > axis ||
      y > axis ||
      z > axis ||
      x * y * z > voidWindowLimits.cells ||
      n > voidWindowLimits.haloSamples
    )
      return fail;
    const values = new Float64Array(n);
    let cursor = 0;
    for (let k = -1; k <= z + 1; k++)
      for (let j = -1; j <= y + 1; j++) {
        options.signal?.throwIfAborted();
        for (let i = -1; i <= x + 1; i++) {
          const value = q.sample(
            origin[0] + i * spacing[0],
            origin[1] + j * spacing[1],
            origin[2] + k * spacing[2],
          );
          // Bound derivatives too: an overflowing gradient could silently
          // turn a valid contour into unlightable NaN normals.
          if (value === null || !Number.isFinite(value) || Math.abs(value) > 1e6)
            return { kind: "Unknown", reason: "Samples" };
          values[cursor++] = value;
        }
      }
    const contour = triangulate(
      { cells, spacing, origin, values, offsets: [1, x + 3, (x + 3) * (y + 3)] },
      cap,
      options.signal,
    );
    return contour ? { kind: "Built", contour, samples: n, version: voidBoundaryVersion } : fail;
  });
}
