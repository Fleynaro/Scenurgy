import { expect } from "vitest";
import {
  sitePose,
  type SitePoint,
  type SiteGeometry,
  type SitePlan,
  type SitePlacement,
} from "@scenurgy/settlement-pack";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { withGalleryGround } from "./gallery-walk";

/** @param plan - Signed plan, cold. @param role - Its assigned replacement.
 * @param mesh - Actual retained physical schedule. @param route - Centre line
 * independently measured on the owner's triangles.
 * @param roads - Additional public road intervals beyond each exterior
 * station, in the orientation of this particular straight approach pair.
 * @returns Total accepted native ticks from a single spawn in daylight.
 * Segment endpoints are approached by whole strides, not reset into place.
 * No switch of the movement profile on the rock or on the steep outer ramps. */
export function walkThrough(
  plan: SitePlan,
  role: SitePlacement,
  mesh: SiteGeometry,
  route: readonly SitePoint[],
  roads?: { front: number; rear: number },
) {
  return withGalleryGround(plan, mesh, (ground, surfaces) => {
    const pose = sitePose(role, plan.cellSize),
      angle = (pose.turn * Math.PI) / 2;
    const sin = Math.round(Math.sin(angle)),
      cos = Math.round(Math.cos(angle)),
      middle = (plan.size * plan.cellSize) / 2;
    const terminal = ((role.depth + 1) * plan.cellSize) / 2,
      front = terminal + (roads?.front ?? 0) * plan.cellSize;
    const x0 = pose.x - middle + sin * front,
      z0 = pose.z - middle + cos * front;
    expect(ground.controller.reset(ground.current(), [x0, role.y + 1.15, z0])).toMatchObject({
      kind: "Placed",
    });
    const measure = () => {
      const now = ground.controller.snapshot();
      if (!now) throw Error("Lost physical stamp");
      return now;
    };
    const owner = "site:" + role.id;
    let ticks = 0,
      maxRise = 0;
    const step = (x: number, z: number) => {
      const previous = measure();
      ground.advance();
      const action = ground.controller.step(ground.current(), [x, z]);
      if (action.kind !== "Moved")
        throw Error(
          "Walk failed at tick " + String(ticks) + ": " + JSON.stringify({ action, previous }),
        );
      maxRise = Math.max(maxRise, Math.abs(action.pose.centre[1] - previous.centre[1]));
      ticks++;
    };
    const journal: [number, number][] = [];
    const stride = siteWalker.stepMetres;
    const travel = (u: number, v: number) => {
      const [x, , z] = measure().centre,
        dx = pose.x - middle + u * cos + v * sin - x,
        dz = pose.z - middle + v * cos - u * sin - z;
      const length = Math.hypot(dx, dz);
      for (let n = Math.round(length / stride); n > 0; n--) {
        const ax = dx / length,
          az = dz / length;
        step(ax, az);
        journal.push([ax, az]);
      }
    };
    const road = (v: number) => {
      travel(0, v);
      const here = measure();
      expect(here.support).toBe("survey:land");
      expect(surfaces.inspect(here.centre, [0, -1, 0], 3)).toMatchObject({
        owner: null,
        part: "path",
      });
    };
    if (roads) for (let i = roads.front; i >= 0; i--) road(terminal + i * plan.cellSize);
    for (const [i, [u, , v]] of route.entries()) {
      travel(u, v);
      const current = measure();
      if (i === 0) continue;
      expect(current.support).toBe(owner);
      if (i >= 4 && i < route.length - 5) {
        expect(surfaces.inspect(current.centre, [0, 1, 0], 8)).toMatchObject({
          owner: role.id,
          part: "traverse:vault",
        });
        expect(surfaces.inspect(current.centre, [0, -1, 0], 8)).toMatchObject({
          owner: role.id,
          part: "traverse:floor",
        });
      }
    }
    const rear = measure().centre;
    expect(Math.abs(rear[1] - role.y - siteWalker.height / 2)).toBeLessThan(0.04);
    expect(surfaces.inspect(rear, [0, 1, 0], 20)).toBeNull();
    expect(surfaces.inspect(rear, [0, -1, 0], 6)).toMatchObject({
      owner: role.id,
      part: "landing:floor",
    });
    if (roads) for (let i = 0; i <= roads.rear; i++) road(-terminal - i * plan.cellSize);
    for (const [x, z] of journal.reverse()) step(-x, -z);
    const finish = measure();
    expect(finish.support).toBe("survey:land");
    expect(Math.hypot(finish.centre[0] - x0, finish.centre[2] - z0)).toBeLessThan(0.001);
    expect(maxRise).toBeLessThan(siteWalker.maxGrade * stride);
    return ticks;
  });
}
