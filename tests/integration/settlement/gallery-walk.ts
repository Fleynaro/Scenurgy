import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect } from "vitest";
import HavokPhysics from "@babylonjs/havok";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Vec3 } from "@scenurgy/contracts";
import { sitePathLiftM, sitePose } from "@scenurgy/settlement-pack";
import type { SitePlan, SiteGeometry, SitePlacement } from "@scenurgy/settlement-pack";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { installSiteGround, siteWalker } from "../../../apps/client/rendering/site/native-ground";

import type { SiteGround } from "../../../apps/client/rendering/site/native-ground";
import type { SiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";

/** @param plan - Restored foreground survey. @param mesh - The exact worker packet.
 * @param exercise - Compare actual support, chamber occlusion and controller motion
 * under a single native stamp sequence. @returns Its path-length observations. */
export async function withGalleryGround(
  plan: SitePlan,
  mesh: SiteGeometry,
  exercise: (ground: SiteGround, surfaces: SiteSurfaces, scene: Scene) => number,
): Promise<number> {
  const stop = new AbortController().signal;
  const surfaces = await readSiteSurfaces(mesh, plan, stop);
  if (!surfaces) throw Error("Missing survey surface readback");
  const binary = await readFile(
    join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
  );
  const native = await HavokPhysics({ wasmBinary: new Uint8Array(binary).buffer });
  const engine = new NullEngine(),
    scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.enablePhysics(Vector3.Zero(), new HavokPlugin(false, native));
  try {
    const ground = await installSiteGround(scene, plan, surfaces, stop);
    if (!ground) throw Error("Missing native gallery support");
    try {
      return exercise(ground, surfaces, scene);
    } finally {
      ground.dispose();
    }
  } finally {
    scene.dispose();
    engine.dispose();
  }
}

/** A clear lifted sweep alone missed both the top road lip and an abrupt
 * change of rolling support at the bottom. Use the actual native player's
 * full-stride transition test, owner map and optical readback instead.
 * @param plan - Restored World survey. @param mesh - Transferred near geometry.
 * @param approach - Optional inspected path from another front door to this gallery.
 * The controller is placed only once and must walk both directions without a teleport.
 * @returns Total successful movement ticks including the return journeys. */
export async function walkGalleries(
  plan: SitePlan,
  mesh: SiteGeometry,
  approach?: { readonly id: string; readonly cells: readonly number[]; readonly channel: number },
): Promise<number> {
  return withGalleryGround(plan, mesh, (ground, surfaces) => {
    let count = 0;
    for (const item of plan.placed.filter((i) => i.form === "hollow:Cavern")) {
      const p = sitePose(item, plan.cellSize),
        angle = (p.turn * Math.PI) / 2;
      const dx = Math.round(Math.sin(angle)),
        dz = Math.round(Math.cos(angle));
      const start = ((item.depth + 1) * plan.cellSize) / 2,
        origin = (plan.size * plan.cellSize) / 2;
      const sx = p.x - origin + start * dx,
        sz = p.z - origin + start * dz;
      const pitch = plan.cellSize,
        stride = siteWalker.stepMetres;
      // Quantize relative to the portal, not relative to the preceding point.
      // Rounding each edge in isolation would accumulate lateral drift on a
      // winding path. Here every station remains within half a tick per axis.
      const route =
        approach?.id === item.id
          ? approach.cells.map((i) => ({
              i,
              x: Math.round((((i % plan.size) + 0.5) * pitch - origin - sx) / stride),
              z: Math.round(((Math.floor(i / plan.size) + 0.5) * pitch - origin - sz) / stride),
            }))
          : [];
      if (route.length) expect(route.at(-1)).toMatchObject({ x: 0, z: 0 });
      const remote = route[0];
      const y0 = remote ? plan.tiles[remote.i]?.y : item.y;
      if (y0 === undefined) throw Error("Invalid route start");
      expect(
        ground.controller.reset(ground.current(), [
          sx + (remote?.x ?? 0) * stride,
          y0 + 1.15,
          sz + (remote?.z ?? 0) * stride,
        ]),
      ).toMatchObject({ kind: "Placed" });
      const walk = (points: typeof route) => {
        let crossed = false;
        for (let i = 1; i < points.length; i++) {
          const from = points[i - 1],
            to = points[i];
          if (!from || !to) throw Error("Missing route station");
          const u = to.x - from.x,
            v = to.z - from.z;
          if (!!u === !!v) throw Error("Expected a distinct cardinal station");
          for (let step = 0; step < Math.abs(u) + Math.abs(v); step++) {
            ground.advance();
            const moved = ground.controller.step(ground.current(), [Math.sign(u), Math.sign(v)]);
            if (moved.kind !== "Moved")
              throw Error(
                "Blocked approach " +
                  String(from.i) +
                  " → " +
                  String(to.i) +
                  " at " +
                  String(step) +
                  ": " +
                  JSON.stringify(moved),
              );
            count++;
          }
          const pose = ground.controller.snapshot();
          if (!pose) throw Error("Lost road pose");
          expect(
            Math.hypot(pose.centre[0] - sx - to.x * stride, pose.centre[2] - sz - to.z * stride),
          ).toBeLessThan(0.001);
          if (to.i === approach?.channel) {
            expect(surfaces.inspect(pose.centre, [0, -1, 0], 4)).toMatchObject({
              part: "bridge-deck",
            });
            crossed = true;
          }
        }
        if (points.length) expect(crossed).toBe(true);
      };
      walk(route);
      // Step from the actual assigned exterior station, across the centre
      // of the portal, to about two thirds of the internal passage.
      const n = Math.round((start + 0.65 * (start - plan.cellSize - 0.5)) / siteWalker.stepMetres);
      for (const sign of [-1, 1]) {
        for (let i = 1; i <= n; i++) {
          ground.advance();
          const moved = ground.controller.step(ground.current(), [sign * dx, sign * dz]);
          if (moved.kind !== "Moved")
            throw Error(
              "Gallery step " + String(i) + " at " + item.id + ": " + JSON.stringify(moved),
            );
          count++;
        }
        const state = ground.controller.snapshot();
        if (!state) throw Error("Lost gallery pose");
        const [x, y, z] = state.centre;
        if (sign < 0) {
          expect(state.support).toBe("site:" + item.id);
          expect(y).toBeLessThan(item.y - 1.5);
          expect(surfaces.inspect(state.centre, [0, -1, 0], 4)).toMatchObject({
            owner: item.id,
            part: "floor",
          });
          expect(surfaces.inspect(state.centre, [0, 1, 0], 4)).toMatchObject({
            owner: item.id,
            part: "vault",
          });
        } else {
          expect(Math.hypot(x - sx, z - sz)).toBeLessThan(0.0001);
          expect(state.support).toBe("survey:land");
        }
      }
      walk([...route].reverse());
    }
    return count;
  });
}

/** @param plan - Recovered grid, with no connection metadata trusted by this check.
 * @param entry - Actual roofed destination. @param removed - Optional missing bridge tile.
 * @returns The stock entrances reached from the destination through face-neighbour roads.
 * Independent of provider selection, semantic decisions or the pathfinder's internal route. */
export function galleryRoutes(plan: SitePlan, entry: SitePlacement, removed = -1) {
  const n = plan.size;
  const door = (item: SitePlacement) => {
    const axis = ([n, 1, -n, -1] as const)[item.turn];
    return item.at[0] + item.at[1] * n + (axis * (item.depth + 1)) / 2;
  };
  const start = door(entry);
  expect(plan.tiles[start]?.road).toBe(true);
  const found = new Set([start]),
    parents = new Map<number, number>();
  for (const cell of found) {
    const neighbours = [cell - n, cell + n];
    if (cell % n > 0) neighbours.push(cell - 1);
    if (cell % n < n - 1) neighbours.push(cell + 1);
    for (const next of neighbours)
      if (next !== removed && plan.tiles[next]?.road && !found.has(next)) {
        found.add(next);
        parents.set(next, cell);
      }
  }
  return {
    has: (item: SitePlacement) => found.has(door(item)),
    route: (item: SitePlacement) => {
      const route = [door(item)];
      while (route.at(-1) !== start) {
        const next = parents.get(route.at(-1) ?? -1);
        if (next === undefined) throw Error("Disconnected door");
        route.push(next);
      }
      return route;
    },
  };
}

/** @param plan - Recovered survey. @param mesh - Authenticated near stock.
 * @param host - Actual owner of all surfaces after the exterior approach.
 * @param route - Axis-aligned stations measured from the independent mesh.
 * @returns Total physics ticks; the only placement occurs on the street.
 * Verify both vertical support and the optical slot on every landing. */
export async function walkFittedPath(
  plan: SitePlan,
  mesh: SiteGeometry,
  host: SitePlacement,
  route: readonly { key: string; point: Vec3 }[],
) {
  return withGalleryGround(plan, mesh, (ground, surfaces) => {
    const origin = (plan.size * plan.cellSize) / 2,
      p = sitePose(host, plan.cellSize);
    const edge = ((host.depth + 1) * plan.cellSize) / 2,
      angle = (p.turn * Math.PI) / 2;
    const x = p.x - origin + Math.round(Math.sin(angle)) * edge,
      z = p.z - origin + Math.round(Math.cos(angle)) * edge;
    const start = ground.controller.reset(ground.current(), [x, host.y + 1.15, z]);
    if (start.kind !== "Placed") throw Error("No dry approach");
    let u = 0,
      v = 0,
      count = 0;
    for (const station of [
      ...route,
      ...route.slice(0, -1).reverse(),
      { key: "street", point: [x, host.y + sitePathLiftM, z] as Vec3 },
    ]) {
      const [X, Y, Z] = station.point;
      const du = Math.round((X - x) / siteWalker.stepMetres) - u,
        dv = Math.round((Z - z) / siteWalker.stepMetres) - v;
      if (!!du === !!dv) throw Error("No aligned path to " + station.key);
      for (let step = 0; step < Math.abs(du) + Math.abs(dv); step++) {
        ground.advance();
        const move = ground.controller.step(ground.current(), [Math.sign(du), Math.sign(dv)]);
        if (move.kind !== "Moved")
          throw Error(
            [
              station.key,
              step,
              JSON.stringify(move),
              JSON.stringify(ground.controller.snapshot()),
            ].join(" "),
          );
        count++;
      }
      u += du;
      v += dv;
      const end = ground.controller.snapshot();
      if (!end) throw Error("Player lost support");
      if (station.key === "street")
        expect(Math.hypot(end.centre[0] - x, end.centre[2] - z)).toBeLessThan(0.0001);
      else {
        expect(end.support).toBe("site:" + host.id);
        expect(
          Math.abs(end.centre[1] - siteWalker.height / 2 - siteWalker.skinMetres - Y),
        ).toBeLessThan(0.003);
        expect(surfaces.inspect(end.centre, [0, -1, 0], 1)).toMatchObject({
          owner: host.id,
          part: station.key,
        });
      }
    }
    return count;
  });
}
