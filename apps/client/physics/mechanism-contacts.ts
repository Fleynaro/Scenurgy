import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { PhysicsShapeBox } from "@babylonjs/core/Physics/v2/physicsShape";
import type { Scene } from "@babylonjs/core/scene";
import { mechanismOutputFraction } from "@scenurgy/asset-runtime/mechanisms";
import type { MechanismPose } from "@scenurgy/asset-runtime/mechanisms";
import { applyPose, composePoses, rotateVector, validateLocalPose } from "@scenurgy/asset-sdk";
import type { AssetBounds, AssetConstruction, AssetPart, LocalPose } from "@scenurgy/asset-sdk";
import { validateMechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import type { MechanismManifest, MechanismOutput } from "@scenurgy/asset-sdk/mechanisms";
import { ContractFault } from "@scenurgy/contracts";
import type { LocalId, Vec3 } from "@scenurgy/contracts";

const identity: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
const maxRecords = 8192;
const maxBodies = 128;
const maxCoordinate = 32768;
const nativeError = 0.005;

export interface MechanismContactSource {
  /** Trusted immutable recipe data, not a ray pick or mesh AABB. */
  readonly construction: Pick<AssetConstruction, "parts" | "colliders">;
  readonly mechanisms: MechanismManifest;
  /** Fixed placement of this asset in the host's local right-handed physics frame. */
  readonly placement: LocalPose;
  /** Host-certified bounded attachment volume. Out-of-volume poses fail closed. */
  readonly bounds: AssetBounds;
  /** Absolute current model-space deltas from the SDK, including cold restore. */
  readonly initialPoses: readonly MechanismPose[];
}

export interface MechanismContactLease {
  /** Prevent double ownership: the host must exclude these exact colliders from any static lease. */
  readonly colliderIds: readonly LocalId[];
  /** Owner tag on native body hits. Not a certificate of physical query coverage. */
  colliderOf(body: PhysicsBody): LocalId | undefined;
  /** Validate body and shape identity before a host publishes composite coverage. */
  intact(): boolean;
  /** Unknown/multiaxis sweeps fail closed. Check the complete travel envelope
   * before accepting motion while an upright actor is nearby. */
  clearForActor(parts: readonly string[], centre: Vec3, halfExtents: Vec3): boolean;
  /** Queue changed target transforms before one fixed physics step. Omitted owners retain their pose.
   * Results count updated bodies, not contacts. Callers must not read target contacts until after the step. */
  update(poses: readonly MechanismPose[]): number;
  /** End the same fixed step before publishing a coherent collision sample. */
  finishStep(): void;
  /** Release this lease's bodies, native shapes, and private nodes only, before disposing its scene. */
  dispose(): void;
}

interface Entry {
  readonly id: LocalId;
  readonly controller: string;
  readonly rest: LocalPose;
  readonly size: Vec3;
  readonly radius: number;
}

interface NativeEntry extends Entry {
  readonly body: PhysicsBody;
  readonly shape: PhysicsShapeBox;
  readonly node: TransformNode;
  readonly nextPosition: Vector3;
  readonly nextRotation: Quaternion;
  last: LocalPose;
}

interface LineagePose {
  readonly rest: LocalPose;
  readonly controller: string | undefined;
  readonly nested: boolean;
}

function invalid(reason: string): never {
  throw new ContractFault("InvalidAsset", "/physics/mechanism", reason);
}

function unsupported(reason: string): never {
  throw new ContractFault("UnsupportedOperation", "/physics/mechanism", reason);
}

function withinLocalFrame(value: number): boolean {
  return Number.isFinite(value) && Math.abs(value) <= maxCoordinate;
}

/** A native boundary can receive an untyped, sparse or truncated caller tuple.
 * Array.every alone skips holes, accidentally certifying an empty dimension. */
function finiteTriple(values: readonly number[]): boolean {
  return (
    values.length === 3 &&
    Number.isFinite(values[0]) &&
    Number.isFinite(values[1]) &&
    Number.isFinite(values[2])
  );
}

/** Resolve rest transforms in a bounded hierarchy only once at lease creation. */
function entries(
  source: MechanismContactSource,
  controlled: ReadonlyMap<string, boolean>,
): Entry[] {
  const { parts, colliders } = source.construction;
  if (parts.length + colliders.length > maxRecords)
    throw new ContractFault(
      "BudgetExceeded",
      "/physics/mechanism",
      "Contact records exceed lease limit",
    );
  const byId = new Map<string, AssetPart>(parts.map((part) => [part.id, part]));
  if (byId.size !== parts.length) invalid("Duplicate physical part");
  const lineage = new Map<string, LineagePose>();
  function resolve(part: string): LineagePose {
    const chain: AssetPart[] = [];
    let key: string | undefined = part;
    while (key !== undefined && !lineage.has(key)) {
      const p = byId.get(key);
      if (!p || chain.length >= parts.length) invalid("Missing or cyclic contact hierarchy");
      chain.push(p);
      key = p.parent;
    }
    let parent = (key === undefined ? undefined : lineage.get(key)) ?? {
      rest: identity,
      nested: false,
      controller: undefined,
    };
    for (const p of chain.reverse()) {
      validateLocalPose(p.pose, "/physics/mechanism/part");
      const moves = controlled.has(p.id);
      parent = {
        rest: composePoses(parent.rest, p.pose),
        controller: moves ? p.id : parent.controller,
        nested: parent.nested || (moves && parent.controller !== undefined),
      };
      lineage.set(p.id, parent);
    }
    return parent;
  }
  const result: Entry[] = [],
    ids = new Set<LocalId>();
  for (const collider of colliders) {
    if (ids.has(collider.id)) invalid("Duplicate collider ID");
    ids.add(collider.id);
    if (collider.response === "none") continue;
    const { rest, controller, nested } = resolve(collider.part);
    if (controller === undefined) continue;
    if (nested) unsupported("Nested independently moving contact frames are ambiguous");
    if (controlled.get(controller) !== true) unsupported("Axial scale cannot use a rigid proxy");
    if (collider.response !== "solid" || collider.shape.kind !== "box")
      unsupported("Moving contacts require authored solid boxes");
    const size = collider.shape.size;
    if (!finiteTriple(size) || !size.every((value) => withinLocalFrame(value) && value >= 0.001))
      invalid("Moving box dimension out of range");
    validateLocalPose(collider.pose, "/physics/mechanism/collider");
    if (result.length >= maxBodies)
      throw new ContractFault(
        "BudgetExceeded",
        "/physics/mechanism",
        "Too many moving bodies in one lease",
      );
    result.push({
      id: collider.id,
      controller,
      rest: composePoses(rest, collider.pose),
      size: [...size],
      radius: Math.hypot(...size) / 2,
    });
  }
  if (!result.length) unsupported("No supported moving solid box in this installation");
  return result;
}

function rigidDelta(pose: MechanismPose): LocalPose {
  if (pose.linear !== undefined) unsupported("Non-rigid pose cannot be submitted to Havok");
  const delta = { position: pose.translation, rotation: pose.rotation };
  validateLocalPose(delta, "/physics/mechanism/delta");
  return delta;
}

function target(
  placement: LocalPose,
  delta: LocalPose,
  entry: Entry,
  bounds: AssetBounds,
): LocalPose {
  // SDK output is a delta in asset coordinates, never a parent-local joint rotation.
  const pose = composePoses(composePoses(placement, delta), entry.rest);
  validateLocalPose(pose, "/physics/mechanism/target");
  // A bounding sphere protects the full oriented box at any legitimate quaternion.
  for (const axis of [0, 1, 2] as const) {
    const centre = pose.position[axis];
    if (centre - entry.radius < bounds.min[axis] || centre + entry.radius > bounds.max[axis])
      invalid("Moving contact exceeds the local lease bounds");
  }
  return pose;
}

function samePose(a: LocalPose, b: LocalPose): boolean {
  return (
    a.position.every((value, i) => value === b.position[i]) &&
    (a.rotation.every((value, i) => value === b.rotation[i]) ||
      b.rotation.every((value, i) => -value === a.rotation[i]))
  );
}

/** The moved node is a native readback (pre-step is disabled). Compare the
 * worst corner shift so angular tolerance does not become looser on larger leaves. */
function nativeAtTarget(entry: NativeEntry): boolean {
  const { position, rotationQuaternion: rotation } = entry.node;
  if (!rotation) return false;
  const p = entry.nextPosition,
    q = entry.nextRotation;
  const positionError = Math.hypot(position.x - p.x, position.y - p.y, position.z - p.z);
  const normalizedDot = Quaternion.Dot(rotation, q) / (rotation.length() * q.length());
  const rotationError = 2 * entry.radius * Math.sqrt(Math.max(0, 1 - normalizedDot ** 2));
  return positionError + rotationError <= nativeError;
}

/** Conservative continuous envelope; endpoints suffice only for slides.
 * Hinges contain the whole circle regardless of opening direction or retarget. */
function sweptBox(
  entry: Entry,
  placement: LocalPose,
  output: MechanismOutput,
  initial: number,
): AssetBounds | undefined {
  if (output.kind === "axialScale") return;
  const placed = composePoses(placement, entry.rest);
  const subtract = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  if (output.kind === "hinge") {
    const pivot = applyPose(output.pivot, placement);
    const [ux, uy, uz] = rotateVector(output.axis, placement.rotation);
    const length = Math.hypot(ux, uy, uz);
    const axis: Vec3 = [ux / length, uy / length, uz / length];
    const d = subtract(placed.position, pivot);
    const along = d[0] * axis[0] + d[1] * axis[1] + d[2] * axis[2];
    const centre: Vec3 = [
      pivot[0] + along * axis[0],
      pivot[1] + along * axis[1],
      pivot[2] + along * axis[2],
    ];
    const radial = Math.hypot(...subtract(placed.position, centre));
    const ext: Vec3 = [
      radial * Math.sqrt(Math.max(0, 1 - axis[0] ** 2)) + entry.radius,
      radial * Math.sqrt(Math.max(0, 1 - axis[1] ** 2)) + entry.radius,
      radial * Math.sqrt(Math.max(0, 1 - axis[2] ** 2)) + entry.radius,
    ];
    return {
      min: subtract(centre, ext),
      max: [centre[0] + ext[0], centre[1] + ext[1], centre[2] + ext[2]],
    };
  }
  initial = mechanismOutputFraction(output, initial);
  const v = rotateVector(output.delta, placement.rotation);
  const halfX = rotateVector([entry.size[0] / 2, 0, 0], placed.rotation);
  const halfY = rotateVector([0, entry.size[1] / 2, 0], placed.rotation);
  const halfZ = rotateVector([0, 0, entry.size[2] / 2], placed.rotation);
  const axes = [0, 1, 2] as const;
  const min: Vec3 = [
    placed.position[0] + Math.min(-initial * v[0], (1 - initial) * v[0]),
    placed.position[1] + Math.min(-initial * v[1], (1 - initial) * v[1]),
    placed.position[2] + Math.min(-initial * v[2], (1 - initial) * v[2]),
  ];
  const max: Vec3 = [
    placed.position[0] + Math.max(-initial * v[0], (1 - initial) * v[0]),
    placed.position[1] + Math.max(-initial * v[1], (1 - initial) * v[1]),
    placed.position[2] + Math.max(-initial * v[2], (1 - initial) * v[2]),
  ];
  const ext = axes.map((i) => Math.abs(halfX[i]) + Math.abs(halfY[i]) + Math.abs(halfZ[i]));
  const m = (i: (typeof axes)[number], sign: -1 | 1) =>
    (sign < 0 ? min[i] : max[i]) + sign * (ext[i] ?? Infinity);
  return { min: [m(0, -1), m(1, -1), m(2, -1)], max: [m(0, 1), m(1, 1), m(2, 1)] };
}

/** Activate only the kinematic contacts authored for installed mechanisms.
 * The host owns tick scheduling, coverage, static contacts and actor closing rules. */
export function activateMechanismContacts(
  scene: Scene,
  source: MechanismContactSource,
): MechanismContactLease {
  const engine = scene.getPhysicsEngine();
  if (scene.isDisposed || !scene.useRightHandedSystem || engine?.getPluginVersion() !== 2)
    unsupported("Live right-handed Physics V2 scene required");
  const placement = structuredClone(source.placement);
  const bounds = structuredClone(source.bounds);
  validateLocalPose(placement, "/physics/mechanism/placement");
  for (const axis of [0, 1, 2] as const)
    if (
      !withinLocalFrame(bounds.min[axis]) ||
      !withinLocalFrame(bounds.max[axis]) ||
      bounds.min[axis] >= bounds.max[axis]
    )
      invalid("Invalid local lease bounds");
  if (source.construction.parts.length + source.construction.colliders.length > maxRecords)
    throw new ContractFault(
      "BudgetExceeded",
      "/physics/mechanism",
      "Contact records exceed lease limit",
    );
  const declared = new Set<string>(source.construction.parts.map((part) => part.id));
  validateMechanismManifest(source.mechanisms, declared);
  const controlled = new Map<string, boolean>();
  for (const control of source.mechanisms.controls)
    for (const output of control.outputs)
      controlled.set(
        output.part,
        controlled.get(output.part) !== false && output.kind !== "axialScale",
      );

  const shapes = entries(source, controlled);
  const simple = new Map<string, { output: MechanismOutput; initial: number } | false>();
  for (const control of source.mechanisms.controls)
    for (const output of control.outputs)
      simple.set(
        output.part,
        simple.has(output.part) ? false : { output, initial: control.initial },
      );
  const sweeps = shapes.map((entry) => {
    const definition = simple.get(entry.controller);
    return {
      controller: entry.controller,
      bounds: definition
        ? sweptBox(entry, placement, definition.output, definition.initial)
        : undefined,
    };
  });
  const start = new Map<string, LocalPose>();
  const reported = new Set<string>();
  const physicalParts = new Set(shapes.map((shape) => shape.controller));
  function collect(
    poses: readonly MechanismPose[],
    consume: (part: string, pose: LocalPose) => void,
  ): void {
    if (poses.length > controlled.size)
      throw new ContractFault(
        "BudgetExceeded",
        "/physics/mechanism",
        "Pose batch exceeds installed outputs",
      );
    reported.clear();
    for (const pose of poses) {
      if (!controlled.has(pose.part) || reported.has(pose.part))
        invalid("Unknown or repeated mechanism pose");
      reported.add(pose.part);
      // Decorative outputs need not own colliders. Physics does not cast them as solids.
      if (physicalParts.has(pose.part)) consume(pose.part, rigidDelta(pose));
    }
  }
  collect(source.initialPoses, (part, pose) => start.set(part, pose));
  const prepared = shapes.map((entry) => {
    const delta = start.get(entry.controller);
    if (!delta) invalid("Missing current pose for moving contact");
    return { entry, pose: target(placement, delta, entry, bounds) };
  });

  const owned: NativeEntry[] = [];
  const byController = new Map<string, NativeEntry[]>();
  const contacts = new Map<PhysicsBody, LocalId>();
  const stepped = new Set<NativeEntry>();
  const stop = Vector3.Zero();
  let disposed = false;
  function dispose(): void {
    if (disposed) return;
    disposed = true;
    for (const native of owned) {
      native.body.dispose();
      native.shape.dispose();
      native.node.dispose();
    }
    contacts.clear();
    stepped.clear();
    byController.clear();
    owned.length = 0;
  }
  try {
    for (const { entry, pose } of prepared) {
      const node = new TransformNode("mechanism.contact", scene);
      let shape: PhysicsShapeBox | undefined, body: PhysicsBody | undefined;
      try {
        node.position.set(...pose.position);
        node.rotationQuaternion = new Quaternion(...pose.rotation);
        node.computeWorldMatrix(true);
        shape = new PhysicsShapeBox(
          Vector3.Zero(),
          Quaternion.Identity(),
          new Vector3(...entry.size),
          scene,
        );
        body = new PhysicsBody(node, PhysicsMotionType.ANIMATED, false, scene);
        body.shape = shape;
        // The pre-step cannot reapply a stale JS node pose. Only the owning lease
        // writes native targets; Havok may update the private node after stepping.
        body.disablePreStep = true;
        const native = {
          ...entry,
          node,
          shape,
          body,
          last: pose,
          nextPosition: Vector3.Zero(),
          nextRotation: Quaternion.Identity(),
        };
        owned.push(native);
        contacts.set(body, entry.id);
        const group = byController.get(entry.controller);
        if (group) group.push(native);
        else byController.set(entry.controller, [native]);
      } catch (error) {
        body?.dispose();
        shape?.dispose();
        node.dispose();
        throw error;
      }
    }
  } catch (error) {
    dispose();
    throw error;
  }
  return Object.freeze({
    colliderIds: Object.freeze(owned.map((entry) => entry.id)),
    colliderOf: (body: PhysicsBody) => contacts.get(body),
    intact: () =>
      !disposed &&
      !scene.isDisposed &&
      scene.getPhysicsEngine() === engine &&
      owned.every(({ body, shape }) => !body.isDisposed && body.shape === shape),
    clearForActor(parts: readonly string[], centre: Vec3, halfExtents: Vec3): boolean {
      if (
        disposed ||
        scene.isDisposed ||
        !finiteTriple(centre) ||
        !finiteTriple(halfExtents) ||
        !halfExtents.every((size) => size > 0)
      )
        return false;
      let matched = false;
      const targets = new Set(parts);
      for (const sweep of sweeps) {
        if (!targets.has(sweep.controller)) continue;
        matched = true;
        const bounds = sweep.bounds;
        if (
          !bounds ||
          ([0, 1, 2] as const).every(
            (axis) =>
              centre[axis] + halfExtents[axis] + nativeError >= bounds.min[axis] &&
              centre[axis] - halfExtents[axis] - nativeError <= bounds.max[axis],
          )
        )
          return false;
      }
      return matched;
    },
    update(poses: readonly MechanismPose[]): number {
      if (disposed || scene.isDisposed || scene.getPhysicsEngine() !== engine)
        unsupported("Mechanism contact lease retired");
      const dirty: { entry: NativeEntry; next: LocalPose }[] = [];
      // Stage and validate the whole delta batch before mutating any body.
      collect(poses, (part, delta) => {
        for (const entry of byController.get(part) ?? []) {
          const next = target(placement, delta, entry, bounds);
          if (!samePose(entry.last, next)) dirty.push({ entry, next });
        }
      });
      for (const { entry, next } of dirty) {
        entry.nextPosition.set(...next.position);
        entry.nextRotation.set(...next.rotation);
        entry.body.setTargetTransform(entry.nextPosition, entry.nextRotation);
        entry.last = next;
        stepped.add(entry);
      }
      return dirty.length;
    },
    finishStep(): void {
      if (disposed || scene.isDisposed || scene.getPhysicsEngine() !== engine)
        unsupported("Mechanism contact lease retired");
      // Havok realizes the target via velocity; it can keep integrating that
      // velocity on an untargeted subsequent step. The SDK trajectory, not
      // native inertia, owns the next displacement of a driven closure.
      let reached = true;
      for (const entry of stepped) {
        entry.body.setLinearVelocity(stop);
        entry.body.setAngularVelocity(stop);
        if (!nativeAtTarget(entry)) reached = false;
      }
      stepped.clear();
      if (!reached) {
        dispose();
        invalid("Native contact did not reach the fixed-step target; retire coverage");
      }
    },
    dispose,
  });
}
