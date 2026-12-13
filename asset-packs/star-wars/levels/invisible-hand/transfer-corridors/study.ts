import { point, type Run } from "@scenurgy/levels-pack";
import { interiorStage, type InteriorStudy } from "../../shared/interior-stage";

/** Scope the common Gallery inspection rig to a real Levels sweep.
 * @param run - Already solved trajectory, including the entrance yaw and rise.
 * @param local - Physical lining (which can be wider than its doorway).
 * @returns A bounded light pair with an eye on the curved centreline. */
export function passageStudy(
  run: Run,
  local: Omit<InteriorStudy, "depth" | "camera" | "heading" | "center" | "rise">,
) {
  const { a, b, turn, length: depth } = run;
  const rise = b.at[1] - a.at[1];
  const at = (t: number, h: number) => {
    const [x, y, z] = point(a.at, a.yaw, turn, depth, rise, t);
    return [x, y + h, z] as const;
  };
  const eye = Math.min(1.59, 0.45 * local.height);
  // A tangent through the midpoint is enough for the lights; for the
  // camera, shorten the sightline on sharp curves rather than aim at a wall.
  return interiorStage({
    ...local,
    depth,
    rise,
    center: at(0.5, -rise / 2),
    heading: Math.PI / 2 - a.yaw - turn / 2,
    camera: [
      ...at(0.055, eye),
      ...at(0.055 + Math.min(0.58, 0.74 / Math.max(1, Math.abs(turn))), eye + 0.04 * local.height),
      1.1,
    ],
  });
}
