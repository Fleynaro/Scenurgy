import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { expect, it } from "vitest";
import { buildSiteGeometry } from "@scenurgy/settlement-pack";
import { roadSurface } from "@scenurgy/settlement-pack/frontier";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { avenueWorld } from "./site-avenue-world";
import { walkStreet } from "./site-street-walk";

it("walks a complete issued street between its two junctions with the original survey actor, recooking evicted pages on return", async () => {
  const { field, kit, plan } = await avenueWorld(false);
  expect(field.plan).toBe(plan);
  const original = buildSiteGeometry(plan, "near", 0, plan.size, undefined, kit.stock);
  const trip = await walkStreet(field, original, (scene, active) => {
    const { ground } = active;
    // The original failing ray was (-58.352, -51.600) in the
    // former centre-relative frame. Keep the identical WORLD
    // point and the original short range on the measured street.
    const ray = createSolidRayQuery(scene, () => ground.current(), 1, siteWalker.endpointError);
    const x = -73.402 - active.origin[0],
      z = -66.65 - active.origin[1];
    const y = roadSurface(field.sample(-10, -9).y, false);
    expect(field.sample(-10, -9).road).toBe(true);
    expect(field.sample(-10, -8).road).toBe(true);
    expect(y).toBeCloseTo(0.07270217985234463, 9);
    for (const d of [-0.005, -0.000125, 0, 0.000125, 0.005]) {
      const hit = ray({
        ...ground.current(),
        from: [x, y + 0.03, z + d],
        to: [x, y - 0.03, z + d],
      });
      if (hit.kind !== "Hit") throw Error(JSON.stringify({ x, z, d, hit }));
      const left = "frontier:-2:-2",
        right = "frontier:-2:-1";
      expect(Math.abs(hit.position[1] - y)).toBeLessThan(0.004);
      expect(hit.normal[1]).toBeGreaterThanOrEqual(0.85);
      expect([left, right]).toContain(hit.owner);
      if (Math.abs(d) === 0.005) expect(hit.owner).toBe(d < 0 ? left : right);
    }
  });
  // Keep this known route from degenerating into a shorter smoke
  // test if an old street, chapter of the route or return disappears.
  expect(trip.counts).toEqual({
    ticks: 13120,
    rebases: 44,
    rebuilt: 157,
    evicted: 220,
    issued: 126,
  });
}, 60000);
