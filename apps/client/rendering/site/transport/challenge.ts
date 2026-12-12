import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import type { Scene } from "@babylonjs/core/scene";
import type { Cell } from "@scenurgy/settlement-pack";
import type { SolidRayDomain } from "../../../physics/physical-ray";
import { staticChannel } from "../../../physics/static-banks";
import type { PreparedRoadPage } from "./runtime";

// One ray near each corner of a DRAW triangle. The native top is split
// across the other diagonal. A centre or just one centroid per face can
// pass while an entire half of the actual collision sheet is absent.
const weights = [
  [0.58, 0.23, 0.19],
  [0.19, 0.58, 0.23],
  [0.23, 0.19, 0.58],
] as const;

/** @param scene - Private banked right-handed scene.
 * @param owners - Actual provisional membership, not an actor-chosen mask.
 * @param page - Authenticated stock after the sole owner-relative placement.
 * @param origin - Physical window origin in the retained Site frame.
 * @returns Number of positive checks of the required deck tops and shaft
 * walls. No miss can certify empty space, including outside actor coverage.
 * Do not use the buried foot or the cap flush against another owner's face. */
export function challengeRoadPage(
  scene: Scene,
  owners: SolidRayDomain["owners"],
  page: PreparedRoadPage,
  origin: Cell,
) {
  const channel = staticChannel(scene, owners);
  const engine = scene.getPhysicsEngine();
  if (!channel || !(engine instanceof PhysicsEngine)) throw Error("Lost signed bank");
  const offset = new Vector3(page.origin[0] - origin[0], 0, page.origin[1] - origin[1]);
  let total = 0;
  for (const { owner, geometry, kind } of page.members) {
    const bearing = kind === "bearing";
    const vertex = (i: number) =>
      Vector3.FromArray(geometry.positions, Number(geometry.indices[i]) * 3);
    let checks = 0;
    for (const { slot, firstIndex, indexCount } of geometry.surfaces) {
      if (bearing ? slot !== "column" && slot !== "abutment" : slot !== "pavement") continue;
      for (let i = firstIndex; i < firstIndex + indexCount; i += 3) {
        const a = vertex(i),
          b = vertex(i + 1),
          c = vertex(i + 2);
        const n = Vector3.Cross(b.subtract(a), c.subtract(a)).normalize();
        if (bearing && Math.abs(n.y) > 1e-6) continue; // decorative collars
        if (!bearing && n.y < 0.65) throw Error("Invalid wearing course");
        const span = n.scale(0.025);
        for (const [u, v, w] of weights) {
          // At most five bands of four two-triangle side panels in v1.
          if (++checks > 5 * 4 * 2 * weights.length) throw Error("Road witness ceiling");
          const p = a.scale(u).addInPlace(b.scale(v)).addInPlace(c.scale(w)).addInPlace(offset);
          const hit = engine.raycast(p.add(span), p.subtract(span), {
            shouldHitTriggers: false,
            collideWith: channel,
          });
          // Same cooked-mesh quantization tolerance as the original street
          // contact check. This is not additional step height for the actor.
          if (
            !hit.hasHit ||
            !hit.body ||
            owners.get(hit.body) !== owner ||
            !(Vector3.Dot(hit.hitNormalWorld, n) >= 0.97) ||
            !(Vector3.DistanceSquared(hit.hitPointWorld, p) <= 0.004 ** 2)
          )
            throw Error("Missing native road face");
        }
      }
    }
    if (checks < (bearing ? 8 : 2) * weights.length) throw Error("No native road witness");
    total += checks;
  }
  if (!total || staticChannel(scene, owners) !== channel) throw Error("Expired signed bank");
  return total;
}
