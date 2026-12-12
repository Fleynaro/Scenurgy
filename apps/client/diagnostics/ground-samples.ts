import type { GroundPose, TraversalResult } from "../physics/traversal";
import type { Vec2, Vec3 } from "@scenurgy/contracts";

/** A copy at the end of one real native attempt. No reference to an
 * actor, World, request, controller or mutable scene crosses this boundary. */
export interface GroundAttempt {
  readonly axes: Vec2;
  readonly tick: number;
  readonly result: TraversalResult["kind"];
  readonly reason?: string;
  readonly centre: Vec3;
  readonly support: string;
}
export interface GroundFrame {
  /** Foreground CPU submission time, not a GPU fence or display scan-out. */
  readonly submittedMs: number;
  readonly tick: number;
  readonly attempts: readonly GroundAttempt[];
  readonly centre: Vec3;
  readonly support: string;
  readonly covered: boolean;
}

/** @param canvas - Capture is explicitly requested before walking begins.
 * @returns Read-only evidence for a foreground benchmark, or nothing at
 * all for an ordinary player. No listeners, buffers or extra per-frame
 * coverage scans are installed in that case. */
export function groundSamples(canvas: HTMLCanvasElement) {
  if (!canvas.hasAttribute("data-measure-ground")) return;
  let steps: GroundAttempt[] = [];
  return {
    step(tick: number, axes: Vec2, result: TraversalResult, pose: GroundPose | undefined) {
      // A render loop takes at most three fixed substeps. Even a lost
      // render callback cannot cause an unbounded trail of unsent poses.
      if (!pose || steps.length >= 3) return;
      steps.push({
        tick,
        axes: [...axes],
        result: result.kind,
        ...("reason" in result && { reason: result.reason }),
        centre: [...pose.centre],
        support: pose.support,
      });
    },
    submit(tick: number, pose: GroundPose | undefined, covered: boolean) {
      const attempts = steps;
      steps = [];
      if (!pose) return;
      canvas.dispatchEvent(
        new CustomEvent<GroundFrame>("scenurgy:ground-frame", {
          detail: {
            submittedMs: performance.now(),
            tick,
            attempts,
            centre: [...pose.centre],
            support: pose.support,
            covered,
          },
        }),
      );
    },
  };
}
