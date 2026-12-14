import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { Engine } from "@babylonjs/core/Engines/engine";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import type { GalleryModel, AssetBounds } from "@scenurgy/asset-sdk";
import { orbitRadius, reviewElevation } from "../gallery/rendering/bounds";
import { mechanismFrame } from "./mechanism-frame";
import { mountMechanismDraws } from "./mechanism-draws";

/** Inspect an isolated subject in its own frame. No substitute floor or
 * synthesized room: neither a staged picture nor an orbit can grant walking.
 * @param canvas - The Player's single owned surface.
 * @param model - Measured material ranges of the installed provider.
 * @param scope - Optional measured frame for additional physical participants.
 * @returns A presentation lease, with no actuation or clock authority. */
export function createMechanismStudio(
  canvas: HTMLCanvasElement,
  model: GalleryModel,
  scope?: AssetBounds,
) {
  const bounds = mechanismFrame(model, scope);
  const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true });
  const scene = new Scene(engine);
  try {
    scene.useRightHandedSystem = true;
    scene.clearColor = new Color4(0.08, 0.105, 0.14, 1);
    const target = new Vector3(...bounds.center);
    const camera = new ArcRotateCamera(
      "inspection",
      // With participants, observe the support in profile rather than
      // looking straight through a waiting body at the seated occupant.
      scope ? 0.53 : 1.04,
      Math.PI / 2 - (scope ? 0.23 : reviewElevation(bounds.size)),
      bounds.span * 2,
      target,
      scene,
    );
    camera.fov = 0.75;
    camera.minZ = bounds.span / 100;
    camera.maxZ = bounds.span * 20;
    camera.lowerRadiusLimit = bounds.span * 0.16;
    camera.upperRadiusLimit = bounds.span * 8;
    camera.wheelDeltaPercentage = 0.08;
    camera.pinchDeltaPercentage = 0.01;
    camera.panningSensibility = 0;
    camera.attachControl(canvas, true);
    const fill = new HemisphericLight("fill", new Vector3(0.25, 1, 0.32), scene);
    fill.intensity = 0.93;
    fill.groundColor = new Color3(0.41, 0.48, 0.57);
    const key = new DirectionalLight("key", new Vector3(-0.75, -1, -1.24), scene);
    key.diffuse = new Color3(1, 0.94, 0.84);
    key.intensity = 2.35;
    const edge = new DirectionalLight("edge", new Vector3(0.9, -0.4, 0.75), scene);
    edge.diffuse = new Color3(0.74, 0.84, 1);
    edge.intensity = 1.65;
    const project = mountMechanismDraws(scene, model);
    // The exact swept frame includes room even for a lid opening past vertical.
    // Fitting only at layout changes leaves the observer still during motion.
    const items = [bounds];
    function fit() {
      engine.resize();
      camera.radius = orbitRadius(
        items,
        bounds.center,
        camera.alpha,
        camera.beta,
        camera.fov,
        engine.getAspectRatio(camera),
        0.82,
      );
    }
    fit();
    window.addEventListener("resize", fit);
    return {
      scene,
      engine,
      key,
      project,
      dispose() {
        window.removeEventListener("resize", fit);
        scene.dispose();
        engine.dispose();
      },
    };
  } catch (error) {
    scene.dispose();
    engine.dispose();
    throw error;
  }
}
