import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import { surfaceCellMetres } from "@scenurgy/contracts";
import type { PhysicalConstruction } from "../../physics/primitive-physics";
import type { OperationObservation } from "@scenurgy/telemetry";
import { contactLimits } from "./terrain-contact-profile";
import { activateTerrainContact } from "./terrain-physics";

export { enableNativePhysics as enableTerrainPhysics } from "../../physics/native-scene";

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
