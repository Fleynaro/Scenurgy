import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { clipFlash, Hull, sweep, type Contact } from "./contacts";
import { maxShips, type FlightTuning, type SpaceBody, type Vec3, type Quat } from "./formation";

export {
  flightFormation,
  type SpaceBody,
  type Quat,
  type Vec3,
  type FormationAsset,
} from "./formation";

/** Signed stick demand, +yaw from +Z to +X, +pitch nose down, +roll right axis up. */
export interface SpaceInput {
  readonly throttle: number;
  readonly yaw: number;
  readonly pitch: number;
  readonly roll: number;
  readonly boost: boolean;
  readonly brake: boolean;
  readonly fire: boolean;
}

/** Body-centred world transform; speed is unsigned because drift need not follow the nose. */
export interface SpacePose {
  readonly id: string;
  readonly position: Vec3;
  readonly velocity: Vec3;
  readonly rotation: Quat;
  readonly speed: number;
  readonly integrity: number;
  readonly disabled: boolean;
}

/** One presentation cue. Launch spans position→end; the remaining kinds
 * use the affected instance ID, world contact and its outward normal. */
export interface SpaceEvent {
  readonly kind: "launch" | "hit" | "bump" | "disabled";
  readonly id: string;
  readonly position: Vec3;
  readonly direction: Vec3;
  readonly end: Vec3;
}

const stepSeconds = 1 / 120;
const defaults: FlightTuning = {
  thrust: 60,
  speedLimit: 200,
  turnRate: 1.45,
  mass: 1,
  emission: { period: 0.2 },
};
const signed = (v: number) => Math.max(-1, Math.min(1, v));
const plain = (p: Vector3): Vec3 => ({ x: p.x, y: p.y, z: p.z });

/** Mutable one-session motion. Previous state is copied only on admitted ticks. */
class Ship extends Hull {
  readonly id: string;
  readonly tuning: FlightTuning;
  readonly invMass: number;
  readonly invInertia: number;
  readonly spin = Vector3.Zero();
  readonly helm = Vector3.Zero();
  readonly previousPosition = this.position.clone();
  readonly previousVelocity = this.velocity.clone();
  readonly previousRotation = this.rotation.clone();
  private readonly change = Quaternion.Identity();
  private readonly axis = Vector3.Zero();
  integrity = 1;

  /** @param body - Validated occurrence geometry and optional gameplay tuning. */
  constructor(body: SpaceBody) {
    super(body);
    this.id = body.id;
    const { thrust, speedLimit, turnRate, mass, emission } = body.profile ?? defaults;
    if (
      !this.id.trim() ||
      ![thrust, speedLimit, turnRate, mass, emission.period].every(
        (n) => n >= 0.0001 && n <= 1e6,
      ) ||
      turnRate > 12 ||
      emission.period > 60
    )
      throw RangeError("Invalid flight tuning");
    this.tuning = { thrust, speedLimit, turnRate, mass, emission: { period: emission.period } };
    this.invMass = 1 / mass;
    // Isotropic moment proxy. Contacts on broad wings can turn a hull,
    // but a tiny model cannot generate unbounded angular speed.
    this.invInertia = (this.invMass * 2.5) / Math.max(0.01, this.radius * this.radius);
  }

  /** @param input - Present only for the live player. Thrust changes velocity;
   * releasing the stick does not rotate existing momentum onto the new heading. */
  begin(input?: SpaceInput) {
    this.previousPosition.copyFrom(this.position);
    this.previousVelocity.copyFrom(this.velocity);
    this.previousRotation.copyFrom(this.rotation);
    if (!input) {
      this.helm.setAll(0);
      return;
    }
    const { turnRate, speedLimit, thrust } = this.tuning;
    const demand = this.axis.set(signed(input.pitch), signed(input.yaw), signed(input.roll));
    demand.scaleInPlace(turnRate / Math.max(1, demand.length()));
    // A short response time keeps small relative mouse corrections precise
    // without bypassing the builder-authored angular speed limit.
    Vector3.LerpToRef(this.helm, demand, 1 - Math.exp(-16 * stepSeconds), this.helm);
    if (input.brake) {
      // The explicit brake is a stabilizer, not ambient drag. A pilot
      // can arrest an impact tumble without resetting the session.
      const damping = Math.exp(-7 * stepSeconds);
      this.velocity.scaleInPlace(damping);
      this.spin.scaleInPlace(damping);
      if (this.spin.lengthSquared() < 1e-8) this.spin.setAll(0);
      if (this.velocity.lengthSquared() < 0.0025) this.velocity.setAll(0);
    } else if (input.throttle) {
      // Releasing boost never deletes momentum. Restrict only further
      // powered acceleration; impacts remain free to exceed cruise speed.
      const boost = input.boost ? 2 : 1;
      const limit = Math.max(this.velocity.length(), speedLimit * boost);
      this.axes[2].scaleAndAddToRef(
        stepSeconds * thrust * signed(input.throttle) * boost,
        this.velocity,
      );
      const speed = this.velocity.length();
      const nose = this.axes[2];
      const along = Vector3.Dot(this.velocity, nose);
      if (along * input.throttle > 0 && Math.abs(along) < speed) {
        // Powered arcade assist: rotate velocity towards commanded forward
        // (or reverse) travel without adding speed. An opposing throttle
        // still brakes through zero first. With no throttle, drift is free.
        const gain =
          1 - Math.exp(-(3 + 2 * turnRate) * stepSeconds * Math.abs(signed(input.throttle)));
        this.velocity.scaleInPlace(1 - gain);
        nose.scaleAndAddToRef(Math.sign(along) * speed * gain, this.velocity);
        this.velocity.scaleInPlace(Math.min(limit, speed) / this.velocity.length());
      } else if (speed > limit) this.velocity.scaleInPlace(limit / speed);
    }
  }

  /** @param arm - Cross product of the world contact offset and normal.
   * @returns The angular part of contact speed, including commanded turns. */
  spinAt(arm: Vector3) {
    return (
      Vector3.Dot(this.spin, arm) +
      Vector3.Dot(this.axes[0], arm) * this.helm.x +
      Vector3.Dot(this.axes[1], arm) * this.helm.y +
      Vector3.Dot(this.axes[2], arm) * this.helm.z
    );
  }

  /** @param dt - Rotation part of one substep. Helm is local; spin is inertial. */
  turn(dt: number) {
    const q = this.rotation;
    const amount = this.spin.length();
    if (amount <= 1e-8 && this.helm.lengthSquared() <= 1e-14) return;
    if (amount > 1e-8) {
      this.spin.scaleToRef(1 / amount, this.axis);
      Quaternion.RotationAxisToRef(this.axis, amount * dt, this.change);
      this.change.multiplyToRef(q, q);
    }
    const v = this.helm;
    if (v.lengthSquared() > 1e-14) {
      Quaternion.RotationYawPitchRollToRef(v.y * dt, v.x * dt, v.z * dt, this.change);
      q.multiplyToRef(this.change, q);
    }
    q.normalize();
    this.orient();
  }

  /** @param t - Previous to current tick fraction. @returns Independent display data. */
  sample(t: number): SpacePose {
    const q = Quaternion.Slerp(this.previousRotation, this.rotation, t);
    const v = Vector3.Lerp(this.previousVelocity, this.velocity, t);
    return {
      id: this.id,
      position: plain(Vector3.Lerp(this.previousPosition, this.position, t)),
      rotation: { x: q.x, y: q.y, z: q.z, w: q.w },
      velocity: plain(v),
      speed: v.length(),
      integrity: this.integrity,
      disabled: this.integrity === 0,
    };
  }
}

/** @param a - First body. @param b - Second body.
 * @param contact - World overlap or first translational contact.
 * @returns Normal closing speed; separate by inverse mass, keep tangential
 * drift and give opposite impulses at the same point. No ground anchors. */
function bounce(a: Ship, b: Ship, { at, normal: n, depth }: Contact): number {
  const ra = Vector3.Cross(at.subtract(a.position), n);
  const rb = Vector3.Cross(at.subtract(b.position), n);
  const drift = Vector3.Dot(a.velocity.subtract(b.velocity), n);
  const closing = Math.max(0, drift + a.spinAt(ra) - b.spinAt(rb));
  const mass = a.invMass + b.invMass;
  const separate = (depth + 1e-6) / mass;
  n.scaleAndAddToRef(-separate * a.invMass, a.position);
  n.scaleAndAddToRef(separate * b.invMass, b.position);
  // Use modest bounce and allow spin at a grazing contact. The swept
  // boxes translate at fixed orientation until the next rotation slice,
  // so cancelling inward drift cannot be deferred to future spin. Otherwise
  // a grazing pair can exhaust all passes at effectively the same instant.
  const impulse =
    (1.25 * closing) /
    (mass + ra.lengthSquared() * a.invInertia + rb.lengthSquared() * b.invInertia);
  const normalImpulse = Math.max(impulse, drift / mass);
  n.scaleAndAddToRef(-normalImpulse * a.invMass, a.velocity);
  n.scaleAndAddToRef(normalImpulse * b.invMass, b.velocity);
  ra.scaleAndAddToRef(-impulse * a.invInertia, a.spin);
  rb.scaleAndAddToRef(impulse * b.invInertia, b.spin);
  for (const ship of [a, b]) {
    const rate = ship.spin.length();
    if (rate > 2) ship.spin.scaleInPlace(2 / rate);
  }
  return closing;
}

/** Fixed-step, scene-independent arcade session. No renderer, wall clock,
 * randomness, generated world or per-frame geometry is consulted. */
export class SpaceFlight {
  private readonly initial: readonly SpaceBody[];
  private readonly events: SpaceEvent[] = [];
  private readonly cooldown = new Map<string, number>();
  private ships: Ship[] = [];
  private tick = 0;
  private nextFlash = 0;

  /** @param bodies - Pilot first, then independently moving contacts.
   * @param onEvent - Optional post-step presentation callback. */
  constructor(
    bodies: readonly SpaceBody[],
    private readonly onEvent?: (event: SpaceEvent) => void,
  ) {
    if (
      !bodies.length ||
      bodies.length > maxShips ||
      new Set(bodies.map((b) => b.id)).size !== bodies.length
    )
      throw RangeError("Invalid flight occurrences");
    this.initial = bodies.map((body) => {
      const ship = new Ship(body);
      return {
        ...ship.sample(1),
        profile: ship.tuning,
        half: plain(ship.half),
        hits: ship.cells.map((c) => ({ center: plain(c.local), half: plain(c.half) })),
      };
    });
    this.reset();
  }

  /** Restore the owned, unmodified formation, including cue phase and damage. */
  reset(): void {
    this.ships = this.initial.map((s) => new Ship(s));
    this.cooldown.clear();
    this.tick = this.nextFlash = 0;
    this.events.length = 0;
  }

  /** @param alpha - Display fraction from the host's fixed clock.
   * @returns Poses in input order, including retired bodies for display cleanup. */
  sample(alpha = 1): readonly SpacePose[] {
    if (!(alpha >= 0 && alpha <= 1)) throw RangeError("Invalid space interpolation");
    return this.ships.map((s) => s.sample(alpha));
  }

  /** @param dt - Exactly 1/120 s. @param input - Held local controls.
   * Emits after all contacts; invalid commands don't advance the scene. */
  step(dt: number, input: SpaceInput): void {
    if (
      dt !== stepSeconds ||
      !Number.isFinite(input.throttle) ||
      !Number.isFinite(input.pitch) ||
      !Number.isFinite(input.yaw) ||
      !Number.isFinite(input.roll) ||
      typeof input.brake !== "boolean" ||
      typeof input.boost !== "boolean" ||
      typeof input.fire !== "boolean"
    )
      throw RangeError("Invalid flight step");
    const pilot = this.ships[0];
    if (!pilot) throw Error("Flight has no pilot");
    let slices = 1;
    for (const ship of this.ships) {
      ship.begin(ship === pilot && ship.integrity > 0 ? input : undefined);
      const sweepAngle = (ship.helm.length() + ship.spin.length()) * dt;
      slices = Math.max(slices, Math.min(4, Math.ceil(sweepAngle / 0.012)));
    }
    for (let i = 0; i < slices; i++) {
      for (const ship of this.ships) ship.turn(dt / slices);
      this.translate(dt / slices);
    }
    if (pilot.integrity > 0 && input.fire && this.tick >= this.nextFlash) this.flash(pilot);
    this.tick++;
    if (this.events.length) {
      const queue = this.events.splice(0);
      for (const event of queue) this.onEvent?.(event);
    }
  }

  /** @param dt - Translate to the next contact in the interval, solve and repeat.
   * Bound the number of simultaneous contacts. Saturation keeps a safe partial
   * advance instead of teleporting through untested cells. */
  private translate(dt: number) {
    let remaining = dt;
    for (let pass = 0; pass < 10 && remaining > 0; pass++) {
      let first: { a: Ship; b: Ship; contact: Contact } | undefined;
      for (const [i, a] of this.ships.entries()) {
        if (!a.integrity) continue;
        for (let j = i + 1; j < this.ships.length; j++) {
          const b = this.ships[j];
          if (!b?.integrity) continue;
          const contact = sweep(a, b, first?.contact.time ?? remaining);
          if (contact && (!first || contact.time < first.contact.time)) first = { a, b, contact };
        }
      }
      const elapsed = first?.contact.time ?? remaining;
      for (const s of this.ships) s.velocity.scaleAndAddToRef(elapsed, s.position);
      if (!first) return;
      remaining -= elapsed;
      const { a, b, contact } = first;
      const closing = bounce(a, b, contact);
      // Holding thrust against a hull is one bump, not a new effect per tick.
      const pair = JSON.stringify([a.id, b.id]);
      const last = this.cooldown.get(pair);
      this.cooldown.set(pair, this.tick);
      if (closing < 1 || (last !== undefined && this.tick - last < 24)) continue;
      const loss = Math.min(0.85, closing / 240);
      this.damage(
        a,
        "bump",
        contact.at,
        contact.normal,
        (loss * b.tuning.mass) / (a.tuning.mass + b.tuning.mass),
      );
      this.damage(
        b,
        "bump",
        contact.at,
        contact.normal.negate(),
        (loss * a.tuning.mass) / (a.tuning.mass + b.tuning.mass),
      );
    }
  }

  /** @param source - Player. Clip an instantaneous stage cue to the visible
   * cells. The pack, not the host, sets its minimum replay interval. */
  private flash(source: Ship) {
    this.nextFlash =
      this.tick + Math.max(1, Math.ceil(source.tuning.emission.period / stepSeconds));
    const axis = source.axes[2];
    const start = source.position.add(axis.scale(source.half.z));
    let length = 10_000;
    let hit: { body: Ship; normal: Vector3 } | undefined;
    for (const other of this.ships) {
      if (other === source || !other.integrity) continue;
      const clip = clipFlash(other, start, axis, length);
      if (clip) {
        length = clip.depth;
        hit = { body: other, normal: clip.normal };
      }
    }
    const end = start.add(axis.scale(length));
    this.events.push({
      kind: "launch",
      id: source.id,
      position: plain(start),
      direction: plain(axis),
      end: plain(end),
    });
    if (hit) {
      // A capital model must not vanish after a fighter-sized handful of
      // game cues. The pack's mass is an authored relative class, not kg.
      const grade = Math.max(0, Math.log2(hit.body.tuning.mass / 4));
      const durability = 1 + Math.min(20, grade * grade * 0.6);
      this.damage(hit.body, "hit", end, hit.normal, 0.2 / durability);
    }
  }

  /** @param ship - Affected occurrence. @param kind - Effect origin.
   * @param at - World contact. @param n - Outward surface direction.
   * @param loss - Arcade fraction, not fracture energy. Disable once. */
  private damage(ship: Ship, kind: "hit" | "bump", at: Vector3, n: Vector3, loss: number) {
    const position = plain(at);
    const event = { id: ship.id, position, end: position, direction: plain(n) };
    ship.integrity = Math.max(0, ship.integrity - loss);
    if (ship.integrity < 1e-8) ship.integrity = 0;
    this.events.push({ ...event, kind });
    if (!ship.integrity) this.events.push({ ...event, kind: "disabled" });
  }
}
