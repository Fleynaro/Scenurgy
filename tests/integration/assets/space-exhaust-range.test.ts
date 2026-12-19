import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { buildFlight } from "@scenurgy/star-wars-pack/spacecraft/flight";
import { expect, it } from "vitest";
import { flightEffects } from "../../../apps/client/games/space/effects";
import { Signals } from "../../../apps/client/games/space/signals";

it("keeps a bounding sphere for the shortened transparent draw with real ARC-170 outlets", async () => {
  const asset = await buildFlight("arc-170", { lod: "far", geometry: "eco", damage: false });
  const { exhausts: outlets, center: centre } = asset;
  expect(outlets).toHaveLength(2);
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    const camera = new TargetCamera("flight.fixture", new Vector3(8, 3, -30), scene);
    camera.setTarget(Vector3.Zero());
    const effects = flightEffects(scene, undefined, 19);
    const pool = scene.getMeshByName("flight.afterglow");
    const range = pool?.subMeshes[0];
    if (!pool || !range) throw Error("Missing additive range");
    const full = range.indexCount;
    const originalBounds = pool.getBoundingInfo();
    const point = { x: 0, y: 0, z: 0 };
    effects.frame(new Signals([]), camera, point, [{
      outlets,
      centre,
      power: 0.65,
      pose: {
        id: "player", position: point, velocity: point, speed: 55, integrity: 1,
        rotation: { x: 0, y: 0, z: 0, w: 1 }, disabled: false,
      },
    }]);
    expect(range.indexCount).toBeGreaterThan(0);
    expect(range.indexCount).toBeLessThan(full);
    expect(range.IsGlobal).toBe(false);
    expect(range.getBoundingInfo()).toBe(originalBounds);
    expect(Number.isFinite(range.getBoundingInfo().boundingSphere.radius)).toBe(true);
    expect(() => scene.render()).not.toThrow();
  } finally {
    engine.dispose();
  }
});
