import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import type { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Cell, SiteGeometry } from "@scenurgy/settlement-pack";
import {
  frontierPacketBytes,
  frontierSide,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import { assert, expect } from "vitest";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import {
  frontierContacts,
  prepareFrontierSolids,
  type FrontierSolids,
} from "../../../apps/client/rendering/site/frontier-contact";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { native } from "../physics/static-contact-scene";
import type { substrate } from "../settlement/contour-measure";

export type Bearing = { readonly point: Vector3; readonly owner: string };
export type Grade = ReturnType<typeof substrate>;

/** @param pages - The retained field and signed outer ring in one metric frame.
 * @param previous - Tree centres before cut-aware seating.
 * @returns Every changed or cross-owner collar for a separate native test.
 * Only the lowest row and column could require a support page outside the
 * acquired 5x5 window. Never extrapolate from a neighbour's enclosing box. */
export function verifyCollars(pages: Map<string, Grade>, previous: Map<string, Vector3>) {
  const samples: Bearing[] = [];
  const seen = new Set<string>();
  let cross = 0,
    changed = 0,
    maximum = 0,
    err = 0;
  for (const [id, page] of pages)
    for (const [key, point] of page.feet) {
      const [, x, z] = key.split(":");
      if (Number(x) === -frontierSide || Number(z) === -frontierSide) continue;
      if (seen.has(key)) throw Error("Duplicate tree: " + key);
      seen.add(key);
      let y = page.at(point.x, point.z),
        owner = id;
      if (y === undefined) {
        for (const [name, land] of pages) {
          y = land.at(point.x, point.z);
          if (y !== undefined) {
            owner = name;
            break;
          }
        }
      }
      if (y === undefined) throw Error("Uncovered root: " + key);
      err = Math.max(err, Math.abs(y - point.y));
      if (owner !== id) cross++;
      const old = previous.get(key);
      if (!old || old.x !== point.x || old.z !== point.z) throw Error("Moved root: " + key);
      maximum = Math.max(maximum, Math.abs(y - old.y));
      const moved = Math.abs(old.y - y) > 0.00025;
      if (moved) changed++;
      if (moved || id !== owner) samples.push({ point, owner });
    }
  expect(seen.size).toBeGreaterThan(500);
  expect(err).toBeLessThan(0.00025);
  expect(cross).toBeGreaterThan(0);
  expect(changed).toBeGreaterThan(0);
  expect(maximum).toBeGreaterThan(0.1);
  return samples;
}

/** @param field - Exact independently authorized field.
 * @param home - Retained physical packet. @param pages - Full ring of signed packets.
 * @param samples - Off-page and corrected tree collars in survey metres.
 * A vertical ray through the hollow axis of each stem reaches the real
 * cooked triangle, even if another signed body owns precisely that triangle. */
export async function verifyRing(
  field: SiteFrontier,
  home: SiteGeometry,
  pages: Map<string, SiteGeometry>,
  samples: readonly Bearing[],
) {
  const signal = new AbortController().signal;
  await native(async (scene, physics) => {
    const base = await prepareFrontierSolids(scene, field, home, signal);
    const blocks: FrontierSolids[] = [];
    const contacts = frontierContacts(scene, field, base, () => !signal.aborted);
    try {
      for (let z = -1; z <= 3; z++)
        for (let x = -1; x <= 3; x++) {
          const cell: Cell = [x, z];
          const geo = pages.get("frontier:" + cell.join(":"));
          const max = 1536 * 1024 - (geo ? frontierPacketBytes(geo) : 0);
          blocks.push(await prepareFrontierSolids(scene, field, geo, signal, cell, undefined, max));
        }
      expect(contacts.admit([1, 1], blocks), contacts.rejection).toBe(true);
      const ready = contacts.ready;
      assert(ready);
      const domain = () => ready.ground.current();
      const ray = createSolidRayQuery(scene, domain, 0.2, siteWalker.endpointError);
      let max = 0,
        outside = 0;
      for (const { point, owner } of samples) {
        const x = point.x - ready.origin[0],
          z = point.z - ready.origin[1],
          y = point.y;
        const hit = ray({ ...domain(), from: [x, y + 0.024, z], to: [x, y - 0.024, z] });
        // Never let a visible tree in the excluded outer apron grant native
        // coverage. That one-station inset has no complete ownership halo.
        if (Math.max(Math.abs(x), Math.abs(z)) >= (2.5 * frontierSide - 1) * field.plan.cellSize) {
          expect(hit).toMatchObject({ kind: "Incomplete", reason: "coverage" });
          outside++;
          continue;
        }
        assert(hit.kind === "Hit", JSON.stringify({ point, hit, owner }));
        expect(hit.owner).toBe(owner);
        max = Math.max(max, Math.abs(hit.position[1] - y));
      }
      expect(outside).toBeGreaterThan(0);
      expect(samples.length - outside).toBeGreaterThan(15);
      expect(max).toBeLessThan(0.004);
    } finally {
      contacts.dispose();
      for (const block of blocks) block.dispose();
      base.dispose();
    }
    expect(physics.getBodies()).toHaveLength(0);
  });
}
