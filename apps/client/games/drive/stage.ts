import { bladeField } from "../../generation/blade-field";
import type { DisplayOptions, DriveDisplay } from "./graphics";
import { RenderScale } from "./render-scale";
import { SceneInstrumentation } from "@babylonjs/core/Instrumentation/sceneInstrumentation";
import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import { createStage } from "../../gallery/rendering/stage";
import { sampling } from "../../gallery/rendering/quality";
import { surfaces } from "../../generation/materials";
import { PresentationQueue } from "../../generation/pacing";
import { initialWindow, WindowStream, type WindowLease } from "../../generation/residency";
import type { FrameData } from "../../generation/gateway";
import { pageKey } from "../../generation/window";
import { sliced } from "./stream";

/** @param canvas - One game viewport. @param frame - First complete foreground.
 * @param signal - Loading lifetime, revoked when returning to the garage.
 * @returns Same native surface, daylight, sky and residency path as Vector,
 * without survey inputs, gallery picking or a second render loop. */
export async function createDriveStage(
  canvas: HTMLCanvasElement,
  frame: FrameData,
  signal: AbortSignal,
  setup: {
    readonly materials?: DisplayOptions["materials"];
    readonly startingScaleTier?: number;
  } = {},
) {
  signal.throwIfAborted();
  const engine = new Engine(canvas, false, { stencil: false, preserveDrawingBuffer: false });
  try {
    const scene = new Scene(engine);
    const instrumentation = new SceneInstrumentation(scene);
    scene.useRightHandedSystem = true;
    scene.skipPointerMovePicking = true;
    scene.skipPointerDownPicking = true;
    scene.skipPointerUpPicking = true;
    const camera = new TargetCamera("Driver", Vector3.Zero(), scene);
    camera.minZ = 0.055;
    camera.maxZ = 1850;
    scene.activeCamera = camera;
    // Keep material, DPR and vehicle geometry independent. Shadows fit
    // the static world and refresh on shifts, never on every wheel tick.
    let settings: DisplayOptions = {
      // HD is the first tier with view-dependent depth on supported panes.
      materials: setup.materials ?? "hd",
      resolution: "auto",
    };
    const quality = (tier: DisplayOptions["materials"]) =>
      sampling(
        tier,
        engine.getCaps(),
        canvas.clientWidth,
        canvas.clientHeight,
        Math.min(1, devicePixelRatio),
      );
    // Screen resolution has a separate budget; picking HD materials
    // on a handset must not also multiply its pixel workload.
    const pixelScale = () => quality(canvas.clientWidth <= 700 ? "eco" : "standard").scale;
    const q = quality(settings.materials);
    const blades = bladeField(scene, q.tier);
    const renderScale = new RenderScale(setup.startingScaleTier);
    engine.setHardwareScalingLevel(1 / (pixelScale() * renderScale.value));
    engine.resize();
    const stage = createStage(scene);
    const { sky } = frame;
    const day = sky && sky.intensity > 0.45;
    const environment = { profile: "landscape", floor: "none", sky: day ? "day" : "none" } as const;
    stage.environment(false, environment, q);
    stage.light(
      sky ? (day ? "day" : "night") : "studio",
      sky?.intensity === undefined ? 1.22 : 0.34 + 0.65 * sky.intensity,
    );
    if (sky) {
      stage.key.direction = new Vector3(-sky.sun.x, -sky.sun.y, -sky.sun.z).normalize();
      stage.key.intensity *= sky.intensity;
      scene.clearColor = new Color4(...sky.color, 1);
    }
    const create = surfaces(scene, q, () =>
      sky ? Math.max(0, Math.min(1, 1 - sky.intensity)) : stage.night(),
    );
    const upload = { longestMs: 0 };
    const current = await sliced(initialWindow(frame, create), signal, upload);
    signal.throwIfAborted();
    const stream = new WindowStream(create, undefined, stage.shadows);
    const queue = new PresentationQueue(
      engine.webGLVersion >= 2 ? canvas.getContext("webgl2") : null,
    );
    for (const source of sky?.stars ?? []) {
      const mesh = create(source);
      mesh.isPickable = false;
      mesh.infiniteDistance = true;
    }
    function fit(lease: WindowLease) {
      const { center, size, span, casters } = lease;
      const map = stage.shadows.getShadowMap();
      if (map) map.renderList = casters;
      stage.frame({ center: [center.x, center.y, center.z], size: [size.x, size.y, size.z], span });
      stage.shadows.frustumEdgeFalloff = 0.03;
    }
    function publish(next: FrameData, lease: WindowLease) {
      blades.admit(next, lease.origin);
      fit(lease);
      canvas.dataset.worldLod = String(next.lod);
      canvas.dataset.page = pageKey(next.center);
      canvas.dataset.instances = String(next.instances.length);
      canvas.dataset.retained = String(lease.retained);
      canvas.dataset.generationMs = next.stats.wallMs.toFixed(1);
      canvas.dataset.uploadPeakMs = (stream.stats?.longestMs ?? upload.longestMs).toFixed(2);
    }
    publish(frame, current);
    function updateResolution() {
      engine.setHardwareScalingLevel(1 / (pixelScale() * renderScale.value));
      engine.resize();
      canvas.dataset.pixelScale = renderScale.value.toFixed(2);
    }
    function record() {
      canvas.dataset.materialTier = settings.materials;
      canvas.dataset.resolutionMode = settings.resolution;
    }
    record();
    const graphics: DriveDisplay = {
      current: () => settings,
      apply({ materials, resolution }, lease) {
        if (materials !== settings.materials) {
          // The cache owns both active and still-hidden stream templates.
          // No reassignment of vertex buffers, window UV charts or maps.
          const budget = quality(materials);
          create.setQuality(budget);
          blades.quality(budget.tier);
          stage.environment(false, environment, budget);
          fit(lease);
        }
        if (resolution !== settings.resolution) {
          renderScale.select(resolution);
          updateResolution();
        }
        settings = { materials, resolution };
        record();
      },
    };
    const resize = new ResizeObserver(updateResolution);
    resize.observe(canvas);
    return {
      initial: current,
      runtime: {
        graphics,
        scene,
        engine,
        camera,
        stream,
        queue,
        publish,
        shadow: () => stage.shadows.getShadowMap()?.resetRefreshCounter(),
        resolution: renderScale,
        instrumentation,
        updateResolution,
        draw() {
          stage.visibility(camera.position, camera.maxZ, true, false);
          scene.render();
        },
        dispose() {
          resize.disconnect();
          engine.stopRenderLoop();
          stream.cancel();
          queue.dispose();
          instrumentation.dispose();
          scene.dispose();
          engine.dispose();
        },
      },
    };
  } catch (e) {
    engine.dispose();
    throw e;
  }
}
