import { pilotSlot, battleLimit, debit, type Battle } from "./battle";
import { BattleClock, mark, type Exchange } from "./battle-clock";
import type { StageLanes } from "./battle-lanes";
import { PlayerWake } from "./instruments/player-wake";
import { cockpitLocal, restingControls, type CockpitControls, type CockpitDamage } from "./instruments/telemetry";
import { FlightSteering } from "./steering";
import { FlightManeuver, type TrickControls, type TrickView } from "./maneuvers";
import { FixtureLedger } from "./fixtures/ledger";
import { StageFlight } from "./stage-flight";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import {
  createDrive, driveTick, steerTick,
  type DriveCommand, type DriveReadout,
} from "./flight-motion";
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
export interface SpaceInput extends DriveCommand {
  readonly yaw: number;
  readonly pitch: number;
  readonly roll: number;
  readonly fire: boolean;
  /** Fresh hardware/pointer edges for the fixed-clock arcade sequence. */
  readonly trick?: TrickControls;
  /** Show a lateral decorative group without claiming a nose hit. */
  readonly visualOnly?: boolean;
}

/** Body-centred world transform. Unguided contacts retain inertial motion. */
export interface SpacePose {
  readonly id: string;
  readonly position: Vec3;
  readonly velocity: Vec3;
  readonly rotation: Quat;
  /** Screen frame before local body roll, sharing the same forward axis. */
  readonly steering?: Quat;
  /** Unwrapped local roll in radians. The camera filters only this twist. */
  readonly bank?: number;
  /** Presentation code reads the timing, never the stock curvature solver. */
  readonly trick?: TrickView;
  readonly speed: number;
  /** Unwrapped manual bank only. Powered roll affects the body, not the camera. */
  readonly viewBank?: number;
  /** Only the pilot exposes throttle and a boost reservoir. */
  readonly drive?: Readonly<DriveReadout>;
  /** Accepted player stick/buttons at the last simulation boundary, not visual key animation. */
  readonly controls?: CockpitControls;
  /** Destination occurrence of an active scored NPC exchange. */
  readonly attackingSlot?: number;
  /** Delayed stage follower, when a wing is assigned to trail the player. */
  readonly pursuingSlot?: number;
  /** Actual hull contact; fully absorbed shield events do not set it. */
  readonly lastDamage?: CockpitDamage;
  /** Only a capital ship in the fleet game carries a field. */
  readonly shield?: number;
  /** Occurrence-local art roots, independent of the currently uploaded LOD. */
  readonly offline?: readonly string[];
  readonly integrity: number;
  readonly disabled: boolean;
}

/** One presentation cue. Launch spans position→end; a pass has no impact.
 * Other kinds use the affected instance ID, world contact and its normal. */
export interface SpaceEvent {
  readonly kind: "launch" | "hit" | "bump" | "disabled" | "pass";
  readonly id: string;
  readonly position: Vec3;
  readonly direction: Vec3;
  readonly end: Vec3;
  /** A scripted turn, distinct from a player command. */
  readonly exchange?: Exchange;
  readonly field?: boolean;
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
  /** World angular contribution of powered local +Z bank in radians/s. */
  autoBankRate = 0;
  private autoDirection = 1;
  private readonly maneuver = new FlightManeuver();
  readonly previousPosition = this.position.clone();
  readonly previousVelocity = this.velocity.clone();
  private readonly steering = new FlightSteering(this.axes[2], this.rotation);
  private readonly pendingTurn = Vector3.Zero();
  private readonly drive = createDrive();
  private stagePilot: {
    readonly motion: StageFlight;
    readonly point: Vector3;
    readonly tangent: Vector3;
    readonly bank: Quaternion;
  } | undefined;
  private staged = false;
  private stageWasAligned = false;
  private guided = false;
  private piloted = false;
  controls = restingControls;
  lastDamage?: CockpitDamage;
  attackingSlot: number | undefined;
  attackingUntil = 0;
  pursuingSlot: number | undefined;
  integrity = 1;
  shield = 0;
  capital = false;
  fixtures?: FixtureLedger;

  /** @param lanes - Authored NPC stage only. @param i - Non-player occurrence.
   * @param tick - Current fixed step. @param wake - Optional recorded lane, independent of the scoreboard. */
  stage(lanes: StageLanes, i: number, tick: number, wake?:PlayerWake) {
    const { motion, point, tangent, bank } = this.stagePilot ??= {
      motion: new StageFlight(),
      point: Vector3.Zero(),
      tangent: Vector3.Zero(),
      bank: Quaternion.Identity(),
    };
    this.staged = true;
    if (wake)wake.stamp(tick,point,tangent,bank);
    else lanes.sample(i, tick, point, tangent, bank);
    motion.step(
      point.subtractInPlace(this.position), tangent, bank, this.rotation,
      this.velocity, this.spin, this.tuning, this.capital, stepSeconds,
      this.fixtures?.coda(tick),
    );
    this.steering.stage(this.rotation);
    this.orient();
  }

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

  /** @param input - Local player commands; fleet actors stage separately.
   * Contacts and disabled hulls can coast and tumble under the same solver. */
  begin(input?: SpaceInput) {
    this.previousPosition.copyFrom(this.position);
    this.previousVelocity.copyFrom(this.velocity);
    this.steering.begin();
    this.stageWasAligned = this.staged && this.stagePilot?.motion.aligned === true && this.spin.lengthSquared() === 0;
    this.staged = false;
    const uninterrupted = this.guided;
    this.guided = this.piloted = !!input;
    if(input) {
      const a=this.controls, pitch=signed(input.pitch), yaw=signed(input.yaw), roll=signed(input.roll), throttle=Math.max(0,signed(input.throttle));
      if (a.pitch!==pitch || a.yaw!==yaw || a.roll!==roll || a.throttle!==throttle || a.brake!==input.brake || a.fire!==input.fire)
        this.controls={pitch,yaw,roll,throttle,brake:input.brake,fire:input.fire};
    } else this.controls=restingControls;
    if (!input) {
      this.helm.setAll(0);
      this.autoBankRate = 0;
      this.drive.autoRoll = false;
      this.maneuver.cancel();
      return;
    }
    const { turnRate } = this.tuning;
    const drive = this.drive;
    if (!uninterrupted)
      drive.speed = Math.max(0, Vector3.Dot(this.velocity, this.axes[2]));
    const braking = input.brake || input.throttle < 0;
    const manual = signed(input.roll);
    if (input.trick)
      this.maneuver.step(stepSeconds, { ...input.trick, blocked: braking || input.trick.blocked },
        !!input.autoRoll, drive.speed, drive.charge, turnRate, manual);
    driveTick(drive, input, this.tuning, stepSeconds, !!(input.pitch || input.yaw),
      input.trick ? this.maneuver.power : undefined);
    if (braking || drive.speed === 0) this.clearSteering();
    else {
      if (input.trick && this.maneuver.yawRate) {
        // From the transported pre-roll frame; the body twist does not bank
        // the drawn travel arc. The normal swept centre integrates each tick.
        this.pendingTurn.setAll(0);
        this.helm.x = this.helm.z = 0;
        this.helm.y = this.maneuver.yawRate;
      } else {
        steerTick(
          this.pendingTurn, this.helm, signed(input.pitch), signed(input.yaw),
          turnRate, 1, stepSeconds,
        );
      }
      const gain = -Math.expm1(-16 * stepSeconds);
      // Only the slow stick bank feeds the camera. With Alt, A/D can
      // choose the physical direction without adding a second, visible roll.
      const stick = drive.autoRoll ? 0 : turnRate * 0.36 * manual;
      this.helm.z = drive.autoRoll && input.trick ? 0 : this.helm.z + (stick - this.helm.z) * gain;
      if (input.trick) this.autoBankRate = this.maneuver.rollRate;
      else {
        // Direct legacy replays still express their original held bank rate.
        if (drive.autoRoll && manual) this.autoDirection = Math.sign(manual);
        const powered = this.autoDirection * Math.min(5.6, turnRate * 2.2);
        this.autoBankRate = drive.autoRoll ? this.autoBankRate + (powered - this.autoBankRate) * gain : 0;
      }
    }

    this.steering.drive(this.helm, stepSeconds, drive.speed, this.velocity);
  }

  /** Cancel stick momentum and a rest assist without altering attained speed. */
  clearSteering() {
    this.pendingTurn.setAll(0);
    this.helm.setAll(0);
    this.autoBankRate = 0;
    this.maneuver.cancel();
    this.drive.autoRoll = false;
    this.drive.assistLeft = 0;
  }

  /** Allow separation for the remainder of this swept tick. Preserve the
   * contact impulse for the solver; a live pilot stabilizes against tumble
   * instead of acquiring a permanent turn rate after clipping a wing. */
  impact() {
    this.guided = false;
    if (this.staged) this.stagePilot?.motion.contact(this.velocity, this.axes[2]);
    if (this.piloted) {
      this.spin.setAll(0);
      this.clearSteering();
      this.drive.mode = "cruise";
    }
  }

  /** @param arm - Cross product of the world contact offset and normal.
   * @returns The angular part of contact speed, including commanded turns. */
  spinAt(arm: Vector3) {
    return Vector3.Dot(this.spin, arm) + this.steering.contribution(this.helm, arm) +
      this.autoBankRate * Vector3.Dot(this.axes[2], arm);
  }

  /** @param dt - One angular substep; inertial spin remains in world space. */
  turn(dt: number) {
    if (this.autoBankRate || this.spin.lengthSquared() > 1e-16 || this.helm.lengthSquared() > 1e-14) {
      this.steering.turn(this.rotation, this.helm, this.spin, dt, this.autoBankRate);
      this.orient();
    }
  }

  /** @param t - Previous to current tick fraction.
   * @param pilot - Whether to expose the piloted drive snapshot.
   * @returns Independent display data with the swept velocity. */
  sample(t: number, pilot = false): SpacePose {
    const frame = this.steering.sample(t);
    const trick = pilot ? this.maneuver.sample(t) : undefined;
    const v = Vector3.Lerp(this.previousVelocity, this.velocity, t);
    const stagedForward = this.staged && this.stageWasAligned && this.stagePilot?.motion.aligned && this.spin.lengthSquared() === 0;
    if (this.guided || stagedForward) {
      // A display sample may lie between ticks. Interpolating world
      // components would bend its travel away from the interpolated nose.
      const from = this.previousVelocity.length();
      const to = stagedForward ? this.velocity.length() : this.drive.speed;
      const speed = from + (to - from) * t;
      const { x, y, z, w } = frame.steering;
      v.set(2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)).scaleInPlace(speed);
    }
    return {
      id: this.id,
      position: plain(Vector3.Lerp(this.previousPosition, this.position, t)),
      ...frame,
      ...(trick && { trick }),
      velocity: plain(v),
      speed: v.length(),
      ...(this.lastDamage && {lastDamage:this.lastDamage}),
      ...(this.attackingSlot!==undefined && {attackingSlot:this.attackingSlot}),
      ...(this.pursuingSlot!==undefined && {pursuingSlot:this.pursuingSlot}),
      ...(pilot && {controls:this.controls, drive: {
        throttle: this.drive.throttle, charge: this.drive.charge,
        mode: this.drive.mode, autoRoll: this.drive.autoRoll,
      } }),
      integrity: this.integrity,
      ...(this.capital && { shield: this.shield }),
      ...(this.fixtures && { offline: this.fixtures.disabled }),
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
    ship.impact();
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
  private pilot: Ship | undefined;
  /** Match time advances only with the actual fixed clock. */
  get elapsed() { return this.tick / 120; }
  private tick = 0;
  private nextFlash = 0;
  private clock: BattleClock | undefined;
  private wake:PlayerWake|undefined;

  /** Only the game roster has a win condition. */
  get verdict() {
    return this.clock?.verdict;
  }
  /** Live exchanges await a fixed number of ticks, not a renderer callback. */
  get pending() {
    return this.clock?.pending ?? 0;
  }

  /** @param bodies - Pilot first, then independently moving contacts.
   * @param onEvent - Optional post-step presentation callback.
   * @param contactMode - Rendered sessions resolve exact contacts out of
   * band. Tests of unrendered primitive worlds may still use the boxes.
   * @param battle - Optional validated cast in the same occurrence order.
   * No changes to the previous training rules without this argument. */
  constructor(
    bodies: readonly SpaceBody[],
    private readonly onEvent?: (event: SpaceEvent) => void,
    private readonly contactMode: "boxes" | "surfaces" = "boxes",
    private readonly battle?: Battle,
  ) {
    if (
      !bodies.length ||
      bodies.length > (battle ? battleLimit : maxShips) ||
      new Set(bodies.map((b) => b.id)).size !== bodies.length
    )
      throw RangeError("Invalid flight occurrences");
    this.initial = bodies.map((body) => {
      const ship = new Ship(body);
      return {
        ...ship.sample(1),
        profile: ship.tuning,
        ...(body.fixtures?.length && { fixtures: body.fixtures }),
        half: plain(ship.half),
        ...(body.contactShell && { contactShell: body.contactShell }),
        hits: ship.cells.map((c) => ({ center: plain(c.local), half: plain(c.half) })),
      };
    });
    this.reset();
  }

  /** Restore the owned, unmodified formation, including cue phase and damage. */
  reset(): void {
    this.ships = this.initial.map((s) => new Ship(s));
    const index = pilotSlot(this.battle);
    this.pilot = index === undefined ? undefined : this.ships[index];
    this.wake = this.battle && !this.battle.observe ? new PlayerWake() : undefined;
    this.clock = this.battle ? new BattleClock(this.battle, this.initial) : undefined;
    for (const [i, ship] of this.ships.entries()) {
      ship.capital = !!this.battle?.parts[i]?.capital;
      ship.shield = ship.capital ? 1 : 0;
      const labels = this.initial[i]?.fixtures;
      if (this.battle && ship.capital && labels?.length)
        ship.fixtures = new FixtureLedger(labels, this.battle.seed, i);
    }
    this.cooldown.clear();
    this.tick = this.nextFlash = 0;
    this.events.length = 0;
  }

  /** Pause discards unpublished pilot steering, not physical motion or charge. */
  clearSteering() {
    this.pilot?.clearSteering();
    if(this.pilot)this.pilot.controls=restingControls;
  }

  /** @param alpha - Display fraction from the host's fixed clock.
   * @returns Poses in input order, including retired bodies for display cleanup. */
  sample(alpha = 1): readonly SpacePose[] {
    if (!(alpha >= 0 && alpha <= 1)) throw RangeError("Invalid space interpolation");
    return this.ships.map((s) => s.sample(alpha, s === this.pilot));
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
      (input.boostHeld !== undefined && typeof input.boostHeld !== "boolean") ||
      (input.autoRoll !== undefined && typeof input.autoRoll !== "boolean") ||
      (input.trick !== undefined && (typeof input.trick.blocked !== "boolean" ||
        !Number.isSafeInteger(input.trick.presses) || input.trick.presses < 0 || input.trick.presses > 2)) ||
      typeof input.fire !== "boolean"
    )
      throw RangeError("Invalid flight step");
    const pilot = this.pilot;
    this.clock?.lanes.advance(this.tick, this.ships);
    if(pilot)this.wake?.record(this.tick,pilot);
    const trailing=this.wake?.active(this.tick,this.ships,!!this.verdict);
    let slices = 1;
    for (const [i, ship] of this.ships.entries()) {
      if (this.tick >= ship.attackingUntil) ship.attackingSlot=undefined;
      ship.begin(ship === pilot && ship.integrity > 0 && !this.verdict ? input : undefined);
      ship.pursuingSlot=i===trailing?0:undefined;
      if (ship !== pilot && this.clock && ship.integrity) ship.stage(this.clock.lanes, i, this.tick, i===trailing?this.wake:undefined);
      const sweepAngle = (ship.helm.length() + ship.spin.length() + Math.abs(ship.autoBankRate)) * dt;
      slices = Math.max(slices, Math.min(4, Math.ceil(sweepAngle / 0.012)));
    }
    for (let i = 0; i < slices; i++) {
      for (const ship of this.ships) ship.turn(dt / slices);
      this.translate(dt / slices);
    }
    this.clock?.step(this.tick, this.ships, this.announce, this.settle);
    if (pilot && !this.verdict && pilot.integrity > 0 && input.fire && this.tick >= this.nextFlash)
      this.flash(pilot, input.visualOnly === true);
    this.tick++;
    if (this.events.length) {
      const queue = this.events.splice(0);
      for (const event of queue) this.onEvent?.(event);
    }
  }

  /** @param cue - New scripted beat, with positions only for the renderer. */
  private readonly announce = (cue: Exchange) => {
    const actor = this.ships[cue.from],
      receiver = this.ships[cue.to];
    const a = this.battle?.parts[cue.from],
      b = this.battle?.parts[cue.to];
    if (!actor || !receiver || !a || !b) return;
    if(this.battle && cue.to===0 && this.pilot===receiver)this.wake?.invite(cue.from,this.tick,this.battle,receiver,actor);
    actor.attackingSlot = cue.to;
    actor.attackingUntil = this.tick + Math.round(cue.duration * 120);
    const position = plain(mark(actor, a.light ?? a.mark));
    this.events.push({
      kind: "launch",
      id: actor.id,
      position,
      end: plain(mark(receiver, (cue.markIndex!==undefined?b.hullMarks?.[cue.markIndex]?.point:undefined)??b.mark)),
      direction: { x: 0, y: 1, z: 0 },
      exchange: cue,
    });
  };
  /** @param cue - Single score operation; neither missing a render frame nor
   * presenting extra frames can make an action count twice. */
  private readonly settle = (cue: Exchange) => {
    const actor = this.ships[cue.to],
      slot = this.battle?.parts[cue.to];
    if (!actor?.integrity || !slot) return;
    const selectedMark=cue.markIndex===undefined?undefined:slot.hullMarks?.[cue.markIndex];
    const point = mark(actor, selectedMark?.point??slot.mark);
    if (cue.pass) {
      // A terminal story marker, not an impact. Preserve the original HP
      // and leave cut, field, spark, smoke and debris code entirely alone.
      const at = plain(point);
      this.events.push({
        kind: "pass", id: actor.id, position: at, end: at,
        direction: { x: 0, y: 0, z: 0 }, exchange: cue,
      });
      return;
    }
    const normal = point.subtract(actor.position).normalize();
    this.damage(actor, "hit", point, normal, cue.loss, cue,selectedMark?.part);
  };
  /** @param dt - Translate to the next contact in the interval, solve and repeat.
   * Bound the number of simultaneous contacts. Saturation keeps a safe partial
   * advance instead of teleporting through untested cells. */
  private translate(dt: number) {
    let remaining = dt;
    for (let pass = 0; pass < 10 && remaining > 0; pass++) {
      let first: { a: Ship; b: Ship; contact: Contact } | undefined;
      for (const [i, a] of this.ships.entries()) {
        // Wing lanes are animated set pieces, not an N² crowd solver.
        // Keep the exact same swept contact with each player-facing body.
        if (this.clock && a !== this.pilot) break;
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
  private flash(source: Ship, visualOnly: boolean) {
    this.nextFlash =
      this.tick + Math.max(1, Math.ceil(source.tuning.emission.period / stepSeconds));
    const axis = source.axes[2];
    const start = source.position.add(axis.scale(source.half.z));
    let length = 10_000;
    let hit: { body: Ship; normal: Vector3 } | undefined;
    if (this.contactMode === "boxes")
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
    if (hit && !visualOnly) this.surfaceLoss(hit.body, end, hit.normal);
  }

  /** @param index - Approved remote occurrence.
   * @param position - Exact current rendered point. @param normal - Surface normal.
   * @param owner - Already picked semantic surface owner (battle only).
   * The accepted event goes through the same post-step queue as a bump.
   * No frame-bound mesh edits or state changes inside worker callbacks. */
  confirm(index: number, position: Vector3, normal: Vector3, owner?: string) {
    const body = this.ships[index];
    if (!this.pilot || this.contactMode !== "surfaces" || index < 1 || !body?.integrity || this.verdict) return;
    if (this.battle?.parts[index]?.ally) return;
    this.surfaceLoss(body, position, normal, owner);
  }

  /** @param body - Existing occurrence. @param end - Confirmed game contact.
   * @param normal - Display normal. @param owner - Exact source part, if known. */
  private surfaceLoss(body: Ship, end: Vector3, normal: Vector3, owner?: string) {
    // A capital model must not vanish after a fighter-sized handful of
    // game cues. The pack's mass is an authored relative class, not kg.
    const grade = Math.max(0, Math.log2(body.tuning.mass / 4));
    const durability = 1 + Math.min(20, grade * grade * 0.6);
    // Battle damage has its own explicit shield and class instead of using
    // mass a second time (which would make heavy profiles practically immortal).
    this.damage(body, "hit", end, normal, this.battle ? 0.22 : 0.2 / durability, undefined, owner);
  }

  /** @param ship - Affected occurrence. @param kind - Effect origin.
   * @param at - World contact. @param n - Outward surface direction.
   * @param loss - Arcade fraction, not fracture energy. Disable once.
   * @param exchange - Optional NPC turn, used to distinguish HUD feedback.
   * @param owner - Existing surface label. Never inferred from a score or position. */
  private damage(
    ship: Ship,
    kind: "hit" | "bump",
    at: Vector3,
    n: Vector3,
    loss: number,
    exchange?: Exchange,
    owner?: string,
  ) {
    if (this.verdict || !ship.integrity) return;
    const part = this.battle?.parts[this.ships.indexOf(ship)];
    const charge = part && debit(part, ship.shield, loss);
    if (charge) {
      ship.shield = charge.shield;
      loss = charge.hull;
      // Read the receipt, not the resulting shield: the last shield event
      // is still fully absorbed. The optional mesh worker is not a second turn.
      if (owner && kind === "hit") ship.fixtures?.apply(owner, charge, this.tick);
    }
    const position = plain(at);
    const event = {
      id: ship.id,
      position,
      end: position,
      direction: plain(n),
      ...(charge?.field && { field: true }),
      ...(exchange && { exchange }),
    };
    if(loss>0){
      const p=cockpitLocal(at.subtract(ship.position),ship.rotation);
      ship.lastDamage={local:{x:signed(p.x/ship.half.x),y:signed(p.y/ship.half.y),z:signed(p.z/ship.half.z)},
        ...(owner && {part:owner}), time:this.elapsed};
    }
    ship.integrity = Math.max(0, ship.integrity - loss);
    if (ship.integrity < 1e-8) ship.integrity = 0;
    this.events.push({ ...event, kind });
    if (!ship.integrity) this.events.push({ ...event, kind: "disabled" });
  }
}
