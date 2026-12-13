import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Vec3 } from "@scenurgy/contracts";
import type { Cell, SiteBatch, SiteGeometry, SitePlan } from "@scenurgy/settlement-pack";
import { expect } from "vitest";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { withGalleryGround } from "../settlement/gallery-walk";

const rules = [
  { end: ":stem", solid: true, opaque: true, upright: true },
  { end: ":boulder", solid: true, opaque: true },
  { end: ":limb-0-fan", solid: false, opaque: true },
  { end: ":blade-0:blade", solid: false, opaque: false },
  { end: ":cane-0", solid: true, opaque: true, upright: true },
  { end: "ground", solid: true, opaque: true },
];

/** @param batch - Actual delivered mesh. @param i - Index pointer.
 * @returns A world-space corner of the active physical survey. */
function vertex(batch: SiteBatch, i: number) {
  return Vector3.FromArray(batch.positions, Number(batch.indices[i]) * 3);
}

/** @param plan - Recovered physical stations. @param mesh - Exact worker output.
 * @param clearing - Station indices of the authored opening.
 * @returns Number of independent rules measured against Havok and vision.
 * Select broad vertical faces on stems and broad horizontal faces elsewhere.
 * Probe dry ground near the clear pin, not necessarily through its centre.
 * "Clear" forbids growth and loose rock; it does not forbid water. In the
 * second watershed the exact centre is correctly unsupported river. */
export function probeNature(plan: SitePlan, mesh: SiteGeometry, clearing: Cell = [2, 5]) {
  return withGalleryGround(plan, mesh, (ground, surfaces, scene) => {
    const ray = createSolidRayQuery(scene, () => ground.current(), 12, siteWalker.endpointError);
    const gladeX = (clearing[0] + 0.5 - plan.size / 2) * plan.cellSize,
      gladeZ = (clearing[1] + 0.5 - plan.size / 2) * plan.cellSize;
    for (const { end, solid, opaque, upright } of rules) {
      let best: { part: string; score: number; center: Vector3; normal: Vector3 } | undefined;
      for (const batch of mesh.batches)
        for (const p of batch.parts) {
          if (!p.part.endsWith(end)) continue;
          for (let i = p.firstFace * 3; i < (p.firstFace + p.faceCount) * 3; i += 3) {
            const a = vertex(batch, i),
              b = vertex(batch, i + 1),
              c = vertex(batch, i + 2);
            const normal = Vector3.Cross(b.subtract(a), c.subtract(a));
            const center = a
              .add(b)
              .add(c)
              .scale(1 / 3);
            if (
              end === "ground" &&
              Math.hypot(center.x - gladeX, center.z - gladeZ) > plan.cellSize / 2
            )
              continue;
            const score = upright ? Math.hypot(normal.x, normal.z) : Math.abs(normal.y);
            if (!best || score > best.score)
              best = { part: p.part, score, center, normal: normal.normalize() };
          }
        }
      if (!best || best.score <= 0) throw Error("No resolved resident face: " + end);
      const { center, normal, part } = best;
      const vec = (v: Vector3): Vec3 => [v.x, v.y, v.z];
      // The segment straddles the triangle's barycentre. A rigid hit must
      // coincide with the drawn face to within four millimetres (Havok cooks
      // the full 128 m tile), not merely hit some other part of the landscape.
      const from = vec(center.add(normal.scale(0.055))),
        to = vec(center.subtract(normal.scale(0.04)));
      const hit = ray({ ...ground.current(), from, to });
      const eye = surfaces.inspect(from, vec(normal.scale(-1)), 0.095);
      expect(eye?.part, part).toBe(opaque ? part : undefined);
      expect(hit.kind, part).toBe(solid ? "Hit" : "Miss");
      if (hit.kind === "Hit") {
        expect(hit.owner).toBe("survey:land");
        expect(Math.abs(hit.distance - 0.055), part).toBeLessThan(0.004);
      }
    }
    return rules.length;
  });
}
