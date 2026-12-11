import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import { surfaceCellMetres } from "@scenurgy/contracts";
import type { PhysicalConstruction } from "../../physics/primitive-physics";
import type { OperationObservation } from "@scenurgy/telemetry";
import { contactLimits } from "./terrain-contact-profile";
import { activateTerrainContact } from "./terrain-physics";

/** Time out the optional backend, without letting a late module mutate a retired scene. */
export async function enableTerrainPhysics(scene: Scene, current: () => boolean): Promise<boolean> {
  let timer: number | undefined;
  try {
    const loading = Promise.all([
      import("@babylonjs/havok"),
      import("@babylonjs/core/Physics/v2/Plugins/havokPlugin"),
    ]).then(async ([h, p]) => new p.HavokPlugin(true, await h.default()));
    const result = await Promise.race([
      loading,
      new Promise<undefined>((resolve) => {
        timer = window.setTimeout(() => {
          resolve(undefined);
        }, 8000);
      }),
    ]);
    if (!result) {
      // Module initialization may finish after the deadline. Its native world
      // must then be released, never attached to a later generation.
      void loading.then(
        (late) => {
          late.dispose();
        },
        () => undefined,
      );
      return false;
    }
    if (!current()) {
      result.dispose();
      return false;
    }
    if (!scene.enablePhysics(new Vector3(0, -9.81, 0), result)) {
      result.dispose();
      return false;
    }
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** Own the native shape and its separate local root as a single lease. */
export async function installWindowContact(
  scene: Scene,
  x: number,
  recipe: PhysicalConstruction,
  bytes: Uint8Array,
  current: () => boolean,
  observation: Pick<OperationObservation, "finish">,
) {
  const node = new TransformNode("upland-contact", scene);
  node.position.x = x * surfaceCellMetres;
  try {
    const lease = await activateTerrainContact(
      node,
      recipe,
      bytes,
      contactLimits,
      current,
      observation,
    );
    if (lease.kind !== "Activated") throw new Error("Retired terrain contact");
    return {
      node,
      x,
      dispose() {
        lease.dispose();
        node.dispose();
      },
    };
  } catch (reason) {
    node.dispose();
    throw reason;
  }
}

/** Test each installed body at one interior point. This is not coverage or walkability evidence. */
export function sampleWindowContacts(
  scene: Scene,
  active: readonly { node: TransformNode; x: number }[],
): number {
  const physics = scene.getPhysicsEngine();
  if (!physics) return 0;
  let hits = 0;
  for (const { node, x } of active) {
    const px = (x + 0.371) * surfaceCellMetres,
      pz = 0.413 * surfaceCellMetres;
    const hit = physics.raycast(new Vector3(px, 32, pz), new Vector3(px, -32, pz));
    if (hit.hasHit && hit.body === node.physicsBody) hits++;
  }
  return hits;
}
