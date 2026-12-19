import type { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Vec3 as Point } from "@scenurgy/contracts";
import { fromCarrier, type BoardingGate } from "./boarding";
import type { FlightMount } from "./mount";
import type { SpacePose, Vec3 } from "./physics";

const keys = new Map([
  ["KeyW", "forward"],
  ["ArrowUp", "forward"],
  ["KeyS", "back"],
  ["ArrowDown", "back"],
  ["KeyA", "left"],
  ["ArrowLeft", "left"],
  ["KeyD", "right"],
  ["ArrowRight", "right"],
] as const);
type WalkKey = typeof keys extends Map<infer Code, string> ? Code : never;

/** One ship-local first-person visit. Flight is parked while active; no
 * second world, duplicate deck or special browser controls are installed. */
export class HangarWalk {
  readonly #held = new Set<WalkKey>();
  readonly #feet: Vector3;
  #yaw: number;
  #pitch = 0;
  readonly #parkYaw: number;
  readonly #eyeHeight = 1.65;
  readonly #walkRadius = 0.32;
  readonly #park: Vector3;
  readonly #parkingHalf: readonly [number, number];

  /** @param deck - Authoritative floor, walk and berth geometry in metres.
   * @param carrier - Occurrence index in the current flight mount.
   * @param half - Parked craft's unrotated half dimensions in metres. */
  constructor(
    readonly deck: BoardingGate,
    readonly carrier: number,
    half: Point,
  ) {
    this.#park = Vector3.FromArray(deck.touchdown);
    this.#park.y = deck.walkMin[1] + half[1] + 0.15;
    this.#parkingHalf = [half[2], half[0]];
    this.#feet = Vector3.FromArray(deck.touchdown);
    this.#feet.y = deck.walkMin[1];
    // Inward heading remains consistent on either side of the same hangar.
    this.#yaw = this.#parkYaw = (-deck.outward[0] * Math.PI) / 2;
    const offsets = [half[0] + 1.1, -(half[0] + 1.1)];
    const candidate = offsets
      .map((z) => [this.#feet.x, this.#feet.z + z] as const)
      .find(([x, z]) => this.within(x, z));
    if (candidate) this.#feet.z = candidate[1];
    else
      this.#feet.x = Math.min(
        deck.walkMax[0] - 1,
        Math.max(deck.walkMin[0] + 1, this.#feet.x - deck.outward[0] * (half[2] + 1.2)),
      );
  }

  /** @param code - The physical keyboard code, never a translated letter.
   * @param down - Whether the key became held. @returns Whether it belongs to walking. */
  key(code: string, down: boolean): boolean {
    const k = code as WalkKey;
    if (!keys.has(k)) return false;
    if (down) this.#held.add(k);
    else this.#held.delete(k);
    return true;
  }

  /** Clear all held movement on pause, lost focus or capture. */
  clear(): void {
    this.#held.clear();
  }

  /** @param dx - Fraction of viewport moved right.
   * @param dy - Fraction moved down. Walk view does not steer the parked ship. */
  turn(dx: number, dy: number): void {
    this.#yaw -= Math.PI * dx;
    this.#pitch = Math.max(-1.38, Math.min(1.38, this.#pitch - Math.PI * dy));
  }

  /** @returns Snapshot for the viewport receipt; no mutable vector is exposed. */
  get position(): Point {
    return [this.#feet.x, this.#feet.y, this.#feet.z];
  }

  /** @param x - Proposed deck X. @param z - Proposed deck Z.
   * @returns True if the full walking capsule stays over the reserved deck. */
  private within(x: number, z: number): boolean {
    const [minX, , minZ] = this.deck.walkMin,
      [maxX, , maxZ] = this.deck.walkMax;
    const r = this.#walkRadius;
    return x >= minX + r && x <= maxX - r && z >= minZ + r && z <= maxZ - r;
  }

  /** @param delta - Fixed step in seconds. @param surfaces - The actual mounted hull.
   * High/low wall probes reject blocked movement, then axis fallback allows
   * sliding along a bulkhead rather than sticking at the first contact. */
  tick(delta: number, surfaces: FlightMount["surfaces"] | undefined): void {
    const actions = new Set(Array.from(this.#held, (key) => keys.get(key)));
    const f = Number(actions.has("forward")) - Number(actions.has("back"));
    const s = Number(actions.has("left")) - Number(actions.has("right"));
    if (!f && !s) return;
    const k = (delta * 3.2) / Math.hypot(f, s);
    const dx = (Math.sin(this.#yaw) * f + Math.cos(this.#yaw) * s) * k;
    const dz = (Math.cos(this.#yaw) * f - Math.sin(this.#yaw) * s) * k;
    const move = (x: number, z: number) => {
      const fx = this.#feet.x + x,
        fz = this.#feet.z + z;
      if ((!x && !z) || !this.within(fx, fz)) return false;
      const [px, pz] = this.#parkingHalf;
      const r = this.#walkRadius;
      if (Math.abs(fx - this.#park.x) < px + r && Math.abs(fz - this.#park.z) < pz + r)
        return false;
      const reach = Math.hypot(x, z);
      const ux = x / reach,
        uz = z / reach;
      if (surfaces)
        for (const height of [0.26, 1.27])
          for (const line of [-r * 0.8, 0, r * 0.8]) {
            if (
              surfaces.pick(
                [this.#feet.x - uz * line, this.#feet.y + height, this.#feet.z + ux * line],
                [ux, 0, uz],
                reach + r,
              )
            )
              return false;
          }
      this.#feet.x = fx;
      this.#feet.z = fz;
      return true;
    };
    if (!move(dx, dz)) {
      move(dx, 0);
      move(0, dz);
    }
  }

  /** @param camera - Same Babylon camera as flight. @param carrier - Mounted world pose.
   * @param centre - Authoring pivot. @param origin - Floating render origin (world metres). */
  view(camera: TargetCamera, carrier: SpacePose, centre: Point, origin: Vec3): void {
    const { x, y, z } = this.#feet,
      pitch = this.#pitch,
      yaw = this.#yaw;
    const eye = fromCarrier(carrier, centre, [x, y + this.#eyeHeight, z]);
    const aim = fromCarrier(carrier, centre, [
      x + Math.cos(pitch) * Math.sin(yaw),
      y + this.#eyeHeight + Math.sin(pitch),
      z + Math.cos(pitch) * Math.cos(yaw),
    ]);
    const shift = new Vector3(origin.x, origin.y, origin.z);
    const rot = carrier.rotation;
    camera.upVector.copyFrom(
      Vector3.Up().applyRotationQuaternion(new Quaternion(rot.x, rot.y, rot.z, rot.w)),
    );
    camera.minZ = 0.07;
    camera.position.copyFrom(eye.subtractInPlace(shift));
    camera.setTarget(aim.subtractInPlace(shift));
  }

  /** @param pilot - Frozen player flight pose. @param carrier - Same parked host pose.
   * @param centre - Carrier pivot. @returns Render-only pose of the landed fighter. */
  parked(pilot: SpacePose, carrier: SpacePose, centre: Point): SpacePose {
    const c = carrier.rotation;
    return {
      ...pilot,
      position: fromCarrier(carrier, centre, [this.#park.x, this.#park.y, this.#park.z]),
      rotation: new Quaternion(c.x, c.y, c.z, c.w).multiply(
        Quaternion.RotationAxis(Vector3.Up(), this.#parkYaw),
      ),
      speed: 0,
    };
  }
}
