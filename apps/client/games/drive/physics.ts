import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import {
  PhysicsActivationControl,
  PhysicsMotionType,
  PhysicsPrestepType,
} from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { PhysicsShapeBox } from "@babylonjs/core/Physics/v2/physicsShape";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Scene } from "@babylonjs/core/scene";
import HavokPhysics from "@babylonjs/havok";
import type { DriveGround } from "./contact";
import { accumulateDamage } from "./physics-damage";
import { Roadside } from "./physics-blocks";
import { calibrate, contactReach } from "./physics-contract";
import type {
  DriveImpact,
  DriveInput,
  DrivePose,
  DriveRig,
  DriveSpawn,
  DriveTuning,
} from "./physics-contract";
import { Tyres } from "./physics-tyres";

export type {
  DriveImpact,
  DriveInput,
  DrivePose,
  DriveRig,
  DriveSpawn,
  DriveTuning,
} from "./physics-contract";

/** @param spawn - World-space unladen reference at the approved spawn.
 * @returns A neutral sample, never a reference to mutable native state. */
function parked(spawn: DriveSpawn): DrivePose {
  const { x, y, z, yaw } = spawn;
  if (![x, y, z, yaw].every(Number.isFinite)) throw Error("Invalid drive spawn");
  return {
    x,
    y,
    z,
    yaw,
    pitch: 0,
    roll: 0,
    speed: 0,
    distanceMetres: 0,
    steering: 0,
    compressionMetres: {},
  };
}

/** @param angle - Wrapped Euler angle. @param reference - Previous unwrapped sample.
 * @returns Nearest equivalent angle; crossing π must not spin the camera. */
function nearest(angle: number, reference: number): number {
  return angle + Math.round((reference - angle) / (2 * Math.PI)) * 2 * Math.PI;
}

/** One disposable, private game adapter, not a second World or an independent
 * rigid-body solver. Babylon V2/Havok owns gravity, inertia, orientation,
 * integration, hard contacts and friction against installed static stock.
 * Only gameplay wheel forces and metadata-driven release live above V2. */
export class DrivePhysics {
  private readonly blocks: Roadside;
  private readonly tyres: Tyres;
  private readonly chassis: PhysicsBody;
  private readonly dynamic: PhysicsBody[];
  private readonly shape: PhysicsShapeBox;
  private readonly node: TransformNode;
  private readonly origin = new Vector3();
  private readonly linear = new Vector3();
  private readonly euler = new Vector3();
  private readonly rotation = Quaternion.Identity();
  private readonly reach: number;
  private previous: DrivePose;
  private current: DrivePose;
  private retired = false;

  /** @param rig - Metre calibration from this installed vehicle.
   * @param spawn - Dry, clear ground pose supplied by the contact adapter.
   * @param onImpact - Post-step observer, never called on a held step.
   * @param tuning - Optional handling parameters outside the visual recipe.
   * @param wasmBinary - Optional preloaded pinned WASM bytes for headless runs.
   * @returns A session requiring dispose(), even if launch was cancelled.
   * Unsupported native physics rejects; there is no flat-world fallback. */
  static async create(
    rig: DriveRig,
    spawn: DriveSpawn,
    onImpact: (hit: DriveImpact) => void = () => undefined,
    tuning: Partial<DriveTuning> = {},
    wasmBinary?: ArrayBuffer,
  ): Promise<DrivePhysics> {
    const recipe = structuredClone(rig);
    const tune = calibrate(recipe, tuning);
    const start = parked(spawn);
    const hk = await HavokPhysics(wasmBinary ? { wasmBinary } : undefined);
    const engine = new NullEngine();
    const scene = new Scene(engine, { virtual: true });
    scene.useRightHandedSystem = true;
    const plugin = new HavokPlugin(true, hk);
    try {
      if (!scene.enablePhysics(new Vector3(0, -9.81, 0), plugin))
        throw Error("Could not activate Havok V2");
      return new DrivePhysics(recipe, tune, start, onImpact, engine, scene, plugin);
    } catch (error) {
      if (!scene.getPhysicsEngine()) plugin.dispose();
      scene.dispose();
      engine.dispose();
      throw error;
    }
  }

  /** @param rig - Validated stock. @param tune - Calibrated game response.
   * @param start - Spawn. @param onImpact - Post-step sink.
   * @param engine - Never used for rendering. @param scene - No visual nodes.
   * @param plugin - Sole owner of fixed-step native integration. */
  private constructor(
    rig: DriveRig,
    private readonly tune: DriveTuning,
    start: DrivePose,
    onImpact: (hit: DriveImpact) => void,
    private readonly engine: NullEngine,
    private readonly scene: Scene,
    private readonly plugin: HavokPlugin,
  ) {
    this.current = this.previous = start;
    this.node = new TransformNode("ride:chassis", scene);
    this.node.rotationQuaternion = this.rotation;
    this.chassis = new PhysicsBody(this.node, PhysicsMotionType.DYNAMIC, false, scene);
    // One conservative game hull excluding the gap below the body. Native
    // contact occurs with actual nearby proxies; tyres own the ground plane.
    this.shape = new PhysicsShapeBox(
      new Vector3(0, rig.height * 0.55, 0),
      Quaternion.Identity(),
      new Vector3(2 * rig.halfWidth, 0.9 * rig.height, 2 * rig.halfLength),
      scene,
    );
    this.chassis.shape = this.shape;
    // Equal spring shares require the weight line through the support
    // centroid, not the hull centre. Otherwise a third axle pitches a bus
    // at rest and an outrigger can never carry a rider's weight. The
    // legacy four-corner port retains its mass datum and designed rake.
    const massCentre = new Vector3(0, rig.height * 0.36, 0);
    if (rig.handling || rig.wheels.length !== 4) {
      for (const w of rig.wheels) {
        massCentre.x += w.x / rig.wheels.length;
        massCentre.z += w.z / rig.wheels.length;
      }
    }
    this.chassis.setMassProperties({
      mass: tune.massKg,
      centerOfMass: massCentre,
    });
    this.chassis.setAngularDamping(0.45);
    plugin.setActivationControl(this.chassis, PhysicsActivationControl.ALWAYS_ACTIVE);
    plugin.setVelocityLimits(72, 10);
    this.dynamic = [this.chassis];
    const rollInertia = rig.balance ? this.chassis.getMassProperties().inertia?.z : 0;
    if (rig.balance && !(rollInertia && rollInertia > 0)) throw Error("Missing roll inertia");
    this.tyres = new Tyres(rig, tune, massCentre, (rollInertia ?? 0) * tune.massKg);
    this.blocks = new Roadside(scene, plugin, this.chassis, this.origin, rig, (hit) => {
      // V2 has finished and the native impact manifold was reduced to a
      // single stamp per obstacle. The next admitted tick sees the new wear.
      if (hit.vehicle)
        this.current = {
          ...this.current,
          damage: accumulateDamage(rig, this.current.damage, hit.vehicle),
        };
      onImpact(hit);
    });
    // At 120Hz, 72m/s covers 60cm. A two-metre apron also covers
    // rotation and avoids repeatedly cooking stock at a grazing contact.
    this.reach = contactReach(rig);
    this.reset(start);
  }

  /** Float32 in the native scene, absolute doubles at the world boundary.
   * Reset the coordinate frame, retaining velocities, wear and odometer. */
  private rebase(): void {
    this.blocks.clear();
    this.origin.addInPlace(this.node.position);
    this.node.position.setAll(0);
    this.chassis.setPrestepType(PhysicsPrestepType.TELEPORT);
    this.plugin.setPhysicsBodyTransformation(this.chassis, this.node);
    this.chassis.setPrestepType(PhysicsPrestepType.DISABLED);
  }

  /** @param spawn - Approved respawn. Clear vehicle wear and motion,
   * not the session's displaced scenery. A mere rebase never repairs. */
  reset(spawn: DriveSpawn): void {
    if (this.retired) throw Error("Drive physics is disposed");
    this.current = this.previous = parked(spawn);
    this.origin.set(spawn.x, spawn.y, spawn.z);
    this.node.position.setAll(0);
    Quaternion.RotationYawPitchRollToRef(spawn.yaw, 0, 0, this.rotation);
    this.rebase();
    this.linear.setAll(0);
    this.chassis.setLinearVelocity(this.linear);
    this.chassis.setAngularVelocity(this.linear);
  }

  /** Freeze the current parked pose without repairing or losing wheel phase. */
  park(): void {
    if (this.retired) throw Error("Drive physics is disposed");
    this.linear.setAll(0);
    this.chassis.setLinearVelocity(this.linear);
    this.chassis.setAngularVelocity(this.linear);
    this.current = this.previous = { ...this.current, speed: 0 };
  }

  /** @param id - Stable occurrence key.
   * @returns Whether this prop is gone, including after a reset or page swap. */
  hasBroken(id: string): boolean {
    return this.blocks.hasBroken(id);
  }

  /** @param dt - 1/120 seconds from the bounded fixed clock.
   * @param input - Latest controls. @param ground - One admitted snapshot.
   * @returns False for a held frontier, without advancing the vehicle. */
  step(dt: number, input: DriveInput, ground: DriveGround): boolean {
    if (this.retired) throw Error("Drive physics is disposed");
    if (dt !== 1 / 120 || !Number.isFinite(input.throttle + input.steering + (input.brake ?? 0)))
      throw Error("Invalid drive step");
    const at = this.node.position;
    // Wheel centres alone would let the nose enter an unloaded page. Bound
    // the entire next sweep against the same lease as the obstacle query.
    if (ground.covers && !ground.covers(this.current.x, this.current.z, this.reach)) return false;
    if (at.lengthSquared() > 96 * 96) this.rebase();
    if (
      !this.tyres.read(ground, this.origin, at, this.rotation) ||
      !this.blocks.stage(ground, this.reach)
    )
      return false;
    const compressionMetres: Record<string, number> = {};
    this.chassis.getLinearVelocityToRef(this.linear);
    const steering = this.tyres.apply(
      dt,
      this.chassis,
      this.linear,
      input,
      this.current.steering,
      compressionMetres,
      this.origin.y,
      this.current.damage,
    );
    this.blocks.anticipate(dt, this.tune.massKg);
    // This scene is deliberately never rendered: one clock, one V2 step.
    // Static transforms never need sync back to JavaScript.
    this.plugin.executeStep(dt, this.dynamic);
    this.rotation.toEulerAnglesToRef(this.euler);
    this.chassis.getLinearVelocityToRef(this.linear);
    const speed = this.tyres.speed(this.linear);
    this.previous = this.current;
    this.current = {
      x: this.origin.x + at.x,
      y: this.origin.y + at.y,
      z: this.origin.z + at.z,
      yaw: nearest(this.euler.y, this.previous.yaw),
      pitch: this.euler.x,
      roll: nearest(this.euler.z, this.previous.roll),
      speed,
      steering,
      ...(this.previous.damage && { damage: this.previous.damage }),
      distanceMetres: this.previous.distanceMetres + 0.5 * (this.previous.speed + speed) * dt,
      compressionMetres,
    };
    this.blocks.publish();
    return true;
  }

  /** @param alpha - Fraction [0,1] between the last two committed frames.
   * @returns Stable snapshot for graphics, camera and mechanism telemetry. */
  sample(alpha = 1): DrivePose {
    if (!(alpha >= 0 && alpha <= 1)) throw Error("Invalid drive interpolation");
    const a = this.previous,
      b = this.current;
    if (alpha === 1) return b;
    if (alpha === 0 && a.damage === b.damage) return a;
    const blend = (x: number, y: number) => x + (y - x) * alpha;
    const compressionMetres: Record<string, number> = {};
    for (const id in b.compressionMetres)
      compressionMetres[id] = blend(a.compressionMetres[id] ?? 0, b.compressionMetres[id] ?? 0);
    return {
      x: blend(a.x, b.x),
      y: blend(a.y, b.y),
      z: blend(a.z, b.z),
      yaw: blend(a.yaw, b.yaw),
      pitch: blend(a.pitch, b.pitch),
      roll: blend(a.roll, b.roll),
      speed: blend(a.speed, b.speed),
      steering: blend(a.steering, b.steering),
      distanceMetres: blend(a.distanceMetres, b.distanceMetres),
      compressionMetres,
      ...(b.damage && { damage: b.damage }),
    };
  }

  /** Idempotent teardown: native bodies before shapes and scene. */
  dispose(): void {
    if (this.retired) return;
    this.retired = true;
    this.blocks.clear();
    this.chassis.dispose();
    this.shape.dispose();
    this.node.dispose();
    this.scene.dispose();
    this.engine.dispose();
  }
}
