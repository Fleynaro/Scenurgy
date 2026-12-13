import { expect } from "vitest";
import {
  inspectDescent,
  materializeDescent,
  sitePose,
  type SiteGeometry,
  type SitePlan,
  type DescentDemand,
} from "@scenurgy/settlement-pack";
import type { Vec3 } from "@scenurgy/contracts";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { withGalleryGround } from "./gallery-walk";

/** @param plan - Cold plan in the live frame. @param mesh - Actual worker
 * near packet with unedited contacts. @param q - Installed grant.
 * @returns Number of grounded ticks, including the uphill return. A ray
 * from the lower floor must encounter the intervening slab before the
 * exact XZ of the upper walking surface. The visual hit is a second check. */
export function walkDescent(plan: SitePlan, mesh: SiteGeometry, q: DescentDemand) {
  return withGalleryGround(plan, mesh, (ground, surfaces, scene) => {
    const owner = plan.placed.find(
      (i) => i.form === (q.talus === undefined ? "fold:Sink" : "rift:Sink"),
    );
    if (!owner) throw Error("Missing folded owner");
    const read = inspectDescent(
      owner,
      materializeDescent(q, owner, plan.cellSize, plan.seed, 16),
      q,
    );
    if (read.kind !== "Measured") throw Error("Lost descent " + read.reason);
    const p = sitePose(owner, plan.cellSize),
      angle = (p.turn * Math.PI) / 2;
    const sx = Math.round(Math.sin(angle)),
      sz = Math.round(Math.cos(angle));
    const centre = (plan.cellSize * plan.size) / 2,
      front = ((owner.depth + 1) * plan.cellSize) / 2;
    const x0 = p.x - centre + front * sx,
      z0 = p.z - centre + front * sz;
    expect(ground.controller.reset(ground.current(), [x0, owner.y + 1.15, z0])).toMatchObject({
      kind: "Placed",
    });
    const ray = createSolidRayQuery(scene, () => ground.current(), 12, siteWalker.endpointError);
    const stride = siteWalker.stepMetres;
    const actor = "site:" + owner.id;
    // The cut goes between the two extreme station *centres*. It does
    // not begin at the boundary of the outermost half-cell. Compute the
    // cut plane in raw metres from the cold survey before reading a hit.
    const rim = ((owner.depth - 1) * plan.cellSize) / 2;
    const rx = p.x - centre + rim * sx,
      rz = p.z - centre + rim * sz;
    const observed: { distance: number; solid: string; optical: string | null }[] = [];
    let tx = 0,
      tz = 0,
      ticks = 0;
    const move = (u: number, v: number) => {
      ground.advance();
      const step = ground.controller.step(ground.current(), [u * sz + v * sx, v * sz - u * sx]);
      if (step.kind !== "Moved")
        throw Error("Descent tick " + [ticks, tx, tz].join("/") + " " + JSON.stringify(step));
      tx += u;
      tz += v;
      ticks++;
      const walker = ground.controller.snapshot();
      if (!walker) throw Error("Missing physical observer");
      const distance = front + tz * stride - rim;
      const world = (walker.centre[0] - rx) * sx + (walker.centre[2] - rz) * sz;
      if (Math.abs(world - distance) > 0.000001 || distance === 0) throw Error("Drift at the cut");
      const required = distance < 0 ? actor : "survey:land";
      if (walker.support !== required)
        throw Error("Wrong support at " + [ticks, world, required, walker.support].join("/"));
      // Direct physical ray and arc-independent optical pick at the two
      // samples straddling the plane, in both directions. Never reset.
      if (Math.abs(distance) < stride) {
        const eye = walker.centre;
        const native = ray({ ...ground.current(), from: eye, to: [eye[0], eye[1] - 2, eye[2]] });
        const optical = surfaces.inspect(eye, [0, -1, 0], 2);
        if (native.kind !== "Hit" || !optical) throw Error("Missing measured support");
        expect(native.owner).toBe(required);
        expect(optical.part).toBe(distance < 0 ? "approach" : "ground");
        observed.push({ distance, solid: native.owner, optical: optical.owner });
      }
    };
    const follow = (a: number, b: number) => {
      const x = Math.round(a / stride),
        z = Math.round((b - front) / stride);
      if (tx !== x && tz !== z) throw Error("Uncertified diagonal");
      while (tx !== x || tz !== z) move(Math.sign(x - tx), Math.sign(z - tz));
    };
    let crest: Vec3 | undefined;
    for (const [x, y, z] of read.route) {
      follow(x, z);
      const walker = ground.controller.snapshot();
      if (!walker) throw Error("Lost upper walk");
      if (x !== 0 || z !== -6) continue;
      const eye = walker.centre;
      const hit = (dy: number, suffix: string) => {
        const result = ray({ ...ground.current(), from: eye, to: [eye[0], eye[1] + dy, eye[2]] });
        if (result.kind !== "Hit" || result.owner !== actor) throw Error("No native layer contact");
        expect(surfaces.inspect(eye, [0, Math.sign(dy), 0], 6)).toMatchObject({
          owner: owner.id,
          part: "descent:" + (crest ? "3" : "0") + ":" + suffix,
        });
        return result.position;
      };
      const floor = hit(-2, "floor"),
        roof = hit(4, "vault");
      expect(Math.abs(floor[1] - owner.y - y)).toBeLessThan(0.009);
      expect(roof[1] - floor[1]).toBeGreaterThan(siteWalker.height);
      if (!crest) crest = floor;
      else {
        expect(Math.hypot(crest[0] - floor[0], crest[2] - floor[2])).toBeLessThan(0.001);
        expect(Math.abs(crest[1] - floor[1] - q.fallMm / 1000)).toBeLessThan(0.009);
        expect(crest[1] - roof[1]).toBeGreaterThan(0.44);
        expect(surfaces.inspect(eye, [-read.side * sz, 0, read.side * sx], 4)).toMatchObject({
          owner: owner.id,
          part: "descent:3:endwall",
        });
      }
    }
    expect(crest).toBeDefined();
    for (const [x, , z] of [...read.route].reverse()) follow(x, z);
    follow(0, front);
    // Keep the very same four independent observations. Advancing or
    // delaying the cut by one tick must fail with either signed heading.
    const matches = (shift: number) =>
      observed.every(({ distance, solid, optical }) =>
        distance < shift
          ? solid === actor && optical === owner.id
          : solid === "survey:land" && optical === null,
      );
    expect(observed.map((o) => o.solid)).toEqual(["survey:land", actor, actor, "survey:land"]);
    expect([matches(0), matches(stride), matches(-stride)]).toEqual([true, false, false]);
    const final = ground.controller.snapshot();
    if (!final) throw Error("Lost approach");
    expect(final.support).toBe("survey:land");
    expect(Math.hypot(final.centre[0] - x0, final.centre[2] - z0)).toBeLessThan(0.001);
    return ticks;
  });
}
