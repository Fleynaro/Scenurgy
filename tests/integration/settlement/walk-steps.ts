import { expect } from "vitest";
import type { Vec3 } from "@scenurgy/contracts";
import {
  siteFlights,
  sitePose,
  type SitePlan,
  type SitePlacement,
  type SiteGeometry,
} from "@scenurgy/settlement-pack";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { withGalleryGround } from "./gallery-walk";

/** @param plan - Recovered world. @param mesh - Certified near delivery.
 * @param host - One entered building. @param path - Measured floor stations.
 * @param n - Rises per adjacent floor pair. @param visit - Native, separate
 * furniture owners that must be visible within arm's reach along the walk.
 * @param stop - Optional final threshold. Only a real obstacle at this
 * exact delivered leaf may stop the outbound journey instead of crossing.
 * @param sightM - Exact optical probe distance from a reached station;
 * defaults to the existing arm-length inspection, not a pickup grant.
 * @returns Actual moved ticks. Releasing a stride or touching the landing
 * cannot replace the full ascent, round trip and real street return. */
export async function walkSteps(
  plan: SitePlan,
  mesh: SiteGeometry,
  host: SitePlacement,
  path: readonly Vec3[],
  n: number,
  visit: readonly string[] = [],
  stop?: { readonly part: string; readonly plane: Vec3 },
  sightM = 1.12,
) {
  const measured = siteFlights(mesh, plan);
  if (!measured) throw Error("Missing mechanical receipt");
  const p = sitePose(host, plan.cellSize),
    half = (plan.size * plan.cellSize) / 2,
    d = ((host.depth + 1) * plan.cellSize) / 2;
  const yaw = (p.turn * Math.PI) / 2;
  const start: Vec3 = [
    p.x - half + Math.round(Math.sin(yaw)) * d,
    host.y + 1.15,
    p.z - half + Math.round(Math.cos(yaw)) * d,
  ];
  return withGalleryGround(plan, mesh, (ground, surfaces) => {
    const { controller } = ground;
    const entry = controller.reset(ground.current(), start);
    expect(entry, JSON.stringify(entry)).toMatchObject({
      kind: "Placed",
      pose: { support: "survey:land" },
    });
    const remaining = new Set(visit);
    let stopped = false;
    let ticks = 0,
      moves = 0;
    for (const sign of [1, -1]) {
      let climbs = 0,
        wait = 0;
      const seen = new Set<string>();
      for (const [X, Y, Z] of sign === 1 ? path : [...path.slice(0, -1).reverse(), start]) {
        for (;;) {
          const prior = controller.snapshot();
          if (!prior) throw Error("No planted state");
          const [x, y, z] = prior.centre;
          const dx = X - x,
            dz = Z - z;
          if (Math.hypot(dx, dz) < 0.0001) break;
          if (Math.min(Math.abs(dx), Math.abs(dz)) > 0.0001 || ++ticks > 5000)
            throw Error("Invalid walk " + JSON.stringify({ prior, X, Y, Z }));
          const input = (a: number) =>
            Math.abs(a) < 0.0001
              ? 0
              : Math.sign(a) * Math.min(1, Math.abs(a) / siteWalker.stepMetres);
          ground.advance();
          const move = controller.step(ground.current(), [input(dx), input(dz)]);
          if (move.kind === "Idle") {
            wait++;
            continue;
          }
          if (stop && sign === 1 && move.kind === "Blocked") {
            expect([X, Y, Z]).toEqual(path.at(-1));
            expect(move).toMatchObject({ reason: "obstacle", owner: "site:" + host.id });
            expect(controller.snapshot()).toEqual(prior);
            const distance = Math.hypot(stop.plane[0] - x, stop.plane[2] - z);
            expect(distance).toBeGreaterThan(siteWalker.radius - 0.003);
            expect(distance).toBeLessThan(
              siteWalker.radius + siteWalker.skinMetres + siteWalker.stepMetres + 0.003,
            );
            const length = Math.hypot(dx, dz);
            const contact = surfaces.inspect(
              prior.centre,
              [dx / length, 0, dz / length],
              distance + 0.05,
            );
            expect(contact?.part.replace(/^outer\./u, "").startsWith(stop.part)).toBe(true);
            stopped = true;
            break;
          }
          if (move.kind !== "Moved")
            throw Error("Failed walk: " + JSON.stringify({ prior, move, X, Y, Z, ticks }));
          moves++;
          const delta = move.pose.centre[1] - y;
          if (Math.abs(delta) > 0.1) {
            const hit = surfaces.inspect(move.pose.centre, [0, -1, 0], 1);
            expect(hit?.owner).toBe(host.id);
            const top = hit?.part.endsWith(".tread." + String(n) + ".floor");
            if (top) expect(sign).toBe(1);
            else expect(hit?.part).toMatch(/^stride\.\d+\.tread\.\d+$/u);
            if (hit) seen.add(hit.part);
            expect(wait).toBeGreaterThanOrEqual(3);
            expect(delta * sign).toBeCloseTo(measured.flights[0]?.rise ?? -1, 4);
            expect(move.pose.support.startsWith("flight:")).toBe(!hit?.part.endsWith(".tread.0"));
            climbs++;
          }
          wait = 0;
        }
        if (Y !== start[1]) {
          for (const id of remaining) {
            const b = mesh.owners.find((p) => p.id === id)?.bounds;
            if (!b || Math.abs(b.min[1] - Y) > 0.001) continue;
            const dx = (b.min[0] + b.max[0]) / 2 - X,
              dz = (b.min[2] + b.max[2]) / 2 - Z,
              l = Math.hypot(dx, dz);
            if (!(l > 0.01 && l < Math.max(2.25, sightM + 1))) continue;
            // An optical check is not an occupancy proxy; it must hit
            // parts of this exact owner and no intervening native wall.
            const heights = sightM === 1.12 ? [0.5] : [0.5, 0.25, 0.75];
            if (
              heights.some(
                (height) =>
                  surfaces.inspect([X, Y + (b.max[1] - Y) * height, Z], [dx / l, 0, dz / l], sightM)
                    ?.owner === id,
              )
            )
              remaining.delete(id);
          }
          const pose = controller.snapshot();
          if (!pose) throw Error("No stance");
          const part = surfaces.inspect(pose.centre, [0, -1, 0], 1)?.part;
          // Legacy room interiors cook on this backend's 1/512 m
          // local grid. Actual flight surfaces retain their stricter
          // independent support agreement in the controller itself.
          const tolerance = part?.startsWith("stride.") ? 0.000021 : 0.001;
          expect(
            Math.abs(pose.centre[1] - Y - siteWalker.height / 2 - siteWalker.skinMetres),
          ).toBeLessThan(tolerance);
        }
      }
      expect(climbs).toBe((host.floors - 1) * n);
      expect(seen.size).toBe(climbs);
    }
    expect(controller.snapshot()?.support).toBe("survey:land");
    expect([...remaining]).toEqual([]);
    expect(stopped).toBe(!!stop);
    return moves;
  });
}
