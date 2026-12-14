import { Vector3, Quaternion } from "@babylonjs/core/Maths/math.vector";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import type { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import type { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { PhysicsShapeCapsule } from "@babylonjs/core/Physics/v2/physicsShape";
import { ProximityCastResult } from "@babylonjs/core/Physics/proximityCastResult";
import { ShapeCastResult } from "@babylonjs/core/Physics/shapeCastResult";
import type { Scene } from "@babylonjs/core/scene";
import type { Cell, SiteBatch } from "@scenurgy/settlement-pack";
import type { inspectRoadWindow } from "../../../apps/client/rendering/site/frontier-contact";

export type Bank = ReturnType<typeof inspectRoadWindow>;

/** @param source - Actual original drawing or one owner's attributed copies.
 * @param side - Select the exposed wall rather than a buried bearing cap.
 * @param origin - Signed page in original Site coordinates.
 * @returns A point and normal inside one large exposed DRAW triangle. The
 * collision diagonal need not match; a repeated or cloned body is not a hit. */
export function faceProbe(source: readonly SiteBatch[], side: boolean, origin: Cell) {
  let best: { point: Vector3; n: Vector3 } | undefined;
  let score = 0;
  for (const draw of source) {
    const read = (i: number) => Vector3.FromArray(draw.positions, 3 * Number(draw.indices[i]));
    for (const part of draw.parts) {
      if (
        side
          ? part.part !== "column" && part.part !== "abutment"
          : part.part !== "pavement" && part.part !== "ground"
      )
        continue;
      for (let k = part.firstFace; k < part.firstFace + part.faceCount; k++) {
        const a = read(3 * k),
          b = read(3 * k + 1),
          c = read(3 * k + 2);
        const n = Vector3.Cross(b.subtract(a), c.subtract(a));
        const area = n.length();
        if (!(area > score)) continue;
        n.normalize();
        if (side ? Math.abs(n.y) > 0.000001 : n.y < 0.65) continue;
        const point = a.scale(0.26).add(b.scale(0.325)).add(c.scale(0.415));
        point.addInPlaceFromFloats(origin[0], 0, origin[1]);
        best = { point, n };
        score = area;
      }
    }
  }
  if (!best) throw Error("Missing exposed draw");
  return best;
}

/** @param scene - One actual Havok scene. @param physics - Installed engine.
 * @param points - All visual owner witnesses in Site coordinates.
 * @returns Independent positive-only native measurements, including the
 * outer rim. These are not claims of actor coverage or absence beyond it. */
export function inspectBanks(
  scene: Scene,
  physics: PhysicsEngine,
  points: ReadonlyMap<string, ReturnType<typeof faceProbe>>,
) {
  const backend = physics.getPhysicsPlugin();
  if (!(backend instanceof HavokPlugin)) throw Error("Expected real native plugin");
  const plugin: HavokPlugin = backend;
  const capsule = new PhysicsShapeCapsule(
    new Vector3(0, -0.004, 0),
    new Vector3(0, 0.004, 0),
    0.003,
    scene,
  );
  const input = new ProximityCastResult(),
    near = new ProximityCastResult();
  const start = new ShapeCastResult(),
    end = new ShapeCastResult();
  return {
    dispose() {
      capsule.dispose();
    },
    check(bank: Bank, channel: 1 | 2 | 4) {
      const members = new Map<string, PhysicsBody>();
      capsule.filterCollideMask = channel;
      for (const body of physics.getBodies()) {
        const id = bank.owners.get(body);
        if (!id) continue;
        if (members.has(id)) throw Error("Repeated bank owner");
        members.set(id, body);
        const witness = points.get(id);
        if (!witness) throw Error("Missing optical probe " + id);
        const { n, point } = witness;
        const p = point.subtract(new Vector3(bank.origin[0], 0, bank.origin[1]));
        const from = p.add(n.scale(0.03)),
          to = p.subtract(n.scale(0.03));
        const ray = physics.raycast(from, to, { collideWith: channel, shouldHitTriggers: false });
        const shape = { shape: capsule, rotation: Quaternion.Identity(), shouldHitTriggers: false };
        plugin.shapeCast({ ...shape, startPosition: from, endPosition: to }, start, end);
        // A tangential side is NOT a reliable overlap. Deliberately enter by
        // half a radius on every face, keeping out of the neighbouring slab.
        plugin.shapeProximity(
          { ...shape, position: p.add(n.scale(0.0015)), maxDistance: 0 },
          input,
          near,
        );
        for (const hit of [ray, end, near])
          if (channel === 4 ? hit.hasHit : !hit.hasHit || hit.body !== body)
            throw Error("Foreign or missing collision on " + id);
      }
      if (members.size !== bank.count) throw Error("Incomplete body inventory");
      return members;
    },
  };
}
