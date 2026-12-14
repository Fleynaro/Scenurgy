import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import {
  PhysicsShapeBox,
  PhysicsShapeCapsule,
  PhysicsShapeContainer,
  PhysicsShapeSphere,
} from "@babylonjs/core/Physics/v2/physicsShape";
import type { PhysicsShape } from "@babylonjs/core/Physics/v2/physicsShape";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { composePoses, validateLocalPose } from "@scenurgy/asset-sdk";
import type { AssetConstruction, AssetPart, LocalPose, PrimitiveShape } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import type { LocalId } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";

/** Checked mechanical projection only; no render vertices, World mutation or LOD selector. */
export type PhysicalConstruction = Pick<AssetConstruction, "parts" | "body" | "colliders">;

/** Host-owned lease. Always release it before disposing the caller-owned scene. */
export interface SolidBodyLease {
  /** Number of authored primitives installed, excluding the container shape. */ readonly primitives: number;
  /** Releases exactly the body and shapes owned by this lease; repeat calls are harmless. */ dispose(): void;
}

interface SolidPart {
  /** Collider transform in the asset frame; never includes the instance pose. */ readonly pose: LocalPose;
  /** Exact analytic primitive in collider-local metres. */ readonly shape: PrimitiveShape;
}

/** Identity for a root part or an unrotated collider. */
const identity: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };

/** @param reason - Fixed classification explaining why activation must not start. */
function unsupported(reason: string): never {
  throw new ContractFault("UnsupportedOperation", "/physics", reason);
}

/** @param reason - Static diagnostic for invalid physical input. */
function invalid(reason: string): never {
  throw new ContractFault("InvalidAsset", "/physics", reason);
}

/** @param value - Quantity that the native Float32 boundary must keep finite and positive. */
function positive(value: number): void {
  const rounded = Math.fround(value);
  if (!Number.isFinite(rounded) || rounded <= 0) invalid("Physical extent or mass is out of range");
}

/**
 * Resolve hierarchy offsets in linear bounded work before allocating any native handle.
 * The adapter must not silently fill a mesh opening or turn a trigger into a solid box.
 * @param recipe - Already checked SDK construction (or an equivalent trusted host projection).
 * @param limit - Maximum number of source records in this activation.
 */
function solidParts(recipe: PhysicalConstruction, limit: number): readonly SolidPart[] {
  if (
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    recipe.parts.length + recipe.colliders.length > limit
  )
    throw new ContractFault("BudgetExceeded", "/physics", "Activation record limit exceeded");
  const parts = new Map<LocalId, AssetPart>(recipe.parts.map((p) => [p.id, p]));
  if (parts.size !== recipe.parts.length) invalid("Repeated physical part key");
  const resolved = new Map<LocalId, LocalPose>();
  const out: SolidPart[] = [];
  for (const c of recipe.colliders) {
    if (c.response === "none") continue;
    if (c.response !== "solid" || c.shape.kind === "mesh")
      unsupported("This adapter supports only declared solid primitives");
    const shape = c.shape;
    if (shape.kind === "box") shape.size.forEach(positive);
    else {
      positive(shape.radius);
      if (shape.kind === "capsule") positive(shape.segmentLength / 2);
    }
    const path: AssetPart[] = [];
    let key: LocalId | undefined = c.part;
    while (key !== undefined && !resolved.has(key)) {
      const p: AssetPart | undefined = parts.get(key);
      if (!p || path.length >= parts.size) invalid("Missing or cyclic physical part hierarchy");
      path.push(p);
      key = p.parent;
    }
    let pose = (key === undefined ? undefined : resolved.get(key)) ?? identity;
    for (const part of path.reverse()) {
      validateLocalPose(part.pose, "/physics/part");
      pose = composePoses(pose, part.pose);
      resolved.set(part.id, pose);
    }
    validateLocalPose(c.pose, "/physics/collider");
    const effective = composePoses(pose, c.pose);
    if (!effective.position.every((v) => Number.isFinite(Math.fround(v))))
      invalid("Collider offset out of range");
    out.push({ pose: effective, shape });
  }
  if (!out.length) unsupported("No solid coverage to activate");
  if (recipe.body.kind === "kinematic")
    unsupported("Animated pose synchronization is not installed");
  if (recipe.body.kind === "dynamic") {
    positive(recipe.body.mass);
    if (!recipe.body.centre.every((v) => Number.isFinite(Math.fround(v))))
      invalid("Invalid centre of mass");
  }
  return out;
}

/**
 * Install an SDK body on one unscaled root in an active right-handed local Havok scene.
 * The caller owns the transform and the temporal/World readiness fence. This function
 * neither enables a scene nor infers physics from render geometry.
 * @param node - Instance frame, with its placement already applied exactly once.
 * @param recipe - Construction metadata from the retained, checked provider recipe.
 * @param limit - Host cap on part + collider records for this installation.
 * @param observation - Optional one-shot OTel operation; no per-step tracing or IDs.
 * @returns Unique lease for one body and its private compound.
 */
export function activateSolidBody(
  node: TransformNode,
  recipe: PhysicalConstruction,
  limit: number,
  observation?: OperationObservation,
): SolidBodyLease {
  const scene = node.getScene();
  let container: PhysicsShapeContainer | undefined;
  let body: PhysicsBody | undefined;
  const owned: PhysicsShape[] = [];
  let released = false;
  // The container holds references to its leaves. Drop native ownership from
  // body to container to children, including when installation aborts halfway.
  function dispose(): void {
    if (released) return;
    released = true;
    body?.dispose();
    container?.dispose();
    for (const child of owned) child.dispose();
  }
  let status: "ok" | "error" = "error";
  try {
    if (!scene.useRightHandedSystem || scene.getPhysicsEngine()?.getPluginVersion() !== 2)
      unsupported("Right-handed Physics V2 scene required");
    if (
      node.parent ||
      node.physicsBody ||
      node.isDisposed() ||
      !node.scaling.equalsToFloats(1, 1, 1) ||
      node.isUsingPivotMatrix()
    )
      unsupported("Activation requires an unscaled, unowned root frame with no pivot");
    if ("hasThinInstances" in node && node.hasThinInstances === true)
      unsupported("Thin-instance bodies are not supported");
    const entries = solidParts(recipe, limit);
    node.computeWorldMatrix(true);
    const origin = node.absolutePosition,
      orientation = node.absoluteRotationQuaternion;
    validateLocalPose(
      {
        position: [origin.x, origin.y, origin.z],
        rotation: [orientation.x, orientation.y, orientation.z, orientation.w],
      },
      "/physics/instance",
    );
    if (![origin.x, origin.y, origin.z].every((v) => Number.isFinite(Math.fround(v))))
      invalid("Instance origin out of range");
    container = new PhysicsShapeContainer(scene);
    for (const { shape, pose } of entries) {
      // Babylon box extents are full dimensions. Capsule endpoints are cap centres,
      // not the tips; using total height here would close valid openings.
      const child =
        shape.kind === "box"
          ? new PhysicsShapeBox(
              Vector3.Zero(),
              Quaternion.Identity(),
              new Vector3(...shape.size),
              scene,
            )
          : shape.kind === "sphere"
            ? new PhysicsShapeSphere(Vector3.Zero(), shape.radius, scene)
            : new PhysicsShapeCapsule(
                new Vector3(0, -shape.segmentLength / 2, 0),
                new Vector3(0, shape.segmentLength / 2, 0),
                shape.radius,
                scene,
              );
      owned.push(child);
      container.addChild(child, new Vector3(...pose.position), new Quaternion(...pose.rotation));
    }
    const motion =
      recipe.body.kind === "dynamic" ? PhysicsMotionType.DYNAMIC : PhysicsMotionType.STATIC;
    body = new PhysicsBody(node, motion, false, scene);
    body.shape = container;
    if (recipe.body.kind === "dynamic")
      body.setMassProperties({
        mass: recipe.body.mass,
        centerOfMass: new Vector3(...recipe.body.centre),
      });
    status = "ok";
    return { primitives: owned.length, dispose };
  } catch (error) {
    dispose();
    throw error;
  } finally {
    // Export failure must not change the authoritative outcome or leak native resources.
    try {
      observation?.finish(status, undefined, { "physics.primitives": owned.length });
    } catch {
      /* best effort */
    }
  }
}
