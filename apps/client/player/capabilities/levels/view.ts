import { Engine } from "@babylonjs/core/Engines/engine";
import "@babylonjs/core/Culling/ray";
import { Scene } from "@babylonjs/core/scene";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { PointLight } from "@babylonjs/core/Lights/pointLight";
import { GlowLayer } from "@babylonjs/core/Layers/glowLayer";
import "@babylonjs/core/Layers/effectLayerSceneComponent";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import { mountMechanismDraws } from "../../../rendering/mechanism-draws";
import type { Vec3 } from "@scenurgy/contracts";

/** @param canvas - Owned by this generation only. @param model -
 * Validated transferable batches. @returns An inspection camera, never
 * a simulation session: in particular the surveyor can fly through walls.
 * Point-light count is constant regardless of the number of fitted bulbs.
 * Their job is to proxy indirect deck bounce, not alter the surface map. */
export function createLevelView(canvas: HTMLCanvasElement, model: GalleryModel) {
  const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true });
  const scene = new Scene(engine);
  try {
    scene.useRightHandedSystem = true;
    scene.clearColor = new Color4(0.012, 0.021, 0.037, 1);
    scene.fogMode = Scene.FOGMODE_EXP2;
    scene.fogDensity = 0.011;
    scene.fogColor = new Color3(0.12, 0.17, 0.23);
    const camera = new FreeCamera("inspector", new Vector3(0, 1.6, 0), scene);
    camera.fov = 1.15;
    camera.minZ = 0.032;
    camera.maxZ = 2200;
    camera.speed = 0.4;
    camera.keysUp.push(87);
    camera.keysDown.push(83);
    camera.keysLeft.push(65);
    camera.keysRight.push(68);
    camera.attachControl(canvas, true);
    const fill = new HemisphericLight("fill", new Vector3(0.23, 1, 0.32), scene);
    fill.intensity = 0.76;
    fill.groundColor = new Color3(0.32, 0.38, 0.48);
    const project = mountMechanismDraws(scene, model);
    const glow = new GlowLayer("diffusers", scene, { blurKernelSize: 38, mainTextureRatio: 0.5 });
    glow.intensity = 0.46;
    const bounce = [
      [-0.6, 0.42, 4],
      [3, 1.03, 12],
      [9, 0.38, 14],
      [16, 1.3, 16],
    ] as const;
    for (const [i, [depth, height, energy]] of bounce.entries()) {
      const light = new PointLight("fill" + String(i), Vector3.Zero(), scene);
      light.diffuse = i % 2 === 1 ? new Color3(0.69, 0.86, 1) : new Color3(1, 0.845, 0.66);
      light.intensity = energy;
      light.range = 11;
      scene.onBeforeRenderObservable.add(() => {
        const active = scene.activeCamera ?? camera;
        const direction = active.getForwardRay().direction;
        light.position.copyFromFloats(
          active.position.x + direction.x * depth,
          active.position.y + height,
          active.position.z + direction.z * depth,
        );
      });
    }
    function set(at: Vec3, look: Vec3) {
      camera.position.copyFromFloats(...at);
      camera.setTarget(new Vector3(...look));
    }
    const resize = () => {
      engine.resize();
    };
    window.addEventListener("resize", resize);
    const dispose = () => {
      window.removeEventListener("resize", resize);
      scene.dispose();
      engine.dispose();
    };
    return { scene, engine, camera, set, project, dispose };
  } catch (e) {
    scene.dispose();
    engine.dispose();
    throw e;
  }
}
