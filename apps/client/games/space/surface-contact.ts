import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Vec3 as Point } from "@scenurgy/contracts";
import type { FlightMount } from "./mount";
import type { SpacePose, Vec3 } from "./physics";
import type { FlightLod } from "./flight-lod";

interface View {
  readonly lod: FlightLod;
  readonly surfaces: Pick<FlightMount["surfaces"], "pick">;
}
export interface LocalView {
  readonly origin: Point;
  readonly direction: Point;
  readonly reach: number;
  readonly lod: FlightLod;
}
export interface ScreenContact {
  readonly index: number;
  readonly ray: LocalView;
  readonly end: Vec3;
}
const tuple = (p: Vector3): Point => [p.x, p.y, p.z];
const vector = (v: Vec3) => new Vector3(v.x, v.y, v.z);

/** @param poses - All bodies at the displayed instant.
 * @param ships - Immutable authoring pivots (including the one used by the far survey).
 * @param views - The currently published draws, never a pending upload.
 * @param eye - Camera offset from pilot. @param heading - The same sight axis as the HUD.
 * @param reach - Maximum visual length.
 * @returns Frontmost visible hull on the sightline. Gaps remain transparent
 * even when an entire tail assembly shares a single collision proxy. */
export function surfaceContact(
  poses: readonly SpacePose[],
  ships: readonly { readonly center: Point }[],
  views: readonly View[],
  eye: Vec3,
  heading: Vec3,
  reach = 10000,
): ScreenContact | undefined {
  const pilot = poses[0];
  if (!pilot) return;
  const from = vector(pilot.position).addInPlace(vector(eye)),
    axis = vector(heading).normalize();
  let best: ScreenContact | undefined,
    limit = reach;
  for (let i = 1; i < poses.length; i++) {
    const pose = poses[i],
      ship = ships[i],
      view = views[i];
    if (!pose || pose.disabled || !ship || !view) continue;
    const { x, y, z, w } = pose.rotation;
    const inverse = new Quaternion(-x, -y, -z, w);
    const origin = tuple(
      from
        .subtract(vector(pose.position))
        .applyRotationQuaternion(inverse)
        .addInPlaceFromFloats(...ship.center),
    );
    const direction = tuple(axis.applyRotationQuaternion(inverse));
    const hit = view.surfaces.pick(origin, direction, limit);
    if (!hit || (best && hit.distance >= limit)) continue;
    limit = hit.distance;
    const end = from.add(axis.scale(limit));
    best = {
      index: i,
      ray: { origin, direction, reach, lod: view.lod },
      end: { x: end.x, y: end.y, z: end.z },
    };
  }
  return best;
}

/** @param pose - Latest published occurrence. @param center - Its immutable pivot.
 * @param point - Accepted provider contact. @param normal - Provider normal.
 * @returns Actual world location after any movement during the asynchronous edit. */
export function worldContact(pose: SpacePose, center: Point, point: Point, normal: Point) {
  const { x, y, z, w } = pose.rotation;
  const q = new Quaternion(x, y, z, w);
  const position = Vector3.FromArray(point)
    .subtractInPlace(Vector3.FromArray(center))
    .applyRotationQuaternion(q)
    .addInPlace(vector(pose.position));
  const direction = Vector3.FromArray(normal).applyRotationQuaternion(q);
  return { position, direction };
}

/** Travel and worker queues have separate, hard budgets. Never replay a stale
 * arrival when a bump claimed the last slot during presentation. */
export const contactBudget = 8;
export class SurfaceTravel {
  private readonly pending: { contact: ScreenContact; time: number }[] = [];

  get length() {
    return this.pending.length;
  }
  /** @param contact - Already surveyed on current stock.
   * @param time - Seconds of visible travel. @returns Whether accepted. */
  launch(contact: ScreenContact, time: number) {
    if (this.pending.length >= contactBudget || !Number.isFinite(time)) return false;
    this.pending.push({ contact, time });
    return true;
  }
  /** @param dt - Seconds at fixed simulation rate.
   * @param arrive - A saturated receiver may reject, but never delay, this cue. */
  tick(dt: number, arrive: (contact: ScreenContact) => void) {
    for (const entry of this.pending) entry.time -= dt;
    while (this.pending.length && (this.pending[0]?.time ?? 1) <= 0) {
      const entry = this.pending.shift();
      if (entry) arrive(entry.contact);
    }
  }
  /** Reset drops any pending display cues before a new session can receive them. */
  clear() {
    this.pending.length = 0;
  }
}
