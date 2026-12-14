import { expect } from "vitest";
import { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import type { Scene } from "@babylonjs/core/scene";
import type { Cell } from "@scenurgy/settlement-pack";
import {
  frontierSide,
  roadSection,
  roadSurface,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import { prepareFrontierSolids } from "../../../apps/client/rendering/site/frontier-contact";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { cutShoulder } from "../settlement/dry-cuts";
import { blockOf } from "../assets/site-avenue-world";
import { contactBudget, type northLease } from "./north-lease";

/** Choose the first genuine interior cut between signed blocks, neither
 * junction. Fault only its *second* visit after a complete traversal.
 * @param way - Simple new branch, including both junctions.
 * @returns A direction-independent test for this measured edge. */
export function selectSeam(way: readonly Cell[]) {
  const key = (p: Cell) => p.join(":");
  for (let i = 2; i < way.length - 1; i++) {
    const a = way[i - 1],
      b = way[i];
    if (!a || !b || key(blockOf(a)) === key(blockOf(b))) continue;
    const pair = new Set([key(a), key(b)]);
    return (from: Cell, to: Cell) => pair.has(key(from)) && pair.has(key(to));
  }
  throw Error("New branch never crosses a signed page");
}

/** @param scene - Active dedicated native query scene.
 * @param field - Exact survey retained for both signatures.
 * @param lease - Receiver with the unmodified signed stock still resident.
 * @param from - Station reached on foot. @param to - Next station across the seam.
 * @param direct - Independently read parent route, not the arriving street.
 * @param signal - Native lifetime. A single 125 μm cut must fail before a
 * candidate can remove even one active body. Old shoulders must remain in
 * place as well as the untouched centreline, on both sides of the seam. */
export async function refuseNorthCut(
  scene: Scene,
  field: SiteFrontier,
  lease: Awaited<ReturnType<typeof northLease>>,
  from: Cell,
  to: Cell,
  direct: readonly Cell[],
  signal: AbortSignal,
) {
  const active = lease.contacts.ready;
  const engine = scene.getPhysicsEngine();
  if (!active || !(engine instanceof PhysicsEngine)) throw Error("No live contact window");
  const { ground } = active;
  const pose = ground.controller.snapshot();
  const before = ground.current();
  const bodies = [...engine.getBodies()];
  if (!pose) throw Error("No pose before fault");
  const [x, , z] = pose.centre;
  const t = field.sample(...from),
    peer = field.sample(...to);
  const y = roadSurface(t.y, false),
    pitch = field.plan.cellSize;
  expect(peer.y).toBe(t.y);
  const dx = to[0] - from[0],
    dz = to[1] - from[1];
  const ray = createSolidRayQuery(scene, () => ground.current(), 1, siteWalker.endpointError);
  const rim = roadSection(pitch).pathHalf - 0.0125;
  const skin = siteWalker.radius + siteWalker.skinMetres;
  const origin = active.origin;
  function measure() {
    for (const across of [-rim, -skin, 0, skin, rim])
      for (const delta of [-0.08, 0.08]) {
        const u = x + dx * (pitch / 2 + delta) - dz * across;
        const v = z + dz * (pitch / 2 + delta) + dx * across;
        const hit = ray({ ...ground.current(), from: [u, y + 0.03, v], to: [u, y - 0.03, v] });
        if (hit.kind !== "Hit") throw Error(JSON.stringify({ from, to, across, delta, hit }));
        expect(hit.owner).toBe("frontier:" + blockOf(delta < 0 ? from : to).join(":"));
        expect(Math.abs(hit.position[1] - y)).toBeLessThan(0.004);
        expect(hit.normal[1]).toBeGreaterThanOrEqual(0.85);
      }
    // Also keep the distinct original trunk measured. A surviving
    // fault-adjacent lane alone is not evidence for the other route.
    for (const at of direct) {
      const station = (i: number) => (i + 0.5 - field.plan.size / 2) * pitch;
      const u = station(at[0]) - origin[0],
        v = station(at[1]) - origin[1];
      const h = roadSurface(field.sample(...at).y, false);
      const actual = ray({ ...ground.current(), from: [u, h + 0.03, v], to: [u, h - 0.03, v] });
      if (actual.kind !== "Hit") throw Error(JSON.stringify({ at, actual }));
      expect(actual.owner).toBe("frontier:" + blockOf(at).join(":"));
      expect(Math.abs(actual.position[1] - h)).toBeLessThan(0.004);
    }
  }
  measure();
  const cell = blockOf(from);
  const at: Cell = [from[0] - cell[0] * frontierSide, from[1] - cell[1] * frontierSide];
  const live = lease.mesh(from);
  const damaged = cutShoulder(live, at, [dx, dz], 0.000125);
  expect(contactBudget(damaged)).toBe(contactBudget(live));
  await expect(
    prepareFrontierSolids(scene, field, damaged, signal, cell, undefined, contactBudget(live)),
  ).rejects.toThrow("Missing indexed avenue support");
  expect(lease.contacts.ready).toBe(active);
  expect(ground.controller.snapshot()).toBe(pose);
  expect(ground.current().tick).toBe(before.tick);
  expect(ground.current().epoch).toBe(before.epoch);
  const after = engine.getBodies();
  expect(after.length).toBe(bodies.length);
  expect(bodies.every((b, i) => b === after[i] && !b.isDisposed)).toBe(true);
  measure();
}
