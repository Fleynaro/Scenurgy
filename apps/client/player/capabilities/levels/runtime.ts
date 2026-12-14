import { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import type { Scene } from "@babylonjs/core/scene";
import { MECHANISM_TICKS_PER_SECOND } from "@scenurgy/asset-runtime/mechanisms";
import type { MechanismPose } from "@scenurgy/asset-runtime/mechanisms";
import type { MechanismControl, MechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import type { AssetBounds, AssetConstruction, LocalPose } from "@scenurgy/asset-sdk";
import { canonicalHash, parseDurableId } from "@scenurgy/contracts";
import type { DurableId, LocalId, Vec3 } from "@scenurgy/contracts";
import { sealNumericMeshBuffer } from "@scenurgy/generation";
import type { WorldMechanismMotion } from "../../mechanism-motion";
import { activateMechanismContacts } from "../../../physics/mechanism-contacts";
import type { AttachedContacts } from "../../../physics/static-contacts";

/** Raw retained collider stream supplied by the edition verifier, not the live renderer. */
export interface StaticTriangles {
  readonly part: LocalId;
  readonly triangles: Float32Array;
}

export async function levelStaticPins(
  owner: DurableId,
  frame: DurableId,
  contacts: readonly StaticTriangles[],
  construction: AssetConstruction,
) {
  const expected = new Map(
    construction.colliders.flatMap((c) =>
      c.response === "solid" && c.shape.kind === "mesh" ? [[c.part, c.shape.digest] as const] : [],
    ),
  );
  if (expected.size !== contacts.length) throw Error("Unverified static contact membership.");
  const candidates = contacts.map(({ part, triangles }) => ({
    part,
    owner: parseDurableId(`${owner}:${part}`, "/levels/contact"),
    frame,
    collision: {
      positions: triangles,
      indices: Uint32Array.from({ length: triangles.length / 3 }, (_, index) => index),
    },
  }));
  const pins = await Promise.all(
    candidates.map(async ({ owner, part, collision }) => {
      const pinned = expected.get(part);
      if (pinned === undefined || !expected.delete(part))
        throw Error("Unverified static contact part.");
      const [positions, indices] = await Promise.all([
        sealNumericMeshBuffer(collision.positions),
        sealNumericMeshBuffer(collision.indices),
      ]);
      if (positions.digest !== pinned) throw Error("Unverified static contact triangles.");
      return { owner, frame, digest: await canonicalHash({ positions, indices }) };
    }),
  );
  return {
    candidates: candidates.map(({ owner, frame, collision }) => ({ owner, frame, collision })),
    pins,
  };
}

export { controlAddress, worldMechanismMotion as levelMotion } from "../../mechanism-motion";
/** If one controlled aperture has no supported native contact, do not
 * accidentally lend walkability to the rest of the detached assembly. */
export function supportsMovingContact(
  construction: AssetConstruction,
  manifest: MechanismManifest,
) {
  const solids = new Set(
    construction.colliders
      .filter((c) => c.response === "solid" && c.shape.kind === "box")
      .map((c) => String(c.part)),
  );
  return manifest.controls.every(
    (control) =>
      control.outputs.every((output) => output.kind !== "axialScale") &&
      control.outputs.some((output) => solids.has(output.part)),
  );
}

export type LevelMotion = WorldMechanismMotion;

/** One clock owns native targets and rendering; no frame delta touches the
 * kinematic lease in between. Rematerialized static leaves are matched by
 * the verifier outside this adapter. */
export function mountLevelMovers(
  scene: Scene,
  owner: DurableId,
  construction: AssetConstruction,
  mechanisms: MechanismManifest,
  placement: LocalPose,
  bounds: AssetBounds,
  motion: LevelMotion,
  project: (poses: readonly MechanismPose[]) => void,
): AttachedContacts & {
  step(): void;
  clearForActor(control: MechanismControl, centre: Vec3, extents: Vec3): boolean;
} {
  const engine = scene.getPhysicsEngine();
  if (!(engine instanceof PhysicsEngine)) throw Error("Native level motion unavailable.");
  const initialPoses = motion.poses();
  const lease = mechanisms.controls.length
    ? activateMechanismContacts(scene, {
        construction,
        mechanisms,
        placement,
        bounds,
        initialPoses,
      })
    : undefined;
  // Babylon's free-running Scene.render step must not push native targets
  // an extra tick after the player's explicit fixed steps.
  const wasEnabled = scene.physicsEnabled;
  scene.physicsEnabled = false;
  let disposed = false;
  try {
    project(initialPoses);
  } catch (err) {
    lease?.dispose();
    scene.physicsEnabled = wasEnabled;
    throw err;
  }
  return {
    bodies: lease?.colliderIds.length ?? 0,
    owners: {
      get(body) {
        return lease?.colliderOf(body) !== undefined ? owner : undefined;
      },
    },
    intact: () => !disposed && (!lease || lease.intact()),
    clearForActor: (control, centre, extents) =>
      !disposed &&
      !!lease?.clearForActor(
        control.outputs.map(({ part }) => part),
        centre,
        extents,
      ),
    step() {
      if (disposed) throw Error("Retired level motion.");
      // The grounded controller runs 30 fixed input ticks, the trajectory
      // 60. Apply/read back each intermediate contact, then present the pair's
      // final settled sample before player collision queries.
      let sampled = initialPoses;
      for (let substep = 0; substep < 2; substep++) {
        sampled = motion.advance();
        if (lease?.update(sampled)) {
          engine._step(1 / MECHANISM_TICKS_PER_SECOND);
          lease.finishStep();
        }
      }
      project(sampled);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      lease?.dispose();
      if (!scene.isDisposed) scene.physicsEnabled = wasEnabled;
    },
  };
}
