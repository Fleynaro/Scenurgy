import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Instance } from "@scenurgy/generation-pack";
import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { SceneInstrumentation } from "@babylonjs/core/Instrumentation/sceneInstrumentation";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Plane } from "@babylonjs/core/Maths/math.plane";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import "@babylonjs/core/Culling/ray";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import { createStage } from "../gallery/rendering/stage";
import { sampling } from "../gallery/rendering/quality";
import type { ViewingQuality } from "../gallery/rendering/quality";
import { createFlightView } from "../rendering/flight";
import type { FlightSession } from "../rendering/flight";
import { observer, viewpoints } from "./cameras";
import { surfaces } from "./materials";
import type { FrameData } from "./gateway";

export interface Info {
  readonly draws: number;
  readonly triangles: number;
  readonly templates: number;
  readonly width: number;
  readonly height: number;
  readonly readyMs: number;
}
export interface Controls {
  readonly shots: string[];
  show(name: string): void;
  fly(active: boolean): void;
  dispose(): void;
}

/** Observer only: one scene leases the canvas. A model, its materials and
 * GPU buffers go away together. No changes are committed to a World. */
export function present(
  canvas: HTMLCanvasElement,
  frame: FrameData,
  floor: number,
  tier: ViewingQuality,
  onPick: (description: string | null) => void,
  onReady: (stats: Info) => void,
  onFail: (error: unknown) => void,
): Controls {
  const start = performance.now();
  const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: false });
  try {
    const scene = new Scene(engine);
    const instrumentation = new SceneInstrumentation(scene);
    scene.useRightHandedSystem = true;
    scene.skipPointerMovePicking = true;
    const camera = new ArcRotateCamera("Survey", 0.6, 0.75, 10, Vector3.Zero(), scene);
    camera.minZ = 0.05;
    camera.maxZ = 2100;
    camera.lowerRadiusLimit = 0.12;
    camera.upperRadiusLimit = 1650;
    camera.wheelDeltaPercentage = 0.09;
    camera.panningSensibility = frame.map.mode === "interior" ? 65 : 6;
    camera.attachControl(canvas, true);
    const quality = () =>
      sampling(tier, engine.getCaps(), canvas.clientWidth, canvas.clientHeight, devicePixelRatio);
    const q = quality();
    engine.setHardwareScalingLevel(1 / q.scale);
    engine.resize();
    const stage = createStage(scene);
    const { sky } = frame;
    const day = sky && sky.intensity > 0.45;
    stage.environment(
      false,
      { profile: sky ? "landscape" : "interior", floor: "none", sky: day ? "day" : "none" },
      q,
    );
    stage.light(
      sky ? (day ? "day" : "night") : "studio",
      sky?.intensity === undefined ? 1.22 : 0.34 + 0.65 * sky.intensity,
    );
    if (sky) {
      stage.key.direction = new Vector3(-sky.sun.x, -sky.sun.y, -sky.sun.z).normalize();
      stage.key.intensity *= sky.intensity;
      scene.clearColor = new Color4(...sky.color, 1);
    }
    const create = surfaces(scene, q);
    const toLocal = observer(frame.center);
    const groups = new Map<GalleryMesh, Instance[]>();
    const binding = new Map<AbstractMesh, { part: GalleryMesh; instances: Instance[] }>();
    let triangles = 0;
    for (const item of frame.instances)
      for (const source of item.meshes) {
        const previous = groups.get(source);
        if (previous) previous.push(item);
        else groups.set(source, [item]);
        triangles += source.indices.length / 3;
      }
    if (!groups.size)
      throw Error("No visible objects on this page. Fit your features or request another page.");
    const low = new Vector3(Infinity, Infinity, Infinity),
      high = low.negate();
    for (const [part, instances] of groups) {
      const mesh = create(part);
      const first = instances[0];
      if (!first) throw Error("Empty template group");
      if (instances.length === 1) {
        mesh.position = toLocal(first.at);
        mesh.rotation.y = first.yaw;
      } else {
        const matrix = new Float32Array(16 * instances.length);
        for (const [k, item] of instances.entries()) {
          Matrix.RotationY(item.yaw)
            .setTranslation(toLocal(item.at))
            .copyToArray(matrix, k * 16);
        }
        mesh.thinInstanceSetBuffer("matrix", matrix, 16, true);
        mesh.thinInstanceEnablePicking = true;
      }
      mesh.computeWorldMatrix(true);
      const box = mesh.getBoundingInfo().boundingBox;
      low.minimizeInPlace(box.minimumWorld);
      high.maximizeInPlace(box.maximumWorld);
      binding.set(mesh, { part, instances });
      mesh.receiveShadows = !part.unlit;
      if ((part.opacity ?? 1) >= 0.98 && !part.unlit && !part.background)
        stage.shadows.addShadowCaster(mesh, false);
      mesh.freezeWorldMatrix();
    }
    const stars = (sky?.stars ?? []).map((part) => {
      const mesh = create(part);
      mesh.isPickable = false;
      mesh.infiniteDistance = true;
      return mesh;
    });
    const center = high.add(low).scale(0.5),
      size = high.subtract(low),
      span = Math.max(1, size.x, size.y, size.z);
    stage.frame({ center: [center.x, center.y, center.z], size: [size.x, size.y, size.z], span });
    stage.shadows.frustumEdgeFalloff = 0.03;
    scene.onBeforeRenderObservable.add(() => {
      const view = scene.activeCamera ?? camera;
      stage.visibility(view.position, view.maxZ, true, false);
      // Infinite distance follows both the orbit and flight observers. Do not
      // allow native background stars to expand the shadow/fit bounds.
      for (const mesh of stars) mesh.isVisible = !scene.clipPlane;
    });
    const flight = createFlightView<string>({
      canvas,
      scene,
      span,
      accepts: (m) => binding.has(m),
      resolve: (hit) => {
        const pick = hit.pickedMesh && binding.get(hit.pickedMesh);
        const i = pick?.instances[Math.max(0, hit.thinInstanceIndex)];
        if (!pick || !i) return null;
        const range = pick.part.surfaces?.find(
          (r) => r.firstIndex <= hit.faceId * 3 && r.firstIndex + r.indexCount > hit.faceId * 3,
        );
        return {
          value: [
            i.source ? "From " + i.source : "Inferred",
            i.classId,
            i.providerId,
            range?.part ?? pick.part.part,
          ].join(" · "),
          ...(range && { range }),
        };
      },
    });
    let session: FlightSession | undefined;
    let restoreSlice: Plane | null = null;
    let disposed = false,
      settled = false;
    let dirty = 2;
    const shots = viewpoints(frame, center, size, floor);
    const stats = () => {
      onReady({
        draws: instrumentation.drawCallsCounter.current,
        triangles,
        templates: groups.size,
        width: engine.getRenderWidth(),
        height: engine.getRenderHeight(),
        readyMs: performance.now() - start,
      });
    };
    function show(name: string) {
      session?.exit();
      session = undefined;
      const view = shots.find((v) => v.name === name);
      if (!view) return;
      restoreSlice = null;
      const wasCut = !!scene.clipPlane;
      scene.clipPlane = view.slice === undefined ? null : new Plane(0, 1, 0, -view.slice);
      camera.fov = view.fov;
      camera.inertialAlphaOffset =
        camera.inertialBetaOffset =
        camera.inertialRadiusOffset =
        camera.inertialPanningX =
        camera.inertialPanningY =
          0;
      camera.setTarget(view.target.clone());
      camera.setPosition(view.eye.clone());
      if (wasCut || scene.clipPlane) stage.shadows.getShadowMap()?.resetRefreshCounter();
      canvas.dataset.view = name;
      dirty = 2;
    }
    show(shots[0]?.name ?? "");
    const resize = new ResizeObserver(() => {
      engine.setHardwareScalingLevel(1 / quality().scale);
      engine.resize();
      dirty = 2;
    });
    resize.observe(canvas);
    function wake() {
      dirty = 2;
    }
    const events = ["pointerdown", "pointermove", "wheel", "keydown"] as const;
    for (const name of events) canvas.addEventListener(name, wake);

    const deadline = setTimeout(() => {
      if (!settled && !disposed)
        onFail(Error("The GPU did not finish compiling the scene. Try a smaller window."));
    }, 45000);
    engine.runRenderLoop(() => {
      if (disposed || document.hidden || !canvas.clientWidth) return;
      const moving =
        Math.abs(camera.inertialAlphaOffset) +
        Math.abs(camera.inertialBetaOffset) +
        Math.abs(camera.inertialRadiusOffset) +
        Math.abs(camera.inertialPanningX) +
        Math.abs(camera.inertialPanningY);
      if (settled && !dirty && !moving && !flight.active) return;
      try {
        dirty = Math.max(0, dirty - 1);
        // Reserve depth precision for centimetre-scale curbs. A five-centimetre
        // street near plane also used at 400 m would alias separate asphalt
        // and terrain sheets, despite their actual eight-centimetre gap.
        camera.minZ = Math.max(0.035, Math.min(4, camera.radius * 0.008));
        scene.render();
        if (!settled && scene.isReady()) {
          settled = true;
          clearTimeout(deadline);
          dirty = 2;
          canvas.dataset.ready = "true";
          stats();
        }
      } catch (error) {
        engine.stopRenderLoop();
        onFail(error);
      }
    });
    return {
      shots: shots.map((shot) => shot.name),
      show,
      fly(active) {
        session?.exit();
        session = undefined;
        if (active) {
          // A clipped floor plan is a drafting aid, not a hole in the level.
          restoreSlice = scene.clipPlane;
          if (restoreSlice) {
            scene.clipPlane = null;
            stage.shadows.getShadowMap()?.resetRefreshCounter();
          }
          canvas.focus();
          session = flight.enter(onPick);
        } else if (restoreSlice) {
          scene.clipPlane = restoreSlice;
          restoreSlice = null;
          stage.shadows.getShadowMap()?.resetRefreshCounter();
        }
        dirty = 2;
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        clearTimeout(deadline);
        resize.disconnect();
        engine.stopRenderLoop();
        for (const name of events) canvas.removeEventListener(name, wake);
        flight.dispose();
        instrumentation.dispose();
        scene.dispose();
        engine.dispose();
        delete canvas.dataset.ready;
      },
    };
  } catch (e) {
    engine.dispose();
    throw e;
  }
}
