import { shouldPresent } from "../presentation";
import { makePreviewFinish } from "../preview-finishes";
import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { Camera } from "@babylonjs/core/Cameras/camera";
import { Ray } from "@babylonjs/core/Culling/ray";
import { Engine } from "@babylonjs/core/Engines/engine";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import { RenderTargetTexture } from "@babylonjs/core/Materials/Textures/renderTargetTexture";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { PointLight } from "@babylonjs/core/Lights/pointLight";
import { Material } from "@babylonjs/core/Materials/material";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Scene } from "@babylonjs/core/scene";
import type { Vec3 } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import { frameLimitMetres, measureStaticSurfaces, neutral, vectorIn, zero } from "./projection";
import type { StaticSurfaceReport, StaticSurfaceScene } from "./projection";
import { createFlightView } from "../flight";
import type { FlightPhase, FlightView } from "../flight";
import type { PlayerInspection } from "../inspection";
import { staticInspector } from "./inspection";
export type { StaticSurface, StaticSurfaceReport, StaticSurfaceScene } from "./projection";

/** Host-supplied optional vantage in the same frame and metres as the accepted geometry. */
export interface SurfaceCamera {
  readonly eye: Vec3;
  readonly target: Vec3;
  /** Horizontal width of an optional orthographic inspection. Omit for normal orbit perspective. */
  readonly orthographicWidthMetres?: number;
}
export interface SurfaceViewOptions {
  readonly camera?: SurfaceCamera;
  /** Host-owned interaction may acquire resources in this scene before the first paint.
   * @param scene - The same right-handed scene as the verified visual projection.
   * @param orbit - Initial inspection camera; the host may temporarily switch active cameras.
   * @returns Teardown to run before native scene disposal. An asynchronous installer must fence its own awaits. */
  readonly installInteraction?: (scene: Scene, orbit: ArcRotateCamera) => Promise<() => void>;
  /** Cancellation retires an in-flight shader/first-frame wait and a previously ready view alike. */
  readonly signal?: AbortSignal;
  /** @param phase - Aggregate host-parented diagnostic only. @returns Observation isolated from GPU ownership. */
  readonly observe?: (
    phase: "renderer.static-surfaces.install" | FlightPhase,
  ) => Pick<OperationObservation, "finish">;
}
export interface StaticSurfaceView {
  readonly flight: FlightView<PlayerInspection>;
  readonly report: () => StaticSurfaceReport;
  /** @param view - Explicit framed camera pose; changes only inspection, never geometry. */
  readonly setCamera: (view: SurfaceCamera) => void;
  /** @param origin - Frame metres. @param direction - Nonzero direction. @param maxMetres - Bounded ray length.
   * @returns Nearest visual triangle hit, not physical collision or optical/navigation evidence. */
  readonly pickRay: (
    origin: Vec3,
    direction: Vec3,
    maxMetres: number,
  ) => { readonly id: string; readonly point: Vec3; readonly distanceMetres: number } | undefined;
  /** Release controls, animation, observer, scene, meshes, materials and WebGL engine. Idempotent. */
  readonly dispose: () => void;
}

/** @param eye - Metric camera pose. @param scale - Frame extent used for the finite viewing envelope. */
function checkCamera(eye: SurfaceCamera, scale: number): void {
  if (
    !vectorIn(eye.eye, -frameLimitMetres, frameLimitMetres) ||
    !vectorIn(eye.target, -frameLimitMetres, frameLimitMetres)
  )
    throw new RangeError("Invalid inspection camera frame");
  const distance = Math.hypot(
    eye.eye[0] - eye.target[0],
    eye.eye[1] - eye.target[1],
    eye.eye[2] - eye.target[2],
  );
  if (
    distance < 0.01 ||
    distance > Math.max(100, scale * 16) ||
    (eye.orthographicWidthMetres !== undefined &&
      (!Number.isFinite(eye.orthographicWidthMetres) ||
        eye.orthographicWidthMetres <= 0 ||
        eye.orthographicWidthMetres > frameLimitMetres * 2))
  )
    throw new RangeError("Invalid inspection camera range");
}

/** @param canvas - CSS layout owned by the caller. @returns A bounded display-buffer size and its density. */
function displaySize(canvas: HTMLCanvasElement) {
  const w = Math.max(1, canvas.clientWidth),
    h = Math.max(1, canvas.clientHeight);
  const ratio = Math.min(1, 2048 / w, 2048 / h, Math.sqrt(2359296 / (w * h)));
  return { w: Math.max(1, Math.floor(w * ratio)), h: Math.max(1, Math.floor(h * ratio)), ratio };
}

/** Install a finite CPU projection without calling builders, workers, journal operations or physics.
 * @param canvas - Host-owned visible canvas with CSS sizing and optional keyboard focus.
 * @param input - Independently verified immutable geometry in one frame; no scenario tags or camera guesses about entrances.
 * @param options - Attempt signal, optional chosen view and parented telemetry.
 * @returns A renderer only after Babylon has compiled the scene and issued its first real frame.
 * Failures or cancellation clean up all acquired resources and do not undo a World commitment. */
export async function openStaticSurfaceView(
  canvas: HTMLCanvasElement,
  input: StaticSurfaceScene,
  options: SurfaceViewOptions = {},
): Promise<StaticSurfaceView> {
  const { signal } = options;
  let observation: Pick<OperationObservation, "finish"> | undefined;
  try {
    observation = options.observe?.("renderer.static-surfaces.install");
  } catch {
    /* Optional diagnostics cannot gate rendering. */
  }
  let engine: Engine | undefined,
    scene: Scene | undefined,
    camera: ArcRotateCamera | undefined,
    resize: ResizeObserver | undefined;
  let closed = false,
    installed = false,
    summary: StaticSurfaceReport | undefined;
  let releaseInteraction: (() => void) | undefined;
  let releaseLookup: (() => void) | undefined;
  let flight: FlightView<PlayerInspection> | undefined;
  let interrupt: (error: Error) => void = () => {};
  const interrupted = new Promise<never>((_, reject) => {
    interrupt = reject;
  });
  // A synchronous setup failure can dispose the view before it reaches an asynchronous readiness race.
  void interrupted.catch(() => {});
  const dispose = (): void => {
    if (closed) return;
    closed = true;
    signal?.removeEventListener("abort", dispose);
    interrupt(new DOMException("Static surface view closed", "AbortError"));
    flight?.dispose();
    releaseInteraction?.();
    releaseLookup?.();
    releaseLookup = undefined;
    resize?.disconnect();
    engine?.stopRenderLoop();
    camera?.detachControl();
    try {
      scene?.dispose();
    } finally {
      engine?.dispose();
    }
  };
  try {
    signal?.throwIfAborted();
    signal?.addEventListener("abort", dispose, { once: true });
    const report = measureStaticSurfaces(input);
    summary = report;
    // No study shader, module or work for a retained appearance or plain inspector.
    const study = input.surfaces.some((s) => s.study !== undefined)
      ? await import("./study")
      : undefined;
    signal?.throwIfAborted();
    const { min, max } = report.bounds;
    const center = new Vector3((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
    const extent = Math.max(0.5, Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]));
    if (options.camera) checkCamera(options.camera, extent);
    // Bound both the initial context allocation and subsequent resizes, including high-DPI panels.
    const initial = displaySize(canvas);
    canvas.width = initial.w;
    canvas.height = initial.h;
    const gpu = new Engine(canvas, true, { limitDeviceRatio: initial.ratio }, true);
    engine = gpu;
    const viewport = new Scene(gpu);
    scene = viewport;
    viewport.useRightHandedSystem = true;
    viewport.skipPointerMovePicking = true;
    viewport.clearColor = new Color4(0.49, 0.63, 0.72, 1);
    const orbit = new ArcRotateCamera(
      "static-surface-inspection",
      -Math.PI * 0.72,
      Math.PI * 0.34,
      extent * Math.max(1.55, (1.55 * initial.h) / initial.w),
      center,
      viewport,
    );
    camera = orbit;
    orbit.fov = 0.72;
    orbit.minZ = Math.max(0.002, Math.min(0.04, extent * 0.0005));
    orbit.maxZ = Math.max(200, extent * 36);
    orbit.inertia = 0.48;
    orbit.lowerBetaLimit = 0.015;
    orbit.upperBetaLimit = Math.PI - 0.015;
    orbit.lowerRadiusLimit = 0.01;
    orbit.upperRadiusLimit = Math.max(100, extent * 16);
    orbit.panningSensibility = 0;
    orbit.wheelDeltaPercentage = 0.012;
    const fill = new HemisphericLight("inspection-sky", new Vector3(-0.5, 1, 0.25), viewport);
    // A single static, bounded shadow pass distinguishes a recessed surface from its
    // coincident-looking exterior in an orthographic view. It is visual occlusion only.
    const sunlight = new DirectionalLight(
      "inspection-sun",
      new Vector3(0.64, -1, 0.42).normalize(),
      viewport,
    );
    sunlight.position = center.subtract(sunlight.direction.scale(extent * 1.4));
    sunlight.intensity = 0.8;
    sunlight.shadowFrustumSize = extent * 1.2;
    sunlight.shadowMinZ = 0.01;
    sunlight.shadowMaxZ = extent * 3;
    const shadows = new ShadowGenerator(512, sunlight);
    shadows.usePercentageCloserFiltering = true;
    shadows.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
    // Bias in terms of this one finite shadow frustum rather than a world-wide constant;
    // a two-texel normal offset suppresses coplanar acne on broad, flat SDK faces.
    shadows.bias = 0.003;
    shadows.normalBias = (extent * 1.2 * 2) / 512;
    const shadowMap = shadows.getShadowMap();
    if (shadowMap) shadowMap.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
    fill.intensity = 0.57;
    fill.groundColor = new Color3(0.26, 0.26, 0.27);
    const light = new PointLight("inspection-camera-fill", Vector3.Zero(), viewport);
    light.parent = orbit;
    light.intensity = 0.28;
    const materials = new Map<string, Material>(),
      ids = new Map<AbstractMesh, { id: string; inspect: ReturnType<typeof staticInspector> }>();
    releaseLookup = () => {
      ids.clear();
      materials.clear();
    };
    for (const surface of input.surfaces) {
      const tint = surface.tint ?? neutral,
        key =
          surface.appearance ??
          (surface.study ? "study/" + surface.study + "/" + tint.join(",") : tint.join(","));
      let material = materials.get(key);
      if (!material) {
        if (surface.appearance) material = makePreviewFinish(surface.appearance, viewport);
        else if (surface.study && study) material = study.makeStudy(surface.study, tint, viewport);
        else {
          const swatch = new StandardMaterial(
            "inspection-finish-" + String(materials.size),
            viewport,
          );
          swatch.diffuseColor = new Color3(...tint);
          swatch.specularColor = Color3.Black();
          material = swatch;
        }
        material.onError = (_effect, message) => {
          interrupt(new Error(message));
        };
        materials.set(key, material);
      }
      const mesh = new Mesh(surface.id, viewport),
        data = new VertexData(),
        raw = surface.geometry;
      mesh.position.set(...(surface.originMetres ?? zero));
      mesh.material = material;
      // The SDK supplies outward CCW faces; Babylon's default in a right-handed scene is the
      // opposite orientation. Keep culling enabled and preserve the accepted index stream.
      mesh.sideOrientation = Material.CounterClockWiseSideOrientation;
      // Keep this lease independent of the host reclaiming/transferring a worker result.
      // These are bounded presentation copies, never collision streams or persistent state.
      data.positions = raw.positions.slice();
      data.normals = raw.normals.slice();
      data.indices = raw.indices.slice();
      data.applyToMesh(mesh, false);
      if (
        mesh.getTotalVertices() !== raw.positions.length / 3 ||
        mesh.getTotalIndices() !== raw.indices.length
      )
        throw new Error("Static geometry upload mismatch");
      mesh.receiveShadows = true;
      shadows.addShadowCaster(mesh, false);
      mesh.freezeWorldMatrix();
      ids.set(mesh, { id: surface.id, inspect: staticInspector(surface) });
    }
    let orthoWidth: number | undefined;
    const size = (): void => {
      const { w, h } = displaySize(canvas);
      gpu.setSize(w, h);
      if (orthoWidth !== undefined) {
        orbit.orthoLeft = -orthoWidth / 2;
        orbit.orthoRight = orthoWidth / 2;
        orbit.orthoTop = (orthoWidth * h) / (2 * w);
        orbit.orthoBottom = -orbit.orthoTop;
      }
    };
    const setCamera = (pose: SurfaceCamera): void => {
      if (closed) throw new Error("Static surface view closed");
      checkCamera(pose, extent);
      orthoWidth = pose.orthographicWidthMetres;
      orbit.mode =
        orthoWidth === undefined ? Camera.PERSPECTIVE_CAMERA : Camera.ORTHOGRAPHIC_CAMERA;
      orbit.inertialAlphaOffset = 0;
      orbit.inertialBetaOffset = 0;
      orbit.inertialRadiusOffset = 0;
      orbit.setTarget(Vector3.FromArray(pose.target));
      orbit.setPosition(Vector3.FromArray(pose.eye));
      size();
      if (installed) viewport.render();
    };
    size();
    if (options.camera) setCamera(options.camera);
    orbit.attachControl(canvas, true);
    resize = new ResizeObserver(size);
    resize.observe(canvas);
    if (options.installInteraction) {
      const release = await options.installInteraction(viewport, orbit);
      // An abort between the installer resolving and this continuation still owns a teardown.
      if (signal?.aborted) {
        release();
        throw new DOMException("Surface interaction closed", "AbortError");
      }
      releaseInteraction = release;
    }
    viewport.onActiveCameraChanged.add(() => {
      light.parent = viewport.activeCamera;
    });
    light.parent = viewport.activeCamera;
    await Promise.race([viewport.whenReadyAsync(), interrupted]);
    signal?.throwIfAborted();
    await Promise.race([
      new Promise<void>((drawn) => {
        let first: (() => void) | undefined = drawn;
        gpu.runRenderLoop(() => {
          if (closed || !shouldPresent(canvas, !!first)) return;
          try {
            viewport.render();
            if (first) {
              first();
              first = undefined;
            }
          } catch (error) {
            interrupt(error instanceof Error ? error : new Error("Render failed"));
            dispose();
          }
        });
      }),
      interrupted,
    ]);
    signal?.throwIfAborted();
    flight = createFlightView({
      scene: viewport,
      canvas,
      span: extent,
      accepts: (mesh) => ids.has(mesh),
      resolve: (hit) => hit.pickedMesh && (ids.get(hit.pickedMesh)?.inspect(hit) ?? null),
      ...(options.observe && { observe: options.observe }),
    });
    installed = true;
    return {
      flight,
      report: () => report,
      setCamera,
      dispose,
      pickRay: (origin, direction, maxMetres) => {
        if (closed) throw new Error("Static surface view closed");
        if (
          !vectorIn(origin, -frameLimitMetres, frameLimitMetres) ||
          !vectorIn(direction, -frameLimitMetres, frameLimitMetres) ||
          Math.hypot(...direction) < 1e-8 ||
          !Number.isFinite(maxMetres) ||
          maxMetres <= 0 ||
          maxMetres > 2 * frameLimitMetres
        )
          throw new RangeError("Invalid frame-space inspection ray");
        const hit = viewport.pickWithRay(
          new Ray(Vector3.FromArray(origin), Vector3.FromArray(direction).normalize(), maxMetres),
        );
        if (!hit?.pickedPoint || !(hit.pickedMesh instanceof Mesh)) return undefined;
        const id = ids.get(hit.pickedMesh)?.id;
        if (id === undefined) return undefined;
        const { x, y, z } = hit.pickedPoint;
        return { id, point: [x, y, z], distanceMetres: hit.distance };
      },
    };
  } catch (error) {
    dispose();
    throw error;
  } finally {
    try {
      observation?.finish(
        installed ? "ok" : signal?.aborted ? "cancelled" : "error",
        installed ? "Rendered" : signal?.aborted ? "Cancelled" : "Rejected",
        {
          "scenurgy.surface.layers": summary?.surfaces ?? 0,
          "scenurgy.surface.triangles": summary?.triangles ?? 0,
        },
      );
    } catch {
      /* No exporter owns native resources. */
    }
  }
}
