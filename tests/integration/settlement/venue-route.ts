import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { expect } from "vitest";
import {
  sitePose,
  type SiteGeometry,
  type SitePlan,
  type SitePlacement,
} from "@scenurgy/settlement-pack";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { installSiteGround, siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { native } from "../physics/static-contact-scene";

const facing = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;
/** Derive our own waypoints from occupied paving, not the solver's proof. The
 * last station before an entrance is OUTSIDE the reserved odd-depth parcel. */
function route(plan: SitePlan, from: SitePlacement, to: SitePlacement) {
  const n = plan.size;
  const front = (p: SitePlacement) => {
    const [dx, dz] = facing[p.turn],
      reach = (p.depth + 1) / 2;
    return p.at[0] + dx * reach + n * (p.at[1] + dz * reach);
  };
  const start = front(from),
    end = front(to),
    parents = new Map([[start, -1]]),
    queue = [start];
  expect(plan.tiles[start]?.road).toBe(true);
  for (const i of queue) {
    if (i === end) break;
    for (const [dx, dz] of facing) {
      const x = (i % n) + dx,
        j = i + dx + n * dz;
      if (x < 0 || x >= n || parents.has(j) || !plan.tiles[j]?.road) continue;
      parents.set(j, i);
      queue.push(j);
    }
  }
  if (!parents.has(end)) throw Error("The new threshold is disconnected");
  const steps: number[] = [];
  for (let i = end; i !== -1; i = parents.get(i) ?? -1) steps.push(i);
  return steps.reverse();
}

/** @param before - Prior occupied survey. @param plan - Recovered extension.
 * @param mesh - Exact near geometry for the joined survey.
 * @param host - The newly selected provider. @returns Checks one uninterrupted trip and return. */
export async function walkWorkroom(
  before: SitePlan,
  plan: SitePlan,
  mesh: SiteGeometry,
  host: SitePlacement,
) {
  const startRoute = before.placed
    .map((origin) => ({ origin, stations: route(plan, origin, host) }))
    .sort((a, b) => b.stations.length - a.stations.length)[0];
  if (!startRoute) throw Error("No prior approach");
  const { stations, origin } = startRoute,
    metre = (x: number) => (x + 0.5 - plan.size / 2) * plan.cellSize;
  expect(stations.filter((i) => before.tiles[i]?.road).length).toBeGreaterThan(1);
  expect(stations.some((i) => !before.tiles[i]?.road)).toBe(true);
  const points = stations.map(
    (i) => [metre(i % plan.size), metre(Math.floor(i / plan.size))] as const,
  );
  const start = points[0];
  if (!start) throw Error("Missing older approach");
  points.push([metre(host.at[0]), metre(host.at[1])]);
  const signal = new AbortController().signal;
  await native(async (scene, engine) => {
    const surfaces = await readSiteSurfaces(mesh, plan, signal);
    if (!surfaces) throw Error("Missing contact geometry");
    const ground = await installSiteGround(scene, plan, surfaces, signal);
    if (!ground) throw Error("Missing lease");
    try {
      const bodies = [...engine.getBodies()];
      expect(bodies).toHaveLength(plan.placed.length + 1);
      const ray = createSolidRayQuery(scene, () => ground.current(), 16, 1e-5);
      for (const child of plan.placed.filter((p) => p.bay?.owner === host.id)) {
        const c = sitePose(child, plan.cellSize),
          half = (plan.size * plan.cellSize) / 2,
          x = c.x - half,
          z = c.z - half;
        expect(
          ray({ ...ground.current(), from: [x, child.y + 1.4, z], to: [x, child.y - 0.2, z] }),
        ).toMatchObject({ kind: "Hit", owner: "site:" + child.id });
      }
      const { controller } = ground;
      expect(controller.reset(ground.current(), [start[0], origin.y + 1.15, start[1]]).kind).toBe(
        "Placed",
      );
      const go = ([x, z]: readonly [number, number]) => {
        for (let i = 0; i < 250; i++) {
          const pose = controller.snapshot();
          if (!pose) throw Error("Lost support");
          const dx = x - pose.centre[0],
            dz = z - pose.centre[2];
          if (Math.hypot(dx, dz) < 0.00005) return;
          const size = Math.max(siteWalker.stepMetres, Math.hypot(dx, dz));
          ground.advance();
          const moved = controller.step(ground.current(), [dx / size, dz / size]);
          if (moved.kind !== "Moved")
            throw Object.assign(Error("Blocked approach"), { moved, pose, x, z });
        }
        throw Error("Missed a station");
      };
      points.forEach(go);
      expect(controller.snapshot()?.support).toBe("site:" + host.id);
      points.reverse().forEach(go);
      expect(controller.snapshot()?.support).toBe("survey:land");
      expect(engine.getBodies().every((b, i) => b === bodies[i])).toBe(true);
      expect(engine.getBodies()).toHaveLength(bodies.length);
    } finally {
      ground.dispose();
    }
    expect(engine.getBodies()).toHaveLength(0);
  });
}
