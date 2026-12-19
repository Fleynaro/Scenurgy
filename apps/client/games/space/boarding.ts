import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Vec3 as Point } from "@scenurgy/contracts";
import type { SpacePose, Vec3 } from "./physics";

/** Fit and entry points from one built carrier, in metres in its authoring frame. */
export interface BoardingGate {
  readonly threshold: Point;
  readonly outward: Point;
  readonly halfWidth: number;
  readonly halfHeight: number;
  readonly bevel: number;
  readonly touchdown: Point;
  readonly walkMin: Point;
  readonly walkMax: Point;
  readonly open: boolean;
}

/** @param draw - A material-batched Levels draw. @returns True only for
 * the hangar pressure field, which renders but has no game contact. */
export function isHangarMembrane(draw: { readonly material: string }): boolean {
  return (
    draw.material === "star-wars:main.finish.field" ||
    draw.material === "star-wars:main.finish.haze"
  );
}

type Frame = Pick<SpacePose, "position" | "rotation">;
const vector = ({ x, y, z }: Vec3) => new Vector3(x, y, z);
const tuple = ({ x, y, z }: Vec3): Point => [x, y, z];

/** @param frame - Exact carrier occurrence pose at this step.
 * @param pivot - Centre around which that occurrence rotates, in authoring metres.
 * @param position - World point in the fixed physics coordinate system.
 * @returns The same point in uncentred builder-local metres. */
export function toCarrier(frame: Frame, pivot: Point, position: Vec3): Point {
  const { x, y, z, w } = frame.rotation;
  return tuple(
    vector(position)
      .subtractInPlace(vector(frame.position))
      .applyRotationQuaternion(new Quaternion(-x, -y, -z, w))
      .addInPlaceFromFloats(...pivot),
  );
}

/** @param frame - Exact carrier occurrence pose.
 * @param pivot - Immutable centre used by the rendering and physics mounts.
 * @param point - Uncentred builder-local position in metres.
 * @returns The corresponding position in the fixed physics world. */
export function fromCarrier(frame: Frame, pivot: Point, point: Point): Vector3 {
  const { x, y, z, w } = frame.rotation;
  return new Vector3(point[0] - pivot[0], point[1] - pivot[1], point[2] - pivot[2])
    .applyRotationQuaternion(new Quaternion(x, y, z, w))
    .addInPlace(vector(frame.position));
}

/** @param gate - Horizontal lateral opening on either side of the hull.
 * @param from - Previous fighter centre in the previous carrier frame.
 * @param to - Current fighter centre in the current carrier frame.
 * @param half - Fill bounds projected onto the opening's horizontal and vertical axes.
 * @param seconds - Duration of the fixed game step, not elapsed wall time.
 * @returns The fractional step of an inward crossing, or undefined. Open
 * geometry alone is not enough: reject outward travel, clipped corners and
 * high-speed fly-through. At least the whole rectangular envelope must fit. */
export function crossGate(
  gate: BoardingGate,
  from: Point,
  to: Point,
  half: readonly [number, number],
  seconds: number,
): number | undefined {
  if (!gate.open || seconds <= 0 || !Number.isFinite(seconds)) return;
  const [x, y, z] = gate.threshold;
  const side = gate.outward[0];
  const a = (from[0] - x) * side;
  const b = (to[0] - x) * side;
  if (!(a > 0 && b <= 0)) return;
  const speed = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) / seconds;
  if (!(speed <= 45) || half.some((n) => !(n >= 0))) return;
  const t = a / (a - b);
  const u = Math.abs(from[2] + t * (to[2] - from[2]) - z) + half[0] + 0.15;
  const v = Math.abs(from[1] + t * (to[1] - from[1]) - y) + half[1] + 0.15;
  const w = gate.halfWidth,
    h = gate.halfHeight;
  // The authored aperture is a chamfered rectangle, not its bounding box.
  if (!(u <= w && v <= h && u + v <= w + h - gate.bevel)) return;
  return t;
}

/** @param carrier - Occurrence orientation at the end of the fixed step.
 * @param fighter - Fighter orientation at the end of the same step.
 * @param half - Native fighter half extents around its rendered centre (metres).
 * @returns Width/height of the conservative oriented hull through a lateral gate.
 * Unlike a bounding sphere this permits a long ship entering nose-first. */
export function gateExtents(
  carrier: Frame,
  fighter: Frame,
  half: Point,
): readonly [number, number] {
  const q = carrier.rotation;
  const p = fighter.rotation;
  const relative = new Quaternion(-q.x, -q.y, -q.z, q.w).multiply(
    new Quaternion(p.x, p.y, p.z, p.w),
  );
  const ax = Vector3.Right().applyRotationQuaternion(relative);
  const ay = Vector3.Up().applyRotationQuaternion(relative);
  const az = new Vector3(0, 0, 1).applyRotationQuaternion(relative);
  return [
    Math.abs(ax.z) * half[0] + Math.abs(ay.z) * half[1] + Math.abs(az.z) * half[2],
    Math.abs(ax.y) * half[0] + Math.abs(ay.y) * half[1] + Math.abs(az.y) * half[2],
  ];
}
