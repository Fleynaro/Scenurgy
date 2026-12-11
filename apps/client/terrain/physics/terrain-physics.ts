import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { PhysicsShapeMesh } from "@babylonjs/core/Physics/v2/physicsShape";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { decodeTerrainContact, validateLocalPose } from "@scenurgy/asset-sdk";
import type { ContactShape, LocalPose, TerrainContactLimits } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import type { PhysicalConstruction } from "../../physics/primitive-physics";

/** Explicit install result: a native shape is not proof that a whole chunk is traversable. */
export type TerrainContactResult =
  | { readonly kind: "Stale" }
  | { readonly kind: "Activated"; readonly triangles: number; dispose(): void };

/** This profile uses one tile-local root. Nontrivial offsets must be handled by a richer adapter. */
const atRoot = (p: LocalPose) =>
  p.position.every((v) => v === 0) &&
  p.rotation[0] === 0 &&
  p.rotation[1] === 0 &&
  p.rotation[2] === 0 &&
  Math.abs(p.rotation[3]) === 1;

/** Reject other physics contracts instead of partially installing the one mesh we recognize. */
function pin(recipe: PhysicalConstruction): Extract<ContactShape, { kind: "mesh" }> {
  const c = recipe.colliders[0],
    p = recipe.parts[0];
  if (
    recipe.body.kind !== "static" ||
    recipe.colliders.length !== 1 ||
    recipe.parts.length !== 1 ||
    !c ||
    !p ||
    p.parent !== undefined ||
    c.part !== p.id ||
    c.response !== "solid" ||
    c.shape.kind !== "mesh" ||
    !atRoot(c.pose) ||
    !atRoot(p.pose)
  )
    throw new ContractFault(
      "UnsupportedOperation",
      "/physics/terrain",
      "Expected one root-local static terrain mesh",
    );
  return { kind: "mesh", digest: c.shape.digest };
}

/**
 * Verify and activate one independently pinned terrain collision mesh, including
 * non-rectilinear edge fans. No height resampling, surface normal from a texture,
 * bounding-box floor, or temporary visible geometry is allowed to establish contact.
 * @param node - Caller-owned, unit-scale physics frame for one tile. Apply origin shift once.
 * @param recipe - Already admitted SDK mechanical projection, not a render LOD.
 * @param bytes - Independently resolved STC1 resource for the accepted mesh digest.
 * @param limits - Host quotas for coordinate extent, triangle count and bytes.
 * @param isCurrent - Synchronous owner/placement/recipe readiness fence across async content hashing.
 * @param observation - Optional OTel span per install; no per-face telemetry.
 * @returns Owned body/shape lease or stale. Invalid, unsupported and missing resources throw classified faults.
 */
export async function activateTerrainContact(
  node: TransformNode,
  recipe: PhysicalConstruction,
  bytes: Uint8Array | undefined,
  limits: TerrainContactLimits,
  isCurrent: () => boolean,
  observation?: Pick<OperationObservation, "finish">,
): Promise<TerrainContactResult> {
  let body: PhysicsBody | undefined, shape: PhysicsShapeMesh | undefined;
  let closed = false,
    triangles = 0;
  let outcome: "ok" | "error" | "cancelled" = "error";
  let classification = "InternalError";
  /** Release native body before the shape it references; never dispose the owning World node. */
  function dispose(): void {
    if (closed) return;
    closed = true;
    body?.dispose();
    shape?.dispose();
  }
  try {
    const descriptor = pin(recipe);
    const geometry = await decodeTerrainContact(descriptor, bytes, limits);
    if (!isCurrent() || node.isDisposed() || pin(recipe).digest !== descriptor.digest) {
      outcome = "cancelled";
      classification = "Stale";
      return { kind: "Stale" };
    }
    const scene = node.getScene();
    if (
      !scene.useRightHandedSystem ||
      scene.getPhysicsEngine()?.getPluginVersion() !== 2 ||
      node.parent ||
      node.physicsBody ||
      node.isUsingPivotMatrix() ||
      !node.scaling.equalsToFloats(1, 1, 1) ||
      ("hasThinInstances" in node && node.hasThinInstances === true)
    )
      throw new ContractFault(
        "UnsupportedOperation",
        "/physics/terrain",
        "Expected a free unscaled root in a right-handed V2 scene",
      );
    node.computeWorldMatrix(true);
    const pos = node.absolutePosition,
      rot = node.absoluteRotationQuaternion;
    validateLocalPose(
      { position: [pos.x, pos.y, pos.z], rotation: [rot.x, rot.y, rot.z, rot.w] },
      "/physics/terrain/pose",
    );
    // The underlying local physics frame is single precision. A renderer may
    // represent a much larger World address, but cannot feed a non-finite
    // native translation and still claim this body is in the intended place.
    if (![pos.x, pos.y, pos.z].every((v) => Number.isFinite(Math.fround(v))))
      throw new ContractFault(
        "InvalidAsset",
        "/physics/terrain/pose",
        "Non-finite native frame origin",
      );
    triangles = geometry.indices.length / 3;
    // The pinned Babylon constructor ingests a Mesh synchronously. Supply ONLY
    // the verified collision topology on an identity scratch mesh; never reuse a
    // visible node whose world transform or current LOD would change the data.
    const source = new Mesh("terrain-contact-source", scene);
    try {
      source.setEnabled(false);
      source.isVisible = false;
      source.setVerticesData(VertexBuffer.PositionKind, geometry.positions, false, 3);
      source.setIndices(geometry.indices);
      source.computeWorldMatrix(true);
      shape = new PhysicsShapeMesh(source, scene);
    } finally {
      source.dispose();
    }
    body = new PhysicsBody(node, PhysicsMotionType.STATIC, false, scene);
    body.shape = shape;
    outcome = "ok";
    classification = "Activated";
    return { kind: "Activated", triangles, dispose };
  } catch (error) {
    dispose();
    if (error instanceof ContractFault) classification = error.code;
    throw error;
  } finally {
    try {
      observation?.finish(outcome, classification, { "scenurgy.physics.triangles": triangles });
    } catch {
      /* Exporter failure cannot affect the accepted native lease. */
    }
  }
}
