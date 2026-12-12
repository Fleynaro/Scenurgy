import { expect } from "vitest";
import type { Scene } from "@babylonjs/core/scene";
import type { Cell, SiteGeometry } from "@scenurgy/settlement-pack";
import {
  frontierOrigin,
  frontierSide,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import type { FrontierReady } from "../../../apps/client/rendering/site/frontier-contact";
import {
  readSiteSurfaces,
  type SiteSurfaces,
} from "../../../apps/client/rendering/site/physical-surfaces";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { blockOf } from "../assets/site-avenue-world";
import { dirs, front, pavedFront } from "../settlement/site-footpath";
import type { northMotion } from "./north-motion";
import type { northLease } from "./north-lease";
import type { northRoute } from "./north-route";

const same = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1];

/** @param scene - Real resident bodies. @param field - Station and height source.
 * @param trip - Independent cold path; never a source of geometry.
 * @param lease - Pages actually delivered for the actor.
 * @param motion - Single carried actor. @param mesh - Near worker receipt.
 * @param surfaces - Optical readback of that same packet.
 * @param signal - Physics lifetime. @returns Independent waypoint checks. */
export function northVisits(
  scene: Scene,
  field: SiteFrontier,
  trip: ReturnType<typeof northRoute>,
  lease: Awaited<ReturnType<typeof northLease>>,
  motion: ReturnType<typeof northMotion>,
  mesh: SiteGeometry,
  surfaces: SiteSurfaces,
  signal: AbortSignal,
) {
  const { home, shop, cave, lamp } = trip;
  const { plan } = field;
  const pitch = plan.cellSize;
  const visits = { house: 0, light: 0, shop: 0, deck: 0, cavern: 0 };
  async function visit(at: Cell, window: FrontierReady) {
    const { centre } = motion.here(window);
    if (same(at, home.front)) {
      // The page of the building centre can differ from the one supplying
      // the street. Read the actual surveyed slab in its owner's coordinates.
      const lot = blockOf(home.item.at),
        stock = lease.mesh(home.item.at);
      const [ox, oz] = frontierOrigin(plan, lot);
      const [x, z] = pavedFront(stock, home.item.id);
      const local = await readSiteSurfaces(
        stock,
        { size: frontierSide, cellSize: pitch, placed: [home.item] },
        signal,
      );
      if (!local) throw Error("No physical signed stock");
      const id = "district:" + home.item.id;
      motion.visit(window, at, [x + ox, z + oz], id, ([u, y, v]) => {
        const here = [u - ox, y, v - oz] as const;
        expect(local.inspect(here, [0, -1, 0], 1.4)).toMatchObject({
          owner: home.item.id,
          part: "frontage.walk",
        });
        const [dx, dz] = dirs[home.item.turn];
        const door = local.inspect(here, [-dx, 0, -dz], pitch * 3);
        expect(door?.owner).toBe(home.item.id);
        expect(door?.part).toContain(".door.leaf.");
        // Bracket only the optically identified leaf, never an unrelated
        // solid behind it. Measure its outside plane from signed vertices.
        let face = Infinity;
        for (const b of stock.batches)
          for (const p of b.parts) {
            if (p.owner !== home.item.id || p.part !== door?.part) continue;
            for (let i = p.firstFace * 3; i < (p.firstFace + p.faceCount) * 3; i++) {
              const k = 3 * Number(b.indices[i]);
              face = Math.min(
                face,
                (here[0] - Number(b.positions[k])) * dx +
                  (here[2] - Number(b.positions[k + 2])) * dz,
              );
            }
          }
        expect(face).toBeGreaterThan(siteWalker.radius);
        expect(face).toBeLessThan(3 * pitch);
        const { ground, origin } = window;
        const ray = createSolidRayQuery(scene, () => ground.current(), 1, siteWalker.endpointError);
        const along = (d: number) => [u - origin[0] - dx * d, y, v - origin[1] - dz * d] as const;
        const hit = ray({ ...ground.current(), from: along(face - 0.05), to: along(face + 0.05) });
        if (hit.kind !== "Hit") throw Error(JSON.stringify({ id, face, hit }));
        expect(hit.owner).toBe(id);
        expect(Math.abs(hit.distance - 0.05)).toBeLessThan(0.004);
        visits.house++;
      });
    }
    if (same(at, [7, 7])) {
      expect(surfaces.inspect(centre, [1, 0, 0], pitch + 0.1)).toMatchObject({
        owner: lamp.id,
        part: "shaft",
      });
      visits.light++;
    }
    if (same(at, front(shop))) {
      motion.visit(window, at, pavedFront(mesh, shop.id), "site:" + shop.id, (p) => {
        expect(surfaces.inspect(p, [0, -1, 0], 1.4)).toMatchObject({
          owner: shop.id,
          part: "frontage.walk",
        });
        visits.shop++;
      });
    }
    if (same(at, [16, 17])) {
      expect(surfaces.inspect(centre, [0, -1, 0], 1.4)).toMatchObject({
        owner: null,
        part: "bridge-deck",
      });
      visits.deck++;
    }
    if (same(at, front(cave))) {
      if (!visits.house || !visits.shop || !visits.light || !visits.deck)
        throw Error("Did not arrive from the signed branch");
      const [x, z] = motion.point(cave.at),
        [dx, dz] = dirs[cave.turn];
      const depth = 0.67 * (((cave.depth - 1) * pitch) / 2 - 0.5);
      motion.visit(window, at, [x - dx * depth, z - dz * depth], "site:" + cave.id, (p) => {
        expect(p[1]).toBeLessThan(cave.y - 1.5);
        expect(surfaces.inspect(p, [0, -1, 0], 3)).toMatchObject({ owner: cave.id, part: "floor" });
        expect(surfaces.inspect(p, [0, 1, 0], 4)).toMatchObject({ owner: cave.id, part: "vault" });
        visits.cavern++;
      });
    }
  }
  return { visits, visit };
}
