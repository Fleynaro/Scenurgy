import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { ShapeCastResult } from "@babylonjs/core/Physics/shapeCastResult";
import {
  PhysicsEventType,
  PhysicsMotionType,
} from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import type { IPhysicsCollisionEvent } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { PhysicsShapeBox } from "@babylonjs/core/Physics/v2/physicsShape";
import type { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import type { Scene } from "@babylonjs/core/scene";
import type { DriveGround, GroundBlock } from "./contact";
import { damageHit, type DriveDamageHit } from "./physics-damage";
import type { DriveImpact, DriveRig } from "./physics-contract";

interface Obstacle {
  readonly body: PhysicsBody;
  readonly shape: PhysicsShapeBox;
  readonly source: GroundBlock;
  quietUntil: number;
}

/** @param a - Last installed record. @param b - Candidate after a page swap.
 * @returns Whether streamed contact stock really is unchanged. Stable IDs
 * alone must not keep an obsolete collision shape installed. */
function equal(a: GroundBlock, b: GroundBlock): boolean {
  return (
    a === b ||
    (a.x === b.x &&
      a.z === b.z &&
      a.yMin === b.yMin &&
      a.yMax === b.yMax &&
      a.halfWidth === b.halfWidth &&
      a.halfLength === b.halfLength &&
      a.yaw === b.yaw &&
      a.breakSpeed === b.breakSpeed)
  );
}

/** Native oriented prisms near a single moving chassis; no render meshes or
 * scene-wide pair scans. One-shot displacement is scoped to this ride. */
export class Roadside {
  private readonly active = new Map<string, Obstacle>();
  private readonly sources = new Map<PhysicsBody, GroundBlock>();
  private readonly wanted = new Map<string, GroundBlock>();
  private readonly broken = new Set<string>();
  private readonly events = new Map<string, DriveImpact>();
  private readonly from = new ShapeCastResult();
  private readonly to = new ShapeCastResult();
  private readonly end = new Vector3();
  private readonly impulse = new Vector3();
  private readonly velocity = new Vector3();
  private readonly inverse = Quaternion.Identity();
  private readonly contactPoint = new Vector3();
  private readonly inward = new Vector3();
  private step = 0;
  private firstReleaseSpeed = Infinity;

  /** @param scene - Private non-rendered scene.
   * @param plugin - The very same plugin that advances the car.
   * @param car - Sole dynamic body. @param origin - Mutable native basis.
   * @param rig - Installed vehicle bounds for localised contact damage.
   * @param notify - Game's post-step effects sink. */
  constructor(
    private readonly scene: Scene,
    private readonly plugin: HavokPlugin,
    private readonly car: PhysicsBody,
    private readonly origin: Vector3,
    private readonly rig: DriveRig,
    private readonly notify: (event: DriveImpact) => void,
  ) {
    car.setCollisionCallbackEnabled(true);
    car.getCollisionObservable().add((event) => {
      this.contact(event);
    });
  }

  /** @param id - Stable world occurrence, not a part key.
   * @returns Whether the game's one-shot release already happened. */
  hasBroken(id: string): boolean {
    return this.broken.has(id);
  }

  /** @param obstacle - Owned static prism. Disposes body before shape. */
  private remove(obstacle: Obstacle): void {
    const { body, shape, source } = obstacle;
    this.sources.delete(body);
    this.active.delete(source.id);
    body.dispose();
    shape.dispose();
    body.transformNode.dispose();
  }

  /** Leave no stale body after a teleport, basis shift or shutdown.
   * Do not resurrect intentionally displaced stock. */
  clear(): void {
    for (const old of this.active.values()) this.remove(old);
    this.events.clear();
    this.wanted.clear();
  }

  /** @param ground - Current frame's read-only spatial query.
   * @param reach - Radius covering chassis, next step and churn padding.
   * @returns False on malformed or over-budget data. Never take an arbitrary
   * prefix and let the car drive through the missing obstacles. */
  stage(ground: DriveGround, reach: number): boolean {
    const at = this.car.transformNode.position;
    this.wanted.clear();
    const admission = { blocked: false };
    ground.nearby(this.origin.x + at.x, this.origin.z + at.z, reach, (p) => {
      if (admission.blocked || this.broken.has(p.id)) return;
      if (
        this.wanted.size >= 64 ||
        !p.id ||
        !Number.isFinite(p.x + p.z + p.yMin + p.yMax + p.yaw + p.halfWidth + p.halfLength) ||
        !(p.yMax > p.yMin && p.halfWidth > 0 && p.halfLength > 0) ||
        (p.breakSpeed !== undefined && !(p.breakSpeed > 0 && Number.isFinite(p.breakSpeed)))
      ) {
        admission.blocked = true;
        return;
      }
      if (p.yMax >= this.origin.y + at.y - reach && p.yMin <= this.origin.y + at.y + reach)
        this.wanted.set(p.id, p);
    });
    if (admission.blocked) return false;
    for (const old of this.active.values()) {
      const current = this.wanted.get(old.source.id);
      if (!current || !equal(old.source, current)) this.remove(old);
    }
    this.firstReleaseSpeed = Infinity;
    for (const p of this.wanted.values()) {
      if (p.breakSpeed !== undefined)
        this.firstReleaseSpeed = Math.min(this.firstReleaseSpeed, p.breakSpeed);
      if (this.active.has(p.id)) continue;
      const node = new TransformNode("ride:stock", this.scene);
      node.position.set(
        p.x - this.origin.x,
        0.5 * (p.yMax + p.yMin) - this.origin.y,
        p.z - this.origin.z,
      );
      node.rotationQuaternion = Quaternion.RotationYawPitchRoll(p.yaw, 0, 0);
      const shape = new PhysicsShapeBox(
        Vector3.Zero(),
        Quaternion.Identity(),
        new Vector3(2 * p.halfWidth, p.yMax - p.yMin, 2 * p.halfLength),
        this.scene,
      );
      const body = new PhysicsBody(node, PhysicsMotionType.STATIC, false, this.scene);
      body.shape = shape;
      this.active.set(p.id, { body, shape, source: p, quietUntil: 0 });
      this.sources.set(body, p);
    }
    return true;
  }

  /** @param obstacle - Oriented prism opposite the chassis.
   * @param rotation - Solver basis at contact. For aligned box faces
   * Havok can return either extreme of the same contact patch. Centre
   * that overlap to avoid a flush wall randomly bending only one wheel.
   * Preserve the observed corner for oblique or rolled contacts. */
  private patchCentre(obstacle: GroundBlock, rotation: Quaternion) {
    if (Math.abs(rotation.x) + Math.abs(rotation.z) > 0.08) return;
    const pos = this.car.transformNode.position;
    const closest = this.contactPoint,
      { halfWidth, halfLength, height } = this.rig;
    if (Math.max(Math.abs(this.inward.x), Math.abs(this.inward.z)) < 0.9998) return;
    const yaw = 2 * Math.atan2(rotation.y, rotation.w);
    const s = Math.abs(Math.sin(obstacle.yaw - yaw)),
      c = Math.abs(Math.cos(obstacle.yaw - yaw));
    if (Math.max(s, c) < 0.9998) return;
    const x = obstacle.x - this.origin.x - pos.x,
      z = obstacle.z - this.origin.z - pos.z;
    const lateral = Math.abs(this.inward.z) > 0.5;
    const mid = lateral
      ? x * Math.cos(yaw) - z * Math.sin(yaw)
      : x * Math.sin(yaw) + z * Math.cos(yaw);
    const half = lateral
      ? c * obstacle.halfWidth + s * obstacle.halfLength
      : s * obstacle.halfWidth + c * obstacle.halfLength;
    const edge = lateral ? halfWidth : halfLength;
    const start = Math.max(-edge, mid - half),
      end = Math.min(edge, mid + half);
    // Only a genuinely broad overlap is ambiguous. Keep the native
    // height and tangential location of kerbs, posts and glancing blows.
    if (end - start < edge || obstacle.yMax - obstacle.yMin < 0.65 * height) return;
    closest[lateral ? "x" : "z"] = (start + end) / 2;
    const bottom = obstacle.yMin - this.origin.y - pos.y,
      top = obstacle.yMax - this.origin.y - pos.y;
    const lo = Math.max(0.1 * height, bottom),
      hi = Math.min(height, top);
    if (hi > lo) closest.y = (hi + lo) / 2;
  }

  /** @param b - Installed stock. @param at - Native contact point.
   * @param normal - Native surface normal. Ignore vertical-only support.
   * @returns The closing hit copied out of transient plugin buffers. */
  private hit(b: GroundBlock, at: Vector3, normal: Vector3): DriveImpact | undefined {
    const length = Math.hypot(normal.x, normal.z);
    if (length < 0.25) return;
    const center = this.car.transformNode.position;
    const sign = (center.x - at.x) * normal.x + (center.z - at.z) * normal.z >= 0 ? 1 : -1;
    const nx = (normal.x * sign) / length,
      nz = (normal.z * sign) / length;
    const speed = -(this.velocity.x * nx + this.velocity.z * nz);
    if (speed < 0.25) return;
    const broken =
      b.breakSpeed !== undefined &&
      speed >= b.breakSpeed &&
      this.broken.size + this.events.size < 256;
    // Both contact APIs use the same rebased scene. Localise before
    // publishing: neither a lease swap nor a delayed draw can shift a dent.
    const rotation = this.car.transformNode.rotationQuaternion;
    const world = {
      id: b.id,
      x: this.origin.x + at.x,
      z: this.origin.z + at.z,
      nx,
      nz,
      speed,
      broken,
    };
    if (!rotation) return world;
    rotation.conjugateToRef(this.inverse);
    at.subtractToRef(center, this.contactPoint).applyRotationQuaternionToRef(
      this.inverse,
      this.contactPoint,
    );
    this.inward.set(nx, 0, nz).applyRotationQuaternionToRef(this.inverse, this.inward);
    this.patchCentre(b, rotation);
    const vehicle = damageHit(this.rig, this.contactPoint, this.inward, speed, broken);
    return vehicle ? { ...world, vehicle } : world;
  }

  /** @param event - Native collision begin. Havok may emit several points
   * for a single face. Keep the strongest; never mutate bodies in callbacks. */
  private contact(event: IPhysicsCollisionEvent): void {
    if (event.type !== PhysicsEventType.COLLISION_STARTED || !event.point || !event.normal) return;
    const b = this.sources.get(event.collidedAgainst);
    if (!b) return;
    const e = this.hit(b, event.point, event.normal);
    // A rebound can briefly leave and re-enter the same manifold. Treat
    // solver chatter as one episode without suppressing a one-shot release.
    const stock = this.active.get(b.id);
    if (stock && stock.quietUntil > this.step && !e?.broken) return;
    const prev = this.events.get(b.id);
    if (e && (!prev || e.speed > prev.speed)) this.events.set(b.id, e);
  }

  /** @param dt - One native timestep. @param kg - Chassis mass.
   * Sweep the actual oriented chassis one step against nearby props before
   * solver contact so a released prop does not stop the car like a wall.
   * Fixed obstacles and subsequent contacts stay in V2's solver. */
  anticipate(dt: number, kg: number): void {
    this.step++;
    if (!this.active.size) return;
    this.car.getLinearVelocityToRef(this.velocity);
    // A normal closing speed cannot exceed total speed. Fixed stock still
    // receives native contact events; it needs no extra predictive shape cast.
    if (this.broken.size >= 256 || this.velocity.lengthSquared() < this.firstReleaseSpeed ** 2)
      return;
    const { position, rotationQuaternion } = this.car.transformNode;
    const shape = this.car.shape;
    if (!shape || !rotationQuaternion || this.velocity.lengthSquared() < 0.0625) return;
    this.end.copyFrom(position);
    this.velocity.scaleAndAddToRef(dt, this.end);
    this.plugin.shapeCast(
      {
        shape,
        rotation: rotationQuaternion,
        startPosition: position,
        endPosition: this.end,
        shouldHitTriggers: false,
        ignoreBody: this.car,
      },
      this.from,
      this.to,
    );
    if (!this.to.hasHit || !this.to.body) return;
    const b = this.sources.get(this.to.body);
    if (!b || b.breakSpeed === undefined) return;
    const event = this.hit(b, this.to.hitPoint, this.to.hitNormal);
    const old = this.active.get(b.id);
    if (!event?.broken || !old) return;
    this.remove(old);
    this.events.set(b.id, event);
    this.impulse.set(event.nx, 0, event.nz).scaleInPlace(0.12 * kg * event.speed);
    this.car.applyImpulse(this.impulse, this.to.hitPoint);
  }

  /** @param id - This obstacle. @param hit - Its strongest contact.
   * @returns Whether a stronger (or deterministically earlier) contact
   * covers this exact patch. Adjoining building proxies must not multiply
   * a strike at a seam. At most 64 proxies, never invoked without hits. */
  private duplicate(id: string, hit: DriveDamageHit): boolean {
    for (const other of this.events.values()) {
      const candidate = other.vehicle;
      if (
        !candidate ||
        candidate.severity < hit.severity ||
        (candidate.severity === hit.severity && other.id >= id)
      )
        continue;
      const range = 0.5 * Math.min(candidate.radius, hit.radius);
      if (
        (candidate.x - hit.x) ** 2 + (candidate.z - hit.z) ** 2 < range ** 2 &&
        candidate.nx * hit.nx + candidate.nz * hit.nz > 0.85
      )
        return true;
    }
    return false;
  }

  /** Publish only after the step; host may now retire each occurrence. */
  publish(): void {
    for (const hit of this.events.values()) {
      if (hit.broken) {
        const old = this.active.get(hit.id);
        if (old) this.remove(old);
        this.broken.add(hit.id);
      }
      const stock = this.active.get(hit.id);
      if (stock) stock.quietUntil = this.step + 30;
      if (this.events.size > 1 && hit.vehicle) {
        const { vehicle, ...stockHit } = hit;
        this.notify(this.duplicate(hit.id, vehicle) ? stockHit : hit);
      } else this.notify(hit);
    }
    this.events.clear();
  }
}
