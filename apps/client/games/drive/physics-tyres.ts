import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Quaternion } from "@babylonjs/core/Maths/math.vector";
import type { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import type { DriveGround, GroundPoint } from "./contact";
import type { DriveInput, DriveRig, DriveTuning } from "./physics-contract";

const gravity = 9.81;

/** Reused wheel-local state. The motion path is vertical at the tyre; the
 * provider maps its ordinate to the actual wishbone arc at render time. */
interface Station {
  readonly id: string;
  readonly hub: Vector3;
  readonly at: Vector3;
  readonly radius: number;
  readonly stroke: number;
  readonly omega: number;
  point: GroundPoint | undefined;
}

/** @param n - Signed demand. @param max - Positive bound.
 * @returns Clamped demand, retaining sign and making neutral exactly zero. */
const limit = (n: number, max: number) => Math.max(-max, Math.min(max, n));

/** Four tyre force generators around one native body. Reuse force and
 * velocity scratch in the hot path; never allocate a rounded mesh per wheel. */
export class Tyres {
  /** Wheelbase × dry lateral acceleration, m²/s². Independent of visual LOD. */
  private readonly cornering: number;
  private readonly lockSpeedSquared: number;
  private readonly stations: Station[];
  private readonly center = new Vector3();
  private readonly up = new Vector3();
  private readonly front = new Vector3();
  private readonly right = new Vector3();
  private readonly n = new Vector3();
  private readonly tangent = new Vector3();
  private readonly side = new Vector3();
  private readonly lever = new Vector3();
  private readonly velocity = new Vector3();
  private readonly impulse = new Vector3();
  private readonly angular = new Vector3();

  /** @param rig - Validated vehicle datums.
   * @param tune - Session handling.
   * @param centreHeight - Body's local Y centre of mass. */
  constructor(
    private readonly rig: DriveRig,
    private readonly tune: DriveTuning,
    private readonly centreHeight: number,
  ) {
    // Wheelbase, not body length: the overhang plays no part in the
    // rolling curvature. Calibration guarantees two axles of two stations.
    let wheelbase = 0;
    for (const wheel of rig.wheels) wheelbase += Math.abs(wheel.z) / 2;
    // Keep ~0.8 g of lateral authority on a dry road, reserving some grip
    // for traction. This is a steering assist, not extra grip on loose soil.
    this.cornering = wheelbase * 8;
    this.lockSpeedSquared = this.cornering / Math.tan(rig.maxSteer);
    this.stations = rig.wheels.map((w) => ({
      id: w.station,
      hub: new Vector3(w.x, w.radius, w.z),
      radius: w.radius,
      stroke: w.stroke,
      at: new Vector3(),
      // Static deflection g/ω² follows actual available travel. Limit
      // bandwidth so very short show-car strokes cannot destabilise a tick.
      omega: Math.min(42, Math.sqrt(gravity / (w.stroke * tune.sagFraction))),
      point: undefined,
    }));
  }

  /** @param ground - Committed support snapshot.
   * @param origin - Global offset for the native, floating-point scene.
   * @param position - Unladen datum in that scene.
   * @param rotation - Native chassis rotation.
   * @returns False when any station lacks coverage. No forces are applied
   * until ALL four have been sampled against the same snapshot. */
  read(ground: DriveGround, origin: Vector3, position: Vector3, rotation: Quaternion): boolean {
    this.front.set(0, 0, 1).applyRotationQuaternionToRef(rotation, this.front);
    this.up.set(0, 1, 0).applyRotationQuaternionToRef(rotation, this.up);
    Vector3.CrossToRef(this.up, this.front, this.right);
    this.up.scaleToRef(this.centreHeight, this.center);
    this.center.addInPlace(position);
    for (const w of this.stations) {
      w.hub.applyRotationQuaternionToRef(rotation, w.at);
      w.at.addInPlace(position);
      // A rolled chassis rests on body stock, not four upside-down tyres.
      if (this.up.y < 0.35) {
        this.up.scaleAndAddToRef((this.up.y < 0 ? this.rig.height : 0) - w.radius, w.at);
      }
      const p = ground.sample(
        w.at.x + origin.x,
        w.at.z + origin.z,
        w.at.y + origin.y - (this.up.y < 0.35 ? 0 : w.radius),
      );
      if (
        !p ||
        !Number.isFinite(p.y) ||
        !(p.ny > 0) ||
        (p.grip !== undefined && !(p.grip >= 0 && p.grip <= 5)) ||
        Math.abs(p.nx * p.nx + p.ny * p.ny + p.nz * p.nz - 1) > 0.01 ||
        !Number.isFinite(p.nx + p.ny + p.nz)
      )
        return false;
      w.point = p;
    }
    return true;
  }

  /** @param v - Native linear velocity.
   * @returns Signed speed along the vehicle's current heading. */
  speed(v: Vector3): number {
    return Vector3.Dot(v, this.front);
  }

  /** @param dt - Fixed step seconds.
   * @param body - Native dynamic chassis; receives impulses only here.
   * @param linear - Pre-step linear velocity.
   * @param input - Driver demand.
   * @param lastSteer - Previous mechanical rack fraction.
   * @param compression - Next sample's station readings.
   * @param originY - Native basis altitude in world metres.
   * @returns Rack fraction after speed and rate limiting. */
  apply(
    dt: number,
    body: PhysicsBody,
    linear: Vector3,
    input: DriveInput,
    lastSteer: number,
    compression: Record<string, number>,
    originY: number,
  ): number {
    const { tune, n, side, tangent, impulse, velocity } = this;
    const speed = this.speed(linear);
    // a = v² tan(steer) / wheelbase. Use the actual mechanical stop at
    // parking speed, then reduce lock as 1/v², including in reverse.
    // Scale the slew rate too: a key press at speed should not slam the
    // entire reduced rack range into the suspension in a single tick.
    const range =
      speed * speed <= this.lockSpeedSquared
        ? 1
        : Math.atan2(this.cornering, speed * speed) / this.rig.maxSteer;
    const demand = limit(input.steering, 1) * range;
    const rack = lastSteer + limit(demand - lastSteer, range * dt * 3.7);
    const steer = rack * this.rig.maxSteer;
    const gas = limit(input.throttle, 1);
    const braking = Math.max(
      0,
      Math.min(1, input.brake ?? 0),
      gas * speed < 0 && Math.abs(speed) > 0.28 ? Math.abs(gas) : 0,
    );
    const drive = braking
      ? 0
      : gas *
        tune.acceleration *
        Math.max(0, 1 - (speed / (gas < 0 ? tune.reverseSpeed : tune.maxSpeed)) ** 2);
    body.getAngularVelocityToRef(this.angular);
    for (const w of this.stations) {
      const point = w.point;
      if (!point) throw Error("Missing wheel contact sample");
      n.set(point.nx, point.ny, point.nz);
      const rolled = this.up.y < 0.35;
      // Distance to the tangent plane, not to a horizontal road at Y=0.
      // A negative deflection is free flight: no force, steering or brakes.
      const depth = (rolled ? 0 : w.radius) - (w.at.y + originY - point.y) * n.y;
      const travel = depth / Math.max(0.35, Vector3.Dot(n, this.up));
      compression[w.id] = rolled ? 0 : Math.max(0, Math.min(w.stroke, travel));
      if (depth < 0) continue;
      if (!rolled) {
        n.scaleAndAddToRef(-w.radius, w.at);
        this.up.scaleAndAddToRef(compression[w.id] ?? 0, w.at);
      }
      w.at.subtractToRef(this.center, this.lever);
      Vector3.CrossToRef(this.angular, this.lever, velocity);
      velocity.addInPlace(linear);
      const vn = Vector3.Dot(velocity, n);
      // A jack cannot pull the road. Limit the landing response at abrupt
      // ridges; an arbitrarily tall step must not launch the chassis to orbit.
      const omega = rolled ? 23 : w.omega;
      const load = Math.min(
        9 * gravity,
        omega * omega * depth - 2 * tune.dampingRatio * omega * vn,
      );
      if (load <= 0) continue;
      const frontAxle = w.hub.z > 0;
      tangent.copyFrom(this.front);
      if (frontAxle) {
        tangent.scaleInPlace(Math.cos(steer));
        this.right.scaleAndAddToRef(Math.sin(steer), tangent);
      }
      // Project wheel heading into the triangle's plane; this also gives
      // uphill effort a vertical component. Use contact, not centre speed,
      // so rear and front slip generate opposing yaw torques naturally.
      Vector3.CrossToRef(n, tangent, side);
      side.normalize();
      Vector3.CrossToRef(side, n, tangent);
      const along = Vector3.Dot(tangent, velocity);
      const across = Vector3.Dot(side, velocity);
      const lock = !!input.handbrake && !frontAxle;
      const brake = lock || rolled ? 1 : braking;
      const stop = Math.min(1, brake * 12);
      const drag = 0.17 + 0.0008 * along * along;
      const longitudinal =
        (lock || rolled ? 0 : drive) -
        limit(along * 32 - stop * gravity * tangent.y, drag + brake * tune.braking);
      const lateral =
        -across * (lock ? 3 : rolled ? 6 : 17) +
        gravity * side.y * Math.max(0, 1 - Math.abs(across));
      // Share one friction circle: no unlimited cornering while braking.
      const mu = point.grip ?? (point.kind === "road" ? 1 : point.kind === "walk" ? 0.9 : 0.72);
      const cap = load * tune.grip * mu * (lock ? 0.58 : 1);
      const scale = Math.min(1, cap / Math.max(1e-9, Math.hypot(longitudinal, lateral)));
      n.scaleToRef(load, impulse);
      tangent.scaleAndAddToRef(scale * longitudinal, impulse);
      side.scaleAndAddToRef(scale * lateral, impulse);
      impulse.scaleInPlace(tune.massKg * 0.25 * dt);
      body.applyImpulse(impulse, w.at);
    }
    return rack;
  }
}
