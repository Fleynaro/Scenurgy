import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Quaternion } from "@babylonjs/core/Maths/math.vector";
import type { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import type { DriveGround, GroundPoint } from "./contact";
import { wheelToe } from "./physics-damage";
import type { DriveDamage } from "./physics-damage";
import {
  effectiveWheelbase,
  rackRatio,
  type DriveInput,
  type DriveRig,
  type DriveTuning,
} from "./physics-contract";

const gravity = 9.81;
// Bound wheel travel in radians/second, not in complete strokes of an
// arbitrary vehicle. A wide steering stop must take longer to reach.
const roadWheelSlew = 0.77;

/** Reused wheel-local state. The motion path is vertical at the tyre; the
 * provider maps its ordinate to the actual wishbone arc at render time. */
interface Station {
  readonly id: string;
  readonly hub: Vector3;
  readonly at: Vector3;
  readonly radius: number;
  /** Signed ratio to the single driver rack. */
  readonly steer: number;
  readonly driveScale: number;
  readonly stroke: number;
  readonly omega: number;
  point: GroundPoint | undefined;
}

/** @param n - Signed demand. @param max - Positive bound.
 * @returns Clamped demand, retaining sign and making neutral exactly zero. */
const limit = (n: number, max: number) => Math.max(-max, Math.min(max, n));

/** One force generator per supported station around a single native body. Reuse force and
 * velocity scratch in the hot path; never allocate a rounded mesh per wheel. */
export class Tyres {
  /** Wheelbase × dry lateral acceleration, m²/s². Independent of visual LOD. */
  private readonly cornering: number;
  private readonly lockSpeedSquared: number;
  /** Metres from the rigid body's centre plane to the front axle. */
  private readonly steerAxleZ: number;
  /** Maximum normalized stroke per second, including during countersteer. */
  private readonly rackSpeed: number;
  private readonly stations: Station[];
  /** Static corner share: adding another axle does not increase total spring
   * strength, delivered power, available brakes or the static friction limit. */
  private readonly cornerMass: number;
  /** Inertia around local +Z, kg·m²; zero when no rider balance is requested. */
  private readonly rollMoment: number;
  private readonly wheelbase: number;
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
   * @param massCentre - Local centre of mass in the exact V2 reference frame.
   * @param rollMoment - Mass times the V2 principal roll inertia per kg. */
  constructor(
    private readonly rig: DriveRig,
    private readonly tune: DriveTuning,
    private readonly massCentre: Vector3,
    rollMoment: number,
  ) {
    this.rollMoment = rollMoment;
    this.cornerMass = tune.massKg / rig.wheels.length;
    this.wheelbase = effectiveWheelbase(rig.wheels);
    let front = -Infinity,
      left = 0,
      right = 0;
    for (const w of rig.wheels) {
      if (rackRatio(w) > 0) front = Math.max(front, w.z);
      right = Math.max(right, w.x - massCentre.x);
      left = Math.max(left, massCentre.x - w.x);
    }
    this.steerAxleZ = front - massCentre.z;
    // Preserve the dry steering aid for ordinary road cars. A tall vehicle
    // or off-centre outrigger reaches its tipping limit earlier. Use only a
    // fraction of static overturn acceleration to leave reserve for bumps.
    const lateralLimit = rig.balance
      ? gravity * Math.tan(rig.balance.maxLean)
      : ((rig.wheels.length === 3 ? 0.53 : 0.78) * gravity * Math.min(left, right)) / massCentre.y;
    this.cornering = this.wheelbase * Math.min(8, lateralLimit);
    this.lockSpeedSquared = this.cornering / Math.tan(rig.maxSteer);
    this.rackSpeed = roadWheelSlew / rig.maxSteer;
    this.stations = rig.wheels.map((w) => ({
      id: w.station,
      steer: rackRatio(w),
      // Convert the whole-car share to units of corner mass once. An
      // airborne driven wheel cannot transfer its effort to an idle axle.
      driveScale: w.driveShare === undefined ? 1 : w.driveShare * rig.wheels.length,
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
   * until all stations have been sampled against the same snapshot. */
  read(ground: DriveGround, origin: Vector3, position: Vector3, rotation: Quaternion): boolean {
    this.front.set(0, 0, 1).applyRotationQuaternionToRef(rotation, this.front);
    this.up.set(0, 1, 0).applyRotationQuaternionToRef(rotation, this.up);
    Vector3.CrossToRef(this.up, this.front, this.right);
    this.massCentre.applyRotationQuaternionToRef(rotation, this.center);
    this.center.addInPlace(position);
    for (const w of this.stations) {
      w.hub.applyRotationQuaternionToRef(rotation, w.at);
      w.at.addInPlace(position);
      // A rolled chassis rests on body stock, not upside-down tyres.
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

  /** @param dt - Admitted seconds of simulated time.
   * @param speedSquared - Planar speed squared of the steering axle, m²/s².
   * @param previous - Last mechanical stroke, not a raw input.
   * @param request - Signed steering demand; saturates at ±1.
   * @returns The single signed rack fraction for tyres, column and hands. */
  private steer(dt: number, speedSquared: number, previous: number, request: number): number {
    // a = v² tan(steer) / wheelbase. Keep the mechanical stop at parking
    // speeds, then reduce lock with speed, identically in reverse.
    const range =
      speedSquared <= this.lockSpeedSquared
        ? 1
        : Math.atan2(this.cornering, speedSquared) / this.rig.maxSteer;
    const target = limit(request, 1) * range;
    // A short keyboard tap should make a correction, not start a hard turn.
    // Rates are per available stroke; small highway corrections can unwind
    // faster than they build without exceeding the physical wheel speed.
    const engage = Math.min(this.rackSpeed, range * 2.5);
    const release = Math.min(this.rackSpeed, range * 5);
    const crossing = previous * target < 0;
    if (crossing) {
      // Budget the crossing tick once: release to centre, then spend only
      // the remaining time moving away in the other direction.
      const remaining = dt - Math.abs(previous) / release;
      if (remaining > 0) return limit(target, engage * remaining);
    }
    const unwind = crossing || Math.abs(target) < Math.abs(previous);
    return previous + limit(target - previous, dt * (unwind ? release : engage));
  }

  /** @param dt - Fixed step seconds.
   * @param body - Native dynamic chassis; receives impulses only here.
   * @param linear - Pre-step linear velocity.
   * @param input - Driver demand.
   * @param lastSteer - Previous mechanical rack fraction.
   * @param compression - Next sample's station readings.
   * @param originY - Native basis altitude in world metres.
   * @param damage - Immutable, station-indexed wear in this play session.
   * @returns Rack fraction after speed and rate limiting. */
  apply(
    dt: number,
    body: PhysicsBody,
    linear: Vector3,
    input: DriveInput,
    lastSteer: number,
    compression: Record<string, number>,
    originY: number,
    damage?: DriveDamage,
  ): number {
    const { tune, n, side, tangent, impulse, velocity } = this;
    const speed = this.speed(linear);
    body.getAngularVelocityToRef(this.angular);
    // Using forward speed alone grants *more* lock as a reversing car starts
    // sliding sideways. Include the steering axle's lateral motion instead:
    // v + ω × r projected onto the chassis plane at the axle centreline.
    // Ignore heave and roll travel; a bump should not steer the car.
    const acrossAxle =
      Vector3.Dot(linear, this.right) + Vector3.Dot(this.angular, this.up) * this.steerAxleZ;
    const rack = this.steer(dt, speed * speed + acrossAxle * acrossAxle, lastSteer, input.steering);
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
        (damage ? 1 - damage.driveLoss : 1) *
        Math.max(0, 1 - (speed / (gas < 0 ? tune.reverseSpeed : tune.maxSpeed)) ** 2);
    let supported = false,
      traction = 0;
    const rolled = this.up.y < 0.35;
    for (const w of this.stations) {
      const point = w.point;
      if (!point) throw Error("Missing wheel contact sample");
      n.set(point.nx, point.ny, point.nz);
      // Distance to the tangent plane, not to a horizontal road at Y=0.
      // A negative deflection is free flight: no force, steering or brakes.
      // Project a banked wheel onto the support normal. A spherical tyre
      // would lift the motorcycle clear of the road deep into a turn.
      const camber = this.rollMoment ? Vector3.Dot(this.right, n) : 0;
      const arc = Math.sqrt(Math.max(0, 1 - camber * camber));
      const depth = (rolled ? 0 : w.radius * arc) - (w.at.y + originY - point.y) * n.y;
      const travel = depth / Math.max(0.35, Vector3.Dot(n, this.up));
      compression[w.id] = rolled ? 0 : Math.max(0, Math.min(w.stroke, travel));
      if (depth < 0) continue;
      if (!rolled) {
        // The circular contact is in the wheel plane, not directly below
        // a leaning hub. Keep the denominator bounded after a sideways hit.
        const radius = w.radius / Math.max(0.35, arc);
        n.scaleAndAddToRef(-radius, w.at);
        if (camber) this.right.scaleAndAddToRef(camber * radius, w.at);
        this.up.scaleAndAddToRef(compression[w.id] ?? 0, w.at);
      }
      w.at.subtractToRef(this.center, this.lever);
      Vector3.CrossToRef(this.angular, this.lever, velocity);
      velocity.addInPlace(linear);
      const vn = Vector3.Dot(velocity, n);
      // A jack cannot pull the road. Limit the landing response at abrupt
      // ridges; an arbitrarily tall step must not launch the chassis to orbit.
      // Keep positive spring and damping even at saturation. Roof support
      // is chassis stock, independent of a particular axle's condition.
      const wear = !rolled && damage ? (damage.wheels[w.id] ?? 0) : 0;
      const omega = rolled ? 23 : w.omega * (1 - 0.2 * wear);
      const load = Math.min(
        9 * gravity,
        omega * omega * depth - 2 * tune.dampingRatio * (1 - 0.35 * wear) * omega * vn,
      );
      if (load <= 0) continue;
      supported = true;
      tangent.copyFrom(this.front);
      // Toe affects the actual contact direction, not the commanded
      // rack. Unequal rolling losses and side forces generate yaw in V2.
      if (w.steer || wear) {
        const angle = w.steer * steer + (wear ? wheelToe(w.hub.x, w.hub.z, wear) : 0);
        tangent.scaleInPlace(Math.cos(angle));
        this.right.scaleAndAddToRef(Math.sin(angle), tangent);
      }
      // Project wheel heading into the triangle's plane; this also gives
      // uphill effort a vertical component. Use contact, not centre speed,
      // so rear and front slip generate opposing yaw torques naturally.
      Vector3.CrossToRef(n, tangent, side);
      side.normalize();
      Vector3.CrossToRef(side, n, tangent);
      const along = Vector3.Dot(tangent, velocity);
      const across = Vector3.Dot(side, velocity);
      const lock = !!input.handbrake && w.steer <= 0;
      const brake = lock || rolled ? 1 : braking;
      const stop = Math.min(1, brake * 12);
      const drag = 0.17 + 0.0008 * along * along + 1.1 * wear;
      // Fitted handling redistributes effort with measured spring load.
      // Equal absolute drives at all hubs would pull an asymmetrical
      // sidecar off course under acceleration. Bound landing spikes.
      const normalShare = this.rig.handling ? Math.min(2, load / gravity) : 1;
      const longitudinal =
        (lock || rolled ? 0 : drive * normalShare * w.driveScale) -
        limit(along * 32 - stop * gravity * tangent.y, drag + brake * tune.braking * normalShare);
      const lateral =
        -across * (lock ? 3 : rolled ? 6 : 17 * normalShare) +
        gravity * side.y * Math.max(0, 1 - Math.abs(across));
      // Share one friction circle: no unlimited cornering while braking.
      const mu = point.grip ?? (point.kind === "road" ? 1 : point.kind === "walk" ? 0.9 : 0.72);
      const cap = load * tune.grip * mu * (lock ? 0.58 : 1) * (1 - 0.64 * wear);
      traction += cap;
      const scale = Math.min(1, cap / Math.max(1e-9, Math.hypot(longitudinal, lateral)));
      n.scaleToRef(load, impulse);
      tangent.scaleAndAddToRef(scale * longitudinal, impulse);
      side.scaleAndAddToRef(scale * lateral, impulse);
      impulse.scaleInPlace(this.cornerMass * dt);
      body.applyImpulse(impulse, w.at);
    }
    if (this.rig.balance && supported && !rolled)
      this.balance(
        body,
        dt,
        speed,
        steer,
        this.rig.balance.maxLean,
        input.handbrake ? 0 : braking * traction * this.cornerMass,
      );
    return rack;
  }

  /** @param body - Native body already carrying this step's tyre impulses.
   * @param dt - Admitted seconds. @param speed - Signed forward m/s.
   * @param steer - Rate-limited rack angle, radians. @param maxLean - Rider limit.
   * @param brakeForce - Available service-brake effort in newtons, zero
   * during a skid. No support, no rider assist; jumps remain ballistic. */
  private balance(
    body: PhysicsBody,
    dt: number,
    speed: number,
    steer: number,
    maxLean: number,
    brakeForce: number,
  ): void {
    // A stationary bike stays upright at full lock. The rider leans with
    // the requested lateral acceleration; -Z roll banks towards +X.
    // Use rack curvature rather than feeding brake-induced yaw back into roll.
    const yawRate = (speed * Math.tan(steer)) / this.wheelbase;
    const target = -limit(Math.atan2(speed * yawRate, gravity), maxLean);
    const bank = Math.atan2(this.right.y, this.up.y);
    const rate = Vector3.Dot(this.angular, this.front);
    // Critically damped with finite authority. Compensate roll impulses
    // already applied at the contacts. Never overwrite the chassis pose.
    const frequency = 12;
    const acceleration = frequency * (frequency * (target - bank) - 2 * rate);
    body.getAngularVelocityToRef(this.velocity);
    const correction = rate + acceleration * dt - Vector3.Dot(this.velocity, this.front);
    this.front.scaleToRef(this.rollMoment * limit(correction, 70 * dt), this.impulse);
    if (brakeForce > 0) {
      // A hard stop shifts load to one lateral-offset patch under a banked
      // body. Allow real slip, but damp excess yaw as the rider modulates
      // the brake. No traction or locked rear wheel means no yaw assist.
      const allowance = 0.04 + Math.abs(yawRate) * 0.24;
      const err = this.velocity.y - yawRate;
      const overshoot = err - limit(err, allowance);
      const yawMoment =
        (this.tune.massKg * (this.rig.halfLength ** 2 + this.rig.halfWidth ** 2)) / 3;
      this.impulse.y -= limit(yawMoment * overshoot, brakeForce * this.wheelbase * 0.5 * dt);
    }
    body.applyAngularImpulse(this.impulse);
  }
}
