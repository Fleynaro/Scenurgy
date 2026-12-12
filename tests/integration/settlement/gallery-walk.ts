import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect } from "vitest";
import HavokPhysics from "@babylonjs/havok";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { sitePose } from "@scenurgy/settlement-pack";
import type { SitePlan, SiteGeometry } from "@scenurgy/settlement-pack";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { installSiteGround, siteWalker } from "../../../apps/client/rendering/site/native-ground";

/** A clear lifted sweep alone missed both the top road lip and an abrupt
 * change of rolling support at the bottom. Use the actual native player's
 * full-stride transition test, owner map and optical readback instead.
 * @param plan - Restored World survey. @param mesh - Transferred near geometry.
 * @returns Total successful movement ticks including the return journeys. */
export async function walkGalleries(plan: SitePlan, mesh: SiteGeometry): Promise<number> {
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
  let count = 0;
  try {
    const ground = await installSiteGround(scene, plan, surfaces, stop);
    if (!ground) throw Error("Missing native gallery support");
    try {
      for (const item of plan.placed.filter((i) => i.form === "hollow:Cavern")) {
        const p = sitePose(item, plan.cellSize),
          angle = (p.turn * Math.PI) / 2;
        const dx = Math.round(Math.sin(angle)),
          dz = Math.round(Math.cos(angle));
        const start = ((item.depth + 1) * plan.cellSize) / 2,
          origin = (plan.size * plan.cellSize) / 2;
        const sx = p.x - origin + start * dx,
          sz = p.z - origin + start * dz;
        expect(ground.controller.reset(ground.current(), [sx, item.y + 1.15, sz])).toMatchObject({
          kind: "Placed",
        });
        // Step from the actual assigned exterior station, across the centre
        // of the portal, to about two thirds of the internal passage.
        const n = Math.round(
          (start + 0.65 * (start - plan.cellSize - 0.5)) / siteWalker.stepMetres,
        );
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
      }
      return count;
    } finally {
      ground.dispose();
    }
  } finally {
    scene.dispose();
    engine.dispose();
  }
}
