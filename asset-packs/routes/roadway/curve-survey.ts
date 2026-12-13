import { offset, checkPath, type Point, type RoutePath } from "../core/index";
import { stations } from "../core/sweep";

/** @param p - Coordinate from the native path sampler (world metres).
 * @returns Admission datum matching the intended precision of actual draw and contact buffers. */
const packed = ([x, y, z]: Point): Point => [Math.fround(x), Math.fround(y), Math.fround(z)];

/** Independently state the cross-sections a straight-width bare roadway must cover.
 * @param path - Actual signed circular Routes path. Grade/pitch follows the native easing contract.
 * @param width - Exact total level cross-section width (m), with no separate shoulders or banks.
 * @param depth - Optional existing section depth, along the true native normal (m).
 * @returns Chord ends, packed pivot and inner rail, and optional physical soffit
 * cut prediction. No mesh, berth or support is minted.
 * The consumer still measures every actual inside/outside chord, slope and portal surface. */
export function surveyRouteCurve(path: RoutePath, width: number, depth?: number) {
  const { origin = [0, 0, 0], heading = 0, bend = 0, bank = 0 } = path;
  const section = checkPath(path, width * 0.5);
  if (
    !section.ok ||
    !Number.isFinite(width) ||
    width < 1.8 ||
    width > 6 ||
    Math.abs(bend) < 5 ||
    Math.abs(bend) > 135 ||
    path.length < 2 ||
    path.length > 80 ||
    bank !== 0 ||
    (depth !== undefined && (!Number.isFinite(depth) || depth < 0.12 || depth > 1.5))
  )
    return;
  const alpha = (heading * Math.PI) / 180;
  // L/theta is the signed centreline radius. The +heading crosswise axis
  // is [cos,0,-sin]; a negative turn therefore moves the pivot to the left.
  const radius = path.length / ((bend * Math.PI) / 180);
  const frames = stations(path);
  return {
    cuts: frames.map(
      (f) => [packed(offset(f, -width * 0.5)), packed(offset(f, width * 0.5))] as const,
    ),
    ...(depth !== undefined && {
      // Keep the full normal offset, including the longitudinal movement.
      // Subtracting vertical depth from an already packed point would not
      // reproduce the actual native contact interface on a graded bay.
      soffit: frames.map(
        (f) =>
          [
            packed(offset(f, -width * 0.5, -depth)),
            packed(offset(f, width * 0.5, -depth)),
          ] as const,
      ),
    }),
    pivot: packed([
      origin[0] + radius * Math.cos(alpha),
      origin[1],
      origin[2] - radius * Math.sin(alpha),
    ]),
    inside: bend > 0 ? (1 as const) : (0 as const),
  };
}
