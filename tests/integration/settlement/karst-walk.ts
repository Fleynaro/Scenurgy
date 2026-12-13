import { expect } from "vitest";
import { inspectKarst, materializeSiteKarst, sitePose } from "@scenurgy/settlement-pack";
import type { SiteGeometry, SitePlan } from "@scenurgy/settlement-pack";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { withGalleryGround } from "./gallery-walk";

/** @param plan - Cold, retained, oriented parcel.
 * @param mesh - Whole admitted survey with all actual solids and markers.
 * @param profile - Installed section edition for independent local route measurement.
 * @returns Number of accepted player ticks. Start once on unmodified land,
 * enter through the aperture, walk into every measured terminal, contact
 * its cap and return from there. Nothing teleports between the daughter
 * passages and the function never mutates the contact profile. */
export function walkKarst(
  plan: SitePlan,
  mesh: SiteGeometry,
  profile?: "eroded/v1" | "incised/v1",
) {
  return withGalleryGround(plan, mesh, (ground, surfaces) => {
    const item = plan.placed.find((i) => i.form === "karst:Karst");
    if (!item) throw Error("Absent survey passage");
    const local = materializeSiteKarst(item, plan.cellSize, plan.seed, 16, profile);
    const check = inspectKarst(item, local, profile);
    if (!check) throw Error("Unreadable transferred network");
    const p = sitePose(item, plan.cellSize),
      angle = (p.turn * Math.PI) / 2;
    const sin = Math.round(Math.sin(angle)),
      cos = Math.round(Math.cos(angle));
    const centre = (plan.size * plan.cellSize) / 2;
    const front = ((item.depth + 1) * plan.cellSize) / 2;
    const x0 = p.x - centre + front * sin,
      z0 = p.z - centre + front * cos;
    expect(ground.controller.reset(ground.current(), [x0, item.y + 1.15, z0])).toMatchObject({
      kind: "Placed",
    });
    const stride = siteWalker.stepMetres;
    const actor = "site:" + item.id;
    let ticks = 0;
    let previousY = ground.controller.snapshot()?.centre[1];
    const step = (x: number, z: number) => {
      ground.advance();
      const moved = ground.controller.step(ground.current(), [
        cos * x + sin * z,
        cos * z - sin * x,
      ]);
      if (moved.kind === "Moved") {
        if (profile === "incised/v1") {
          const y = ground.controller.snapshot()?.centre[1];
          if (
            y === undefined ||
            previousY === undefined ||
            Math.abs(previousY - y) > siteWalker.stepMetres * siteWalker.maxGrade
          )
            throw Error("Unmeasured native step");
          previousY = y;
        }
        ticks++;
      }
      return moved;
    };
    const walk = (x: number, z: number, n: number) => {
      for (let i = 0; i < n; i++) {
        const action = step(x, z);
        if (action.kind !== "Moved")
          throw Error("Passage stopped at " + String(ticks) + ": " + JSON.stringify(action));
      }
    };
    const threshold = Math.round((front - check.junction[2]) / stride);
    walk(0, -1, threshold);
    for (const { bend, end, path } of check.exits) {
      const turn = Math.round(bend[0] / stride);
      walk(Math.sign(turn), 0, Math.abs(turn));
      const traverse = Math.round((front - end[2]) / stride) - threshold;
      walk(0, -1, traverse);
      const pose = ground.controller.snapshot();
      if (!pose || pose.support !== actor) throw Error("Lost ground attribution");
      expect(pose.centre[1]).toBeLessThan(item.y - 2.4);
      const look = (x: number, y: number, z: number, part: string) => {
        expect(surfaces.inspect(pose.centre, [x, y, z], 10)).toMatchObject({
          owner: item.id,
          part: "passage:" + path + ":" + part,
        });
      };
      look(0, -1, 0, "floor");
      look(0, 1, 0, "vault");
      look(-sin, 0, -cos, "endwall");
      // A marker alone is not proof of a closed end. Follow the actual
      // contact until the owner blocks the body, then retrace every tick.
      let count = 0;
      for (; count < 96; count++) {
        const move = step(0, -1);
        if (move.kind === "Moved") continue;
        expect(move).toMatchObject({ kind: "Blocked", reason: "obstacle", owner: actor });
        break;
      }
      expect(count).toBeGreaterThan(0);
      expect(count).toBeLessThan(96);
      walk(0, 1, count + traverse);
      walk(-Math.sign(turn), 0, Math.abs(turn));
    }
    walk(0, 1, threshold);
    const pose = ground.controller.snapshot();
    if (!pose) throw Error("Lost exterior");
    expect(pose.support).toBe("survey:land");
    expect(Math.hypot(pose.centre[0] - x0, pose.centre[2] - z0)).toBeLessThan(0.001);
    return ticks;
  });
}
