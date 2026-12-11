import { displayInstaller } from "./display-lease";
import type { PickBinding } from "./display-lease";
import { streamDetail } from "../../rendering/detail-stream";
import type { DetailSlot, DetailSource } from "../../rendering/detail-stream";
import { pixelsPerMetre } from "../../rendering/camera-density";
import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { Camera } from "@babylonjs/core/Cameras/camera";
import "@babylonjs/core/Culling/ray";
import { Engine } from "@babylonjs/core/Engines/engine";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { RenderTargetTexture } from "@babylonjs/core/Materials/Textures/renderTargetTexture";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { Scene } from "@babylonjs/core/scene";
import type { DurableId, LocalId, QualifiedSymbol, Vec3 } from "@scenurgy/contracts";
import { applyPose } from "@scenurgy/asset-sdk";
import type { LocalPose } from "@scenurgy/asset-sdk";
import type { Telemetry, TraceCarrier } from "@scenurgy/telemetry";
import { framingRadius } from "./framing";
import type { AssetPreviewReply } from "./asset-preview-protocol";
import { surfaceAtFace } from "../../rendering/preview-surfaces";
import { makePreviewFinish } from "../../rendering/preview-finishes";

/** Reproducible preview viewpoints in the chair's local frame. */
export const previewViews = ["Perspective", "Front", "Back", "Left", "Right"] as const;
export type PreviewView = (typeof previewViews)[number];

/** Attribution of a triangle hit in the isolated preview. */
export interface PreviewHit {
  /** Present for committed groups. Two copies may share every local part ID. */
  readonly owner?: DurableId;
  /** Stable construction part under the pointer. */ readonly part: LocalId;
  /** Registered type of the hit part. */ readonly type: QualifiedSymbol;
  /** Exact surface slot used by the visible batch. */ readonly slot: LocalId;
  /** Selected finish on that slot. */ readonly appearance: QualifiedSymbol;
  /** Actual bound Babylon factors before light, exposure and monitor encoding. */
  readonly surface: {
    readonly linearAlbedo: Vec3;
    readonly metallic: number;
    readonly roughness: number;
  };
  /** Ancestors ordered from the immediate parent towards the root. */ readonly ancestors: readonly LocalId[];
  /** Ports of the hit part, independent of geometry level. */ readonly ports: readonly LocalId[];
  /** Actual triangle intersection in the viewport's parent frame, in metres. */ readonly point: Vec3;
}

/** Owned renderer and actual geometrical part information for Studio. */
export interface AssetPreviewRenderer {
  /** @param view - Named canonical camera preset. @returns A paint barrier for the requested view. */
  setView(view: PreviewView): Promise<void>;
  /** @returns Actual scene resources, including shared finishes. */
  readonly report: () => {
    readonly parts: number;
    readonly triangles: number;
    readonly finishes: number;
    /** Native material submeshes, excluding ground and additional passes. */
    readonly draws: number;
  };
  /**
   * @param x - Horizontal CSS pixels from the canvas content origin.
   * @param y - Vertical CSS pixels from the canvas content origin.
   * @returns Nearest attributed triangle, or undefined over the backdrop or after release.
   */
  pick(x: number, y: number): PreviewHit | undefined;
  /** Dispose the renderer, scene, controls and backing GPU resources. */
  readonly dispose: () => void;
}

/**
 * Install one already checked CPU projection into an isolated Babylon scene.
 * Own exactly one engine/camera. World simulation, collision adapter and
 * provider execution stay outside the preview renderer.
 * @param canvas - Studio-owned viewport.
 * @param prepared - Bounded worker result, independently checked before upload.
 * @param telemetry - Main diagnostics facade.
 * @param signal - Preview lifecycle fence checked after shader preparation.
 * @param parent - Propagated preview trace from the compute dispatch and UI.
 * @param placement - Accepted asset-to-frame pose for a World view, omitted for an isolated asset.
 * @returns Ready preview with reversible viewing and explicit disposal.
 */
export async function createAssetPreviewRenderer(
  canvas: HTMLCanvasElement,
  prepared: AssetPreviewReply,
  telemetry: Telemetry,
  signal: AbortSignal,
  parent: TraceCarrier,
  placement?: LocalPose,
): Promise<AssetPreviewRenderer> {
  return createAssetGroupRenderer(
    canvas,
    [{ geometry: prepared, ...(placement && { placement }) }],
    telemetry,
    signal,
    parent,
  );
}

/** Geometry from one independently validated source. Local keys are scoped to its owner. */
export interface DisplayInstance {
  readonly owner?: DurableId;
  readonly geometry: AssetPreviewReply;
  readonly placement?: LocalPose;
  /** Absent on Studio and other fixed reference captures. */
  readonly detail?: DetailSource<AssetPreviewReply>;
}

/** @param instances - Nonempty bounded set of already checked asset views.
 * @returns Bounds of the union in one parent frame. Transforming only minimum and
 * maximum fails for rotations with mixed signs, so project all eight corners. */
function groupBounds(instances: readonly DisplayInstance[]) {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const { geometry, placement } of instances) {
    const a = geometry.bounds.min,
      b = geometry.bounds.max;
    for (const x of [a[0], b[0]])
      for (const y of [a[1], b[1]])
        for (const z of [a[2], b[2]]) {
          const v = placement ? applyPose([x, y, z], placement) : ([x, y, z] as const);
          for (const axis of [0, 1, 2] as const) {
            min[axis] = Math.min(min[axis], v[axis]);
            max[axis] = Math.max(max[axis], v[axis]);
          }
        }
  }
  return { min, max };
}

/** Display a small group under one shared light rig, GPU context and immutable finish pool.
 * @param canvas - Single host-owned canvas. @param instances - Validated local meshes and poses.
 * @param telemetry - Client facade. @param signal - Abort barrier during WebGL install.
 * @param parent - Cross-worker generation trace.
 * @param onDetail - Optional live projected resource measurement after rendering.
 * @returns Disposable, pickable group.
 */
export async function createAssetGroupRenderer(
  canvas: HTMLCanvasElement,
  instances: readonly DisplayInstance[],
  telemetry: Telemetry,
  signal: AbortSignal,
  parent: TraceCarrier,
  onDetail?: (ready: boolean, coarse: number, triangles: number) => void,
): Promise<AssetPreviewRenderer> {
  const first = instances[0];
  if (!first || instances.length > 16) throw RangeError("Invalid displayed group size");
  const group = instances.length > 1;
  if (
    group &&
    (instances.some((i) => !i.owner || !i.placement) ||
      new Set(instances.map((i) => i.owner)).size !== instances.length)
  )
    throw RangeError("Every grouped asset needs its own committed owner and pose");
  const triangles = instances.reduce((n, i) => n + i.geometry.triangles, 0);
  // Count visible semantic parts per owner, independently of GPU grouping.
  const parts = instances.reduce(
    (n, i) => n + new Set(i.geometry.meshes.flatMap((m) => m.surfaces.map((r) => r.part))).size,
    0,
  );
  if (group && (triangles > 192000 || parts > 256))
    throw RangeError("Displayed group exceeds upload budget");
  const span = telemetry.start("renderer.asset-preview.install", {}, telemetry.extract(parent));
  let releasePartial = () => {
    /* The engine may fail before allocating a scene. */
  };
  let status: "ok" | "error" = "error";
  let resize: ResizeObserver | undefined;
  let describeFailure: (reason: Error) => void = () => {};
  const interrupted = new Promise<never>((_, reject) => {
    describeFailure = reject;
  });
  const cancelSetup = () => {
    describeFailure(new DOMException("Preview setup cancelled", "AbortError"));
  };
  try {
    signal.throwIfAborted();
    signal.addEventListener("abort", cancelSetup, { once: true });
    const engine = new Engine(canvas, true, { preserveDrawingBuffer: true });
    releasePartial = () => {
      engine.dispose();
    };
    const scene = new Scene(engine);
    releasePartial = () => {
      scene.dispose();
      engine.dispose();
    };
    scene.useRightHandedSystem = true;
    scene.clearColor = new Color4(0.11, 0.13, 0.145, 1);
    // The isolated Studio camera retains its fixed reference framing.
    // A committed object is installed under its original checked transform.
    const { min, max } = group ? groupBounds(instances) : first.geometry.bounds;
    const localCenter: Vec3 = [0, (max[1] + min[1]) / 2, 0];
    const center = group
      ? new Vector3((min[0] + max[0]) / 2, localCenter[1], (min[2] + max[2]) / 2)
      : new Vector3(
          ...(first.placement === undefined
            ? localCenter
            : applyPose(localCenter, first.placement)),
        );
    const width = max[0] - min[0],
      height = max[1] - min[1],
      length = max[2] - min[2];
    const scale = Math.max(width, height, length);
    const elongated =
      !group && first.placement === undefined && length >= 2 * Math.max(width, height);
    /** @returns Width divided by height in the current render buffer. */
    const aspect = () =>
      Math.max(engine.getRenderWidth(), 1) / Math.max(engine.getRenderHeight(), 1);
    const reviewAngle = group ? Math.PI / 3.15 : Math.PI / 2.7;
    const azimuth = Math.PI / 3,
      fov = 0.58;
    /** @returns Canonical radius in metres, with room for the longest projected diagonal. */
    const reviewRadius = () =>
      group
        ? framingRadius([width, height, length], azimuth, reviewAngle, fov, aspect())
        : scale * (elongated ? Math.max(1.82, 1.37 / aspect()) : 2.55);
    const camera = new ArcRotateCamera(
      "asset-review",
      azimuth,
      reviewAngle,
      reviewRadius(),
      center,
      scene,
    );
    camera.fov = fov;
    // Keep the same furniture clipping budget while allowing authored
    // assets whose camera distance already exceeds twenty metres.
    camera.minZ = Math.max(0.02, scale * 0.002);
    camera.maxZ = Math.max(20, scale * 8);
    camera.inertia = 0;
    camera.attachControl(canvas, true);
    // Cross-light the orbit's default azimuth. Lighting from directly behind
    // the eye hid the leg contacts under the very objects being inspected.
    const key = new DirectionalLight("studio-key", new Vector3(3, -4, -2), scene);
    const stageScale = Math.max(1, scale / 2);
    key.position = new Vector3(-3 * stageScale, 4 * stageScale, 2 * stageScale);
    key.intensity = 2.7;
    key.shadowFrustumSize = 2.8 * stageScale;
    if (group) {
      key.position.addInPlace(center);
      key.shadowFrustumSize = Math.hypot(width, length, height) * 1.16;
    }
    key.shadowMinZ = 0.1;
    key.shadowMaxZ = 12 * stageScale;
    const fill = new HemisphericLight("studio-fill", new Vector3(0, 1, 0), scene);
    fill.diffuse = new Color3(0.8, 0.85, 0.96);
    fill.groundColor = new Color3(0.28, 0.24, 0.22);
    fill.intensity = 0.6;
    const ground = CreateGround(
      "studio-ground",
      { width: 50 * stageScale, height: 50 * stageScale },
      scene,
    );
    ground.position.y = -0.001;
    ground.receiveShadows = true;
    const groundMaterial = makePreviewFinish("studio:floor", scene);
    groundMaterial.onError = (_effect, errors) => {
      describeFailure(new Error(errors));
    };
    ground.material = groundMaterial;
    const shadows = new ShadowGenerator(1024, key);
    shadows.usePercentageCloserFiltering = true;
    shadows.filteringQuality = ShadowGenerator.QUALITY_HIGH;
    shadows.bias = 0.00014;
    shadows.normalBias = 0.004;
    shadows.setDarkness(0.18);
    const shadowMap = shadows.getShadowMap();
    if (shadowMap !== null) shadowMap.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
    const finishes = new Map<string, PBRMaterial>();
    const bindings = new Map<AbstractMesh, PickBinding>();
    const install = displayInstaller(scene, shadows, bindings, (appearance) => {
      let finish = finishes.get(appearance);
      if (!finish) {
        finish = makePreviewFinish(appearance, scene);
        finish.onError = (_effect, errors) => {
          describeFailure(new Error(errors));
        };
        finishes.set(appearance, finish);
      }
      return finish;
    });
    let awaitingPaint = false;
    const slots: DetailSlot<AssetPreviewReply>[] = [];
    for (const { geometry, placement, owner, detail } of instances) {
      const release = install(geometry, placement, owner);
      if (!detail) continue;
      // Use the reference envelope even at a coarser level, so changing
      // tessellation cannot move a switching threshold.
      const corners: Vector3[] = [];
      const { min: a, max: b } = geometry.bounds;
      for (const x of [a[0], b[0]])
        for (const y of [a[1], b[1]])
          for (const z of [a[2], b[2]]) {
            const v: Vec3 = [x, y, z];
            corners.push(new Vector3(...(placement ? applyPose(v, placement) : v)));
          }
      slots.push({
        source: detail,
        level: 0,
        release,
        densities: () => [pixelsPerMetre(camera, corners)],
        upload: (data) => {
          const retire = install(data, placement, owner);
          // The last retained framebuffer still depicts the outgoing model.
          // Do not allow a pick against the incoming mesh before its first paint.
          awaitingPaint = true;
          shadowMap?.resetRefreshCounter();
          return retire;
        },
      });
    }
    /** Restrict inspection zoom to a finite positive radius. Far clipping
     * must still include the back of the group at the greatest distance. */
    function zoomRange(): void {
      if (!slots.length) return;
      const radius = reviewRadius();
      camera.lowerRadiusLimit = radius * 0.35;
      camera.upperRadiusLimit = Math.max(55, radius * 5);
      // A two-triangle review floor at a fixed 50 m extent exposes the
      // backdrop corners on a wide distant shot. Scale it with the maximum
      // camera footprint, leaving the committed object transforms unchanged.
      const radiusLimit = camera.upperRadiusLimit;
      camera.maxZ = Math.max(camera.maxZ, radiusLimit * 3);
      ground.scaling.x = ground.scaling.z = Math.max(
        1,
        (6 * radiusLimit * Math.max(1, aspect())) / (50 * stageScale),
      );
    }
    zoomRange();
    await Promise.race([scene.whenReadyAsync(), interrupted]);
    signal.throwIfAborted();
    let disposed = false;
    let dirty = true;
    const detail = streamDetail(
      slots,
      () => {
        dirty = true;
      },
      telemetry,
      parent,
    );
    const listeners = new AbortController();
    const paints = new Set<{
      readonly resolve: () => void;
      readonly reject: (error: Error) => void;
    }>();
    const report = () => ({
      parts,
      triangles: [...bindings.keys()].reduce((sum, mesh) => sum + mesh.getTotalIndices() / 3, 0),
      finishes: finishes.size,
      draws: [...bindings.keys()].reduce((n, mesh) => n + mesh.subMeshes.length, 0),
    });
    /**
     * Intersect visible geometry with the active camera. The scene predicate
     * excludes the artificial floor and any future unbound preview helpers.
     * @param x - Horizontal CSS pixels in the canvas content box.
     * @param y - Vertical CSS pixels in the canvas content box.
     * @returns The semantic surface at the nearest hit, if present.
     */
    function pick(x: number, y: number): PreviewHit | undefined {
      if (disposed || awaitingPaint || slots.some((slot) => !slot.source.current()))
        return undefined;
      const picking = telemetry.start("renderer.asset-preview.pick", {}, telemetry.extract(parent));
      let outcome: "ok" | "error" = "error";
      try {
        // fastCheck=false orders coincident candidates by geometric distance
        // rather than by mesh creation order. Babylon accounts for DPI.
        const hit = scene.pick(x, y, (mesh) => bindings.has(mesh), false, camera);
        outcome = "ok";
        if (hit.pickedMesh === null || hit.pickedPoint === null) {
          picking.setAttribute("scenurgy.preview.pick.result", "background");
          return undefined;
        }
        const entry = bindings.get(hit.pickedMesh);
        if (!entry) throw Error("Missing displayed owner");
        const { surfaces: ranges, partIndex, owner } = entry;
        const binding = surfaceAtFace(ranges, hit.faceId);
        const part = binding === undefined ? undefined : partIndex.get(binding.part);
        if (binding === undefined || part === undefined) {
          outcome = "error";
          throw new Error("Preview triangle lacks validated construction attribution");
        }
        // The submesh owns the actual material for this triangle even when
        // its parent mesh uses a Babylon MultiMaterial. Read the real slot.
        const attached = hit.pickedMesh.subMeshes[hit.subMeshId]?.getMaterial(false);
        if (
          !(attached instanceof PBRMaterial) ||
          attached.metallic === null ||
          attached.roughness === null
        ) {
          outcome = "error";
          throw new Error("Picked mesh has no resolved metallic/roughness surface");
        }
        const ancestors: LocalId[] = [];
        for (
          let ancestor = part.parent;
          ancestor !== undefined;
          ancestor = partIndex.get(ancestor)?.parent
        )
          ancestors.push(ancestor);
        picking.setAttribute("scenurgy.preview.pick.result", "hit");
        picking.setAttribute("scenurgy.asset.part", part.id);
        return {
          ...(owner && { owner }),
          part: binding.part,
          slot: binding.slot,
          appearance: binding.appearance,
          type: part.type,
          // Read the GPU-facing material, not the input palette; this also
          // makes a slot-to-material binding mistake observable to Studio.
          surface: {
            linearAlbedo: [attached.albedoColor.r, attached.albedoColor.g, attached.albedoColor.b],
            metallic: attached.metallic,
            roughness: attached.roughness,
          },
          ancestors,
          ports: part.ports,
          point: [hit.pickedPoint.x, hit.pickedPoint.y, hit.pickedPoint.z],
        };
      } finally {
        telemetry.finish(picking, outcome);
      }
    }
    let mode: PreviewView = "Perspective";
    function resizeOrtho(): void {
      if (mode === "Perspective") return;
      const ratio = aspect();
      const horizontal = mode === "Front" || mode === "Back" ? width : length;
      // End-on views of long assets project their width, while side views
      // project their length. Fit the projected extents with a margin so
      // the canonical captures can show details at both orientations.
      const frame = group
        ? Math.max(height, horizontal / ratio) * 1.36
        : elongated
          ? Math.max(height, horizontal / ratio) * 1.38
          : scale * 1.24;
      camera.orthoTop = frame / 2;
      camera.orthoBottom = -frame / 2;
      camera.orthoLeft = (-frame * ratio) / 2;
      camera.orthoRight = (frame * ratio) / 2;
    }
    resize = new ResizeObserver(() => {
      // Preserve the player's relative zoom if a layout change or device rotation
      // changes which axis is limiting. Orthographic views fit directly below.
      const relativeZoom = camera.radius / reviewRadius();
      engine.resize();
      zoomRange();
      if (group && mode === "Perspective") {
        camera.radius = reviewRadius() * relativeZoom;
        camera.maxZ = Math.max(camera.maxZ, camera.radius + scale * 2);
      }
      resizeOrtho();
      dirty = true;
    });
    resize.observe(canvas);
    for (const event of ["pointermove", "pointerdown", "pointerup", "wheel", "keydown"] as const) {
      canvas.addEventListener(
        event,
        () => {
          dirty = true;
        },
        { signal: listeners.signal, passive: true },
      );
    }
    // The asset and its lights are static. A retained buffer makes camera,
    // pointer and resize changes the only rendering demand in this view.
    engine.runRenderLoop(() => {
      if (!dirty) return;
      dirty = false;
      scene.render();
      awaitingPaint = false;
      if (slots.length) {
        // Camera controls update inside render(). Evaluate the actual presented
        // matrix, never a wheel delta or CSS approximation. An upload wakes one
        // additional paint before the UI may advertise a settled view.
        const settled = detail.painted();
        onDetail?.(settled, slots.filter((s) => s.level > 0).length, report().triangles);
      }
      for (const paint of paints) paint.resolve();
      paints.clear();
    });
    status = "ok";
    span.setAttribute("scenurgy.asset.triangles", triangles);
    span.setAttribute("scenurgy.asset.surface_profiles", finishes.size);
    return {
      report,
      pick,
      setView: async (view) => {
        if (disposed) throw new Error("Preview scene released");
        mode = view;
        const angle = {
          Perspective: azimuth,
          Front: Math.PI / 2,
          Back: -Math.PI / 2,
          Left: Math.PI,
          Right: 0,
        }[view];
        camera.mode =
          view === "Perspective" ? Camera.PERSPECTIVE_CAMERA : Camera.ORTHOGRAPHIC_CAMERA;
        camera.setTarget(center);
        camera.inertialAlphaOffset = 0;
        camera.inertialBetaOffset = 0;
        camera.inertialRadiusOffset = 0;
        camera.alpha = angle;
        camera.beta = view === "Perspective" ? reviewAngle : Math.PI / 2;
        camera.radius = view === "Perspective" ? reviewRadius() : scale * 2.55;
        resizeOrtho();
        // Force a rendered frame before acknowledging a canonical camera.
        // The Playwright capture never relies on a fixed wall-clock delay.
        await new Promise<void>((resolve, reject) => {
          paints.add({ resolve, reject });
          dirty = true;
        });
      },
      dispose: () => {
        if (disposed) return;
        disposed = true;
        listeners.abort();
        resize?.disconnect();
        camera.detachControl();
        engine.stopRenderLoop();
        for (const paint of paints)
          paint.reject(new DOMException("Preview released", "AbortError"));
        paints.clear();
        detail.dispose();
        shadows.dispose();
        scene.dispose();
        engine.dispose();
      },
    };
  } catch (error) {
    resize?.disconnect();
    releasePartial();
    throw error;
  } finally {
    signal.removeEventListener("abort", cancelSetup);
    telemetry.finish(span, signal.aborted ? "cancelled" : status);
  }
}
