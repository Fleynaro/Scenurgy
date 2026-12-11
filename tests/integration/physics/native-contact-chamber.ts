import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { PhysicsShapeMesh } from "@babylonjs/core/Physics/v2/physicsShape";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Scene } from "@babylonjs/core/scene";
import HavokPhysics from "@babylonjs/havok";
import type { AssetBounds, GeometryBatch } from "@scenurgy/asset-sdk";
import type { DurableId, Vec3 } from "@scenurgy/contracts";
import { createUprightSweep } from "../../../apps/client/physics/capsule-sweep";
import type {
  CapsuleProfile,
  CapsuleSweepResult,
} from "../../../apps/client/physics/capsule-sweep";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import type { SolidRayDomain, SolidRayResult } from "../../../apps/client/physics/physical-ray";

/** Final, indexed frame-space triangles; a recipe, bounding box or expected route is not a solid. */
export type IndexedContact = Pick<GeometryBatch, "positions" | "indices">;

/** A body is attributed to its committed owner, not to the order of a provider's mesh array. */
export interface ChamberBody {
  readonly owner: DurableId;
  readonly contact: IndexedContact;
}

/** Synchronous, read-only probes in metres in one frozen, right-handed site frame. */
export interface ContactQueries {
  /** Translate the entire nominated upright capsule, including an explicit start-overlap check. */
  readonly sweep: (from: Vec3, to: Vec3) => CapsuleSweepResult;
  /** Measure a physical solid hit, not a renderer pick or an optical visibility query. */
  readonly ray: (from: Vec3, to: Vec3) => SolidRayResult;
}

interface ContactChamber {
  /** Stable identity and convex volume inside which the fixture installs all its solid bodies. */
  readonly frame: DurableId;
  readonly covered: AssetBounds;
  /** No trigger or visual water body may be smuggled into the list as a supporting floor. */
  readonly bodies: readonly ChamberBody[];
  /** Trusted test-side capsule dimensions and finite query/Float32 tolerances in metres. */
  readonly profile: CapsuleProfile;
}

/** Inspect all nominated cold meshes simultaneously using the pinned Havok WASM. NullEngine
 * stands in for rendering only. Mesh shapes preserve openings which convex hulls would fill.
 * @param chamber - Exact owned triangle soups and the independently chosen bounded query frame.
 * @param inspect - Synchronous visitor; no query service or native scene may be used after it returns.
 * @returns The visitor's result; all native allocations are retired on success and failure. */
export async function withNativeContacts<T>(
  chamber: ContactChamber,
  inspect: (
    queries: ContactQueries,
    native: { readonly scene: Scene; readonly domain: SolidRayDomain },
  ) => T,
): Promise<T> {
  const wasm = await readFile(
    join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
  );
  const native = await HavokPhysics({ wasmBinary: new Uint8Array(wasm).buffer });
  const engine = new NullEngine(),
    scene = new Scene(engine);
  const bodies: PhysicsBody[] = [],
    shapes: PhysicsShapeMesh[] = [];
  let profile: ReturnType<typeof createUprightSweep> | undefined;
  try {
    scene.useRightHandedSystem = true;
    if (!scene.enablePhysics(Vector3.Zero(), new HavokPlugin(false, native)))
      throw Error("Havok failed to initialize");
    const owners = new Map<PhysicsBody, DurableId>();
    for (const { owner, contact } of chamber.bodies) {
      const mesh = new Mesh(owner, scene);
      // Positions already include the accepted placement. A second transform would move the
      // chamber independently of the world-space rays and could create fictitious open space.
      mesh.setVerticesData(VertexBuffer.PositionKind, contact.positions, false, 3);
      mesh.setIndices(contact.indices);
      mesh.computeWorldMatrix(true);
      const shape = new PhysicsShapeMesh(mesh, scene);
      shapes.push(shape);
      const body = new PhysicsBody(mesh, PhysicsMotionType.STATIC, false, scene);
      bodies.push(body);
      body.shape = shape;
      owners.set(body, owner);
    }
    const stamp = { frame: chamber.frame, epoch: 1, tick: 1 };
    const domain: SolidRayDomain = { ...stamp, covered: chamber.covered, owners };
    const ray = createSolidRayQuery(
      scene,
      () => domain,
      chamber.profile.maxDistance,
      chamber.profile.endpointError,
    );
    const sweep = createUprightSweep(scene, () => domain, chamber.profile);
    profile = sweep;
    return inspect(
      {
        ray: (from, to) => ray({ ...stamp, from, to }),
        sweep: (from, to) => sweep.check({ ...stamp, from, to }),
      },
      { scene, domain },
    );
  } finally {
    profile?.dispose();
    for (const body of bodies) body.dispose();
    for (const shape of shapes) shape.dispose();
    scene.dispose();
    engine.dispose();
  }
}
