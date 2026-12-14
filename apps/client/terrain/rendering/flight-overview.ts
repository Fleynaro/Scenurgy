import { surfaceCellMetres } from "@scenurgy/contracts";
import type { SurfaceCell } from "@scenurgy/contracts";
import type { FlightEye } from "../../rendering/flight";

/** On fresh activation a camera looking over the original flat bank may be
 * staring into a newly streamed ridge. Estimate a one-time elevated eye from
 * the *received* first window. Do not add a permanent terrain clamp: that would
 * also prevent inspecting cutaways, entering caves or resuming an underground save.
 *
 * @param eye - Fresh signed camera in metres, pitch positive up.
 * @param resume - True when restoring a checked position, even one below ground.
 * @returns A no-retention observer and a one-shot projection. Never changes XZ or orientation.
 */
export function flightOverview(eye: FlightEye, resume: boolean) {
  const [x, y, z] = eye.position,
    dx = Math.sin(eye.yaw),
    dz = Math.cos(eye.yaw);
  // Follow the down-looking ray for one cell ahead. At steep pitch a full
  // tangent would put the camera kilometres above the world. Instead bound
  // the rise to 1.25 m per horizontal metre (about 51 degrees).
  const fall = Math.max(0, Math.min(1.25, -Math.tan(eye.pitch)));
  let floor = y,
    pending = !resume;
  return {
    /** @param owner - Signed owner of the displayed batch. @param positions - Validated tight XYZ
     * in local XZ metres, absolute Y. Reducing by max is independent of worker completion order. */
    observe(owner: SurfaceCell, positions: Float32Array): void {
      if (!pending) return;
      const ox = owner.x * surfaceCellMetres - x,
        oz = owner.z * surfaceCellMetres - z;
      for (let i = 0; i < positions.length; i += 3) {
        const a = ox + Number(positions[i]),
          b = oz + Number(positions[i + 2]);
        const station = dx * a + dz * b;
        // Pad the central 42-degree horizontal cone by the diagonal of
        // a 4 m bank quad, including samples immediately behind the eye.
        if (station < -6 || station > surfaceCellMetres + 6) continue;
        const along = Math.max(0, station);
        if (Math.abs(dz * a - dx * b) > 6 + 0.38 * along) continue;
        // A twelve-metre breathing margin allows the near-facing flank to
        // remain below the centre of the new frame. This is a composition
        // heuristic, not a physics or occlusion certificate.
        floor = Math.max(floor, Number(positions[i + 1]) + 12 + fall * along);
      }
    },
    /** @param proposed - Camera Y after normal input. @returns Original Y except on
     * the first visible frame, where a fresh eye may rise (never descend). */
    project(proposed: number): number {
      if (!pending) return proposed;
      pending = false;
      return Math.max(proposed, floor);
    },
  };
}
