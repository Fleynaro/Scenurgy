import type { JoinedFloorDisplayProof } from "../../composition/site/floor-recipient";
import type { GroundViewpoint } from "@scenurgy/player-sdk";
import { openFrontier, type SiteFrontierHost } from "./frontier-range";
import { shouldPresent } from "../presentation";
import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { Camera } from "@babylonjs/core/Cameras/camera";
import "@babylonjs/core/Culling/ray";
import { inspectResident } from "./resident-sight";
import { Engine } from "@babylonjs/core/Engines/engine";
import { PointerEventTypes } from "@babylonjs/core/Events/pointerEvents";
import { publishSkyControls } from "../atmosphere/controls";
import { parseWorldSeed } from "@scenurgy/contracts";
import type { WorldSeed } from "@scenurgy/contracts";
import { WindowHorizon, type ResidentFootprint } from "../atmosphere/horizon";
import { surveyRim } from "./survey-rim";
import { rasterBudget } from "./raster-budget";
import { providerRun } from "./raster-edges";
import { signedSections } from "./signed-sections";
import { signedShadows } from "./signed-shadows";
import { sizeShadows } from "../atmosphere/shadow-volume";
import { mountAtmosphere } from "../atmosphere";
import type { AtmosphereOptions } from "../atmosphere";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import { upload } from "./batch-upload";
import { glassCoverage, retainedGlass } from "./glass-ranges";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { RenderTargetTexture } from "@babylonjs/core/Materials/Textures/renderTargetTexture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Scene } from "@babylonjs/core/scene";
import { sitePartAtFace } from "@scenurgy/settlement-pack";
import type {
  SiteBatch,
  SiteBounds,
  SiteGeometry,
  SitePlan,
  SiteStockRegistry,
  SiteMaterial,
  SitePartRange,
  SitePoint,
} from "@scenurgy/settlement-pack";
import { surveyFraming } from "./framing";
import { framingRadius } from "../../assets/preview/framing";
import { StoneDetail } from "../stone-detail";
import { FinishFrame } from "../finish-frame";
import { mountSiteTraversal, type RoadWalking } from "./traversal";
import { SiteSurfaceDetail } from "./surface-detail";
import { createFlightView } from "../flight";
import type { FlightObserver, FlightView } from "../flight";
import type { PlayerInspection } from "../inspection";
import { siteInspector } from "./inspection";
import type {
  CommittedRoadDisplay,
  MountedCommittedRoadDisplay,
} from "./transport/committed-display";

export type SiteViewAngle = "perspective" | "front" | "right" | "back" | "left" | "top";
export interface SiteView {
  readonly road?: RoadWalking;
  /** @returns Optional signed observer position, never actor authority. */
  viewpoint?(): GroundViewpoint | undefined;
  readonly flight: FlightView<PlayerInspection>;
  readonly stats: { readonly draws: number; readonly triangles: number };
  /** Activate independent native ground and camera contacts. */ enterWalk(): Promise<boolean>;
  /** Exit physical inspection and return the orbit camera lease. */ exitWalk(): void;
  /** @returns Current opaque optical surface in the walking camera ray. */ inspectWalk(): SitePartRange | null;
  /** Reset framing to the complete measured survey. */ reset(): void;
  /** @param owner - Exact committed role ID. @returns Whether its stock is present. */ frame(
    owner: string,
  ): boolean;
  /** @param angle - Canonical registered inspection angle, preserved on resize. */ setView(
    angle: SiteViewAngle,
  ): void;
  /** @param clientX - Viewport CSS x. @param clientY - Viewport CSS y. @returns Actual rendered construction surface. */
  pick(clientX: number, clientY: number): SitePartRange | null;
  /** Release native resources, handlers and frame loop. Safe to repeat. */ dispose(): void;
}
const angles: Record<SiteViewAngle, readonly [number, number]> = {
  perspective: [Math.PI * 0.325, 0.99],
  front: [Math.PI / 2, Math.PI / 2],
  right: [0, Math.PI / 2],
  back: [-Math.PI / 2, Math.PI / 2],
  left: [Math.PI, Math.PI / 2],
  top: [Math.PI / 2, 0.006],
};
/** @param slot - Pack material contract. @param scene - Native owner.
 * @param frame - Current signed material projection. @param dapple - Keyed leaf pigment.
 * @returns Shared PBR finish. */
function finish(
  slot: SiteMaterial,
  scene: Scene,
  frame: FinishFrame,
  dapple: boolean,
): PBRMaterial {
  const m = new PBRMaterial("site-" + slot, scene);
  m.albedoColor = Color3.White();
  m.metallic = slot === "metal" ? 0.44 : slot === "water" ? 0.08 : 0;
  m.roughness =
    slot === "glass"
      ? 0.25
      : slot === "water"
        ? 0.32
        : slot === "metal"
          ? 0.46
          : slot === "leaf"
            ? 0.87
            : 0.91;
  m.environmentIntensity = 0.5;
  m.directIntensity = 1;
  if (slot === "glass") glassCoverage(m, false);
  if (slot === "light") m.emissiveColor = new Color3(0.2, 0.17, 0.085);
  if (slot === "leaf" || slot === "cloth" || slot === "wood") {
    m.backFaceCulling = false;
    m.twoSidedLighting = true;
  }
  if (slot === "stone") new StoneDetail(m, frame);
  if (slot === "earth" || slot === "wood" || slot === "water" || (slot === "leaf" && dapple))
    new SiteSurfaceDetail(m, slot, frame);
  return m;
}
/** Fit any selected stock envelope or the whole survey. @param b - Measured bounds.
 * @returns Dimension and centre used by both orthographic and orbit projections. */
function envelope(b: SiteBounds) {
  const a = b.min,
    c = b.max;
  const size: SitePoint = [
    Math.max(0.01, c[0] - a[0]),
    Math.max(0.01, c[1] - a[1]),
    Math.max(0.01, c[2] - a[2]),
  ];
  return { size, center: new Vector3((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2) };
}
/** CPU geometry has already crossed the worker transfer fence. The lease owns all
 * GPU resources, the daylight projection and the display canvas controls.
 * @param canvas - Player-owned focusable canvas. @param geometry - Measured, attributed stock.
 * @param options - Page cancellation and construction pick callback.
 * @returns Ready, disposable interactive scene after PBR and shadow shaders compile. */
export async function openSiteView(
  canvas: HTMLCanvasElement,
  geometry: SiteGeometry,
  options: {
    readonly signal?: AbortSignal;
    readonly plan?: SitePlan;
    readonly frontier?: SiteFrontierHost;
    /** A recovered optical attachment, never an input to walking or streaming physics. */
    readonly committedRoad?: CommittedRoadDisplay;
    /** A read-only projection over one authenticated archived head. */
    readonly retainedCurrent?: () => boolean;
    /** Exact native retained actor; never a native walking/streaming input. */
    readonly floorActor?: JoinedFloorDisplayProof;
    readonly stock?: SiteStockRegistry;
    readonly onPick?: (hit: SitePartRange | null, point?: SitePoint) => void;
    /** Preserve the original canonical seed independently of the narrower local survey draw. */
    readonly seed?: WorldSeed;
    readonly observe?: FlightObserver & NonNullable<AtmosphereOptions["observe"]>;
  } = {},
): Promise<SiteView> {
  const { signal, onPick, committedRoad, retainedCurrent, floorActor } = options;
  if (floorActor && (!retainedCurrent || !options.plan || committedRoad || options.frontier))
    throw Error("Joined floor actor requires an isolated optical view");
  const check = () => {
    signal?.throwIfAborted();
    if (retainedCurrent && !retainedCurrent()) throw Error("Expired retained Site display");
  };
  check();
  const glazing = retainedGlass(geometry.batches);
  const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true }, false);
  let walk: ReturnType<typeof mountSiteTraversal> | undefined;
  let recoveredRoad: MountedCommittedRoadDisplay | undefined;
  let flight: ReturnType<typeof createFlightView<PlayerInspection>> | undefined;
  let scene: Scene | undefined,
    observer: ResizeObserver | undefined,
    disposed = false,
    abortReady: (() => void) | undefined;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    observer?.disconnect();
    signal?.removeEventListener("abort", dispose);
    abortReady?.();
    flight?.dispose();
    walk?.dispose();
    recoveredRoad?.dispose();
    engine.stopRenderLoop();
    scene?.dispose();
    engine.dispose();
  };
  signal?.addEventListener("abort", dispose, { once: true });
  try {
    const world = new Scene(engine);
    scene = world;
    world.useRightHandedSystem = true;
    world.skipPointerMovePicking = true;
    const full = envelope(geometry.bounds),
      span = Math.max(...full.size);
    let extension: Awaited<ReturnType<typeof openFrontier>> | undefined;
    const volume = { center: full.center.clone(), span };
    const atmosphere = mountAtmosphere(world, {
      origin: () => [extension?.origin[0] ?? 0, 0, extension?.origin[1] ?? 0],
      seed: options.seed ?? parseWorldSeed(options.plan?.seed ?? 0),
      shadow: volume,
      ...(options.observe && { observe: options.observe }),
    });
    const sun = atmosphere.sun;
    const shadows = new ShadowGenerator(canvas.clientWidth >= 850 ? 2048 : 1024, sun);
    shadows.usePercentageCloserFiltering = true;
    shadows.filteringQuality = ShadowGenerator.QUALITY_HIGH;
    shadows.forceBackFacesOnly = true;
    shadows.bias = 0.00045;
    sizeShadows(sun, shadows, volume, full.size);
    shadows.setDarkness(0.14);
    const map = shadows.getShadowMap();
    if (map) map.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
    const sky = new PBRMaterial("matte backdrop", world);
    sky.albedoColor = Color3.FromHexString("#9baeb0").toLinearSpace();
    sky.roughness = 1;
    sky.metallic = 0;
    // Keep the shadow catcher close to the survey, then fade to the same
    // radiance as the distant atmosphere. Its rectangular outer edge must
    // not be mistaken for actual terrain in a horizontal inspection.
    const backdrop = {
      x: full.center.x,
      z: full.center.z,
      halfWidth: span * 1.95,
      halfDepth: span * 1.95,
    };
    // The orbit inspection must still show actual authored boundaries. Only
    // a shallow free-flight view from inside a complete survey gets a rim.
    const rim = options.plan
      ? surveyRim(options.plan.size, options.plan.cellSize, backdrop.halfWidth)
      : undefined;
    let survey: ResidentFootprint | undefined;
    const forward = new Vector3(0, 0, -1);
    const gaze = Vector3.Zero();
    new WindowHorizon(sky, () => survey ?? backdrop);
    const floor = CreateGround(
      "presentation floor",
      { width: span * 22, height: span * 22 },
      world,
    );
    floor.position.y = geometry.bounds.min[1] - 0.025;
    floor.material = sky;
    floor.isPickable = false;
    floor.receiveShadows = true;
    const frame = new FinishFrame();
    const batches = new Map<AbstractMesh, SiteBatch>(),
      mats = new Map<SiteMaterial, PBRMaterial>();
    let triangles = 0,
      uploaded = 0,
      startUpload = performance.now();
    let rejectShader: ((error: Error) => void) | undefined;
    const shaderFailure = new Promise<never>((_resolve, reject) => {
      rejectShader = reject;
    });
    // Install the same plugin before compiling the first material and on
    // newly discovered stock. Only a displayed window has an active mask.
    const footprint = () => (extension?.radius === undefined ? survey : extension.footprint);
    /** @param label - Shared material slot, independent of tile and source.
     * @returns A fresh scene-owned finish with the ordinary readiness hooks. */
    const createMaterial = (label: SiteMaterial) => {
      const mat = finish(
        label,
        world,
        frame,
        geometry.detail === "near" && options.stock?.landscape?.finish === "woodland/v5",
      );
      if (label === "water") atmosphere.reflectWater(mat);
      if (options.frontier || rim) new WindowHorizon(mat, footprint);
      mat.onError = (_effect, errors) => {
        rejectShader?.(new Error(errors));
      };
      return mat;
    };
    const material = (label: SiteMaterial) => {
      const known = mats.get(label);
      if (known) return known;
      const mat = createMaterial(label);
      mats.set(label, mat);
      return mat;
    };
    const newGlass = () => createMaterial("glass");
    const sections: ((joined: boolean) => void)[] = [];
    const opticalOnly = !!(committedRoad || retainedCurrent);
    const cuts =
      !opticalOnly && options.frontier?.rasterCuts && options.plan && options.stock
        ? rasterBudget(options.plan)
        : undefined;
    for (const source of geometry.batches) {
      const batch = cuts?.project(source) ?? source;
      const mat = material(batch.material);
      const mesh = new Mesh(batch.material, world);
      upload(mesh, batch, mat);
      glazing.apply(source, mesh, newGlass);
      if (options.frontier) {
        const section = signedSections(mesh, batch);
        if (section) sections.push(section);
      }
      batches.set(mesh, batch);
      shadows.addShadowCaster(mesh);
      triangles += batch.indices.length / 3;
      uploaded +=
        batch.positions.byteLength +
        batch.normals.byteLength +
        batch.colors.byteLength +
        batch.indices.byteLength;
      if (uploaded >= 512 * 1024 || performance.now() - startUpload >= 6) {
        // Give cancellation, resizing and player controls a browser task between native uploads.
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        check();
        uploaded = 0;
        startUpload = performance.now();
      }
    }
    const retainedActor =
      floorActor && options.plan
        ? (await import("./retained-floor-actor")).mountRetainedFloorActor(
            world,
            options.plan,
            floorActor,
          )
        : undefined;
    for (const mesh of retainedActor?.meshes ?? []) shadows.addShadowCaster(mesh);
    triangles += retainedActor?.triangles ?? 0;
    if (committedRoad) {
      const { frontier, plan } = options;
      if (!frontier || !plan) throw Error("Missing committed road survey");
      const { mountCommittedRoadDisplay } = await import("./transport/committed-display");
      recoveredRoad = await mountCommittedRoadDisplay(
        {
          ...frontier,
          plan,
          scene: world,
          original: geometry,
          batches,
          material,
          openShadows: () => signedShadows(world, sun, shadows, volume, full.size, batches),
          onWithdraw: () => flight?.clearSelection(),
        },
        committedRoad,
        signal ?? new AbortController().signal,
      );
      triangles += recoveredRoad.triangles;
      signal?.throwIfAborted();
    }
    // A lamp finish can be visually luminous after dusk without inventing
    // a gameplay power state or allocating a point light for every emitter.
    // The first lit object can arrive long after the original survey.
    world.onBeforeCameraRenderObservable.add((eye) => {
      // Camera and lease handoff are sampled in the same paint. The signed
      // footprint always takes priority over the unextended survey fallback.
      if (rim && flight?.active && extension?.radius === undefined) {
        eye.getDirectionToRef(forward, gaze);
        survey = rim(eye.globalPosition.x, eye.globalPosition.z, gaze.y);
      } else survey = undefined;
      const lamps = mats.get("light");
      if (!lamps) return;
      const dusk = 1 - atmosphere.frame.daylight;
      lamps.emissiveColor.set(0.2 + 0.8 * dusk, 0.17 + 0.48 * dusk, 0.085 + 0.14 * dusk);
    });
    const [alpha, beta] = angles.perspective;
    const camera = new ArcRotateCamera(
      "site inspection",
      alpha,
      beta,
      span * 2,
      full.center,
      world,
    );
    camera.fov = 0.63;
    camera.minZ = Math.max(0.012, span * 0.000245);
    camera.maxZ = span * 20;
    camera.lowerBetaLimit = 0.004;
    camera.upperBetaLimit = Math.PI * 0.53;
    camera.lowerRadiusLimit = Math.max(0.14, span * 0.004);
    camera.upperRadiusLimit = span * 6;
    camera.wheelDeltaPercentage = 0.011;
    camera.pinchDeltaPercentage = 0.009;
    camera.inertia = 0.68;
    camera.panningSensibility = 170 / Math.max(1, span / 12);
    camera.attachControl(canvas, false);
    let current = retainedActor?.bounds ?? recoveredRoad?.focus ?? geometry.bounds,
      angle: SiteViewAngle = "perspective",
      lastW = 0,
      lastH = 0,
      framedW = 0,
      framedH = 0;
    const fit = () => {
      const { center, size } = envelope(current),
        aspect = engine.getRenderWidth() / Math.max(1, engine.getRenderHeight());
      const [a, b] = angles[angle];
      camera.inertialRadiusOffset = 0;
      camera.inertialAlphaOffset = 0;
      camera.inertialBetaOffset = 0;
      const skyline =
        current === geometry.bounds && angle === "perspective"
          ? surveyFraming(geometry, a, b, camera.fov, aspect)
          : undefined;
      camera.setTarget(skyline ? new Vector3(...skyline.center) : center);
      camera.alpha = a;
      camera.beta = b;
      camera.mode =
        angle === "perspective" ? Camera.PERSPECTIVE_CAMERA : Camera.ORTHOGRAPHIC_CAMERA;
      camera.radius = skyline?.radius ?? framingRadius(size, a, b, camera.fov, aspect);
      if (camera.mode === Camera.ORTHOGRAPHIC_CAMERA) {
        const half =
          angle === "top"
            ? Math.max(size[2], size[0] / aspect) * 0.56
            : Math.max(
                size[1],
                (angle === "front" || angle === "back" ? size[0] : size[2]) / aspect,
              ) * 0.56;
        camera.orthoTop = half;
        camera.orthoBottom = -half;
        camera.orthoRight = half * aspect;
        camera.orthoLeft = -half * aspect;
      }
    };
    /** @returns Whether this resize fitted the orbit at the measured canvas dimensions. */
    const resize = () => {
      if (disposed) return false;
      const width = canvas.clientWidth,
        height = canvas.clientHeight;
      if (width === lastW && height === lastH) return false;
      lastW = width;
      lastH = height;
      engine.resize();
      // The fullscreen canvas borrows this renderer. Preserve the user's orbit and pan
      // when layout returns to its original size rather than silently resetting the view.
      if (flight?.active || (width === framedW && height === framedH)) return false;
      framedW = width;
      framedH = height;
      fit();
      return true;
    };
    // A visible canvas normally fits inside resize already. Do not walk all
    // transferred vertices again unless the measured size or camera changed.
    // A hidden 0×0 canvas still gets the initial fallback before it is attached.
    if (
      !resize() ||
      world.activeCamera !== camera ||
      canvas.clientWidth !== framedW ||
      canvas.clientHeight !== framedH
    )
      fit();
    observer = new ResizeObserver(resize);
    observer.observe(canvas);
    const retireExpiredRoad = () => {
      if (recoveredRoad && !recoveredRoad.current()) recoveredRoad.dispose();
    };
    const picked = (mesh: AbstractMesh | null, face: number) => {
      if (retainedCurrent && !retainedCurrent()) return null;
      retireExpiredRoad();
      const part = mesh && retainedActor?.part(mesh, face);
      if (part) return part;
      const batch = mesh ? batches.get(mesh) : undefined;
      const run = batch && sitePartAtFace(batch, face);
      return run ? providerRun(run) : null;
    };
    const pick = (clientX: number, clientY: number) => {
      const bounds = canvas.getBoundingClientRect();
      if (
        clientX < bounds.left ||
        clientX >= bounds.right ||
        clientY < bounds.top ||
        clientY >= bounds.bottom ||
        disposed
      )
        return null;
      const hit = world.pick(
        clientX - bounds.left,
        clientY - bounds.top,
        (m) => batches.has(m) || !!retainedActor?.has(m),
      );
      return picked(hit.pickedMesh, hit.faceId);
    };
    world.onPointerObservable.add((event) => {
      const hit = event.pickInfo;
      if (!flight?.active) {
        const where = hit?.pickedPoint;
        onPick?.(
          hit ? picked(hit.pickedMesh, hit.faceId) : null,
          where ? [where.x, where.y, where.z] : undefined,
        );
      }
    }, PointerEventTypes.POINTERTAP);
    const ready = new Promise<never>((_, reject) => {
      abortReady = () => {
        reject(new DOMException("Site view disposed", "AbortError"));
      };
    });
    let watchdog: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      watchdog = setTimeout(() => {
        reject(new Error("Site shader readiness timed out"));
      }, 30000);
    });
    try {
      await Promise.race([world.whenReadyAsync(), ready, shaderFailure, timeout]);
    } finally {
      clearTimeout(watchdog);
      abortReady = undefined;
      rejectShader = undefined;
    }
    check();
    world.render();
    let submitted = performance.now();
    engine.runRenderLoop(() => {
      if ((retainedCurrent && !retainedCurrent()) || (retainedActor && !retainedActor.current())) {
        dispose();
        return;
      }
      // The initial signed neighbourhood deliberately holds its entry pose. Keep the
      // preserved frame instead of paying for identical shadows while the worker and
      // native validator prepare it. Later motion always renders the prior complete
      // set. While stopped, avoid starving transfer callbacks with redundant draws
      // on a saturated GPU. A key press, touch tap, drag or handoff bypasses this
      // idle throttle immediately; weather still gets a periodic refresh.
      // Walking is different: the supported observer must keep receiving
      // fixed input and real hold frames even while worker jobs are pending.
      const pedestrian = walk?.road && walk.road.phase() !== "survey";
      if (disposed || (extension?.preparing && !pedestrian) || !shouldPresent(canvas)) return;
      const now = performance.now();
      if (extension?.staging && !pedestrian && !flight?.hasInput && now - submitted < 750) return;
      submitted = now;
      world.render();
    });
    if (!opticalOnly && options.frontier && options.plan && options.stock) {
      const retained = [...batches.keys()];
      const presentShadows = signedShadows(world, sun, shadows, volume, full.size, batches);
      const originalRadius = (options.plan.size * options.plan.cellSize) / 2;
      extension = await openFrontier({
        ...options.frontier,
        scene: world,
        plan: options.plan,
        stock: options.stock,
        original: geometry,
        ...(cuts && { retainedCuts: { bytes: cuts.bytes, added: cuts.added } }),
        batches,
        upload,
        material,
        present(origin) {
          flight?.clearSelection();
          frame.move(origin);
          floor.setEnabled(!origin);
          for (const section of sections) section(origin !== undefined);
          // The incoming meshes publish just after this callback. Refresh
          // the borrowed shadow aperture from the next complete display.
          presentShadows(origin ? extension?.footprint : undefined);
          const [x, z] = origin ?? [0, 0];
          const nearby = Math.max(Math.abs(x), Math.abs(z)) <= originalRadius + 240;
          for (const mesh of retained) {
            mesh.setEnabled(nearby);
            if (!nearby) continue;
            mesh.unfreezeWorldMatrix();
            mesh.position.set(-x, 0, -z);
            mesh.freezeWorldMatrix();
          }
        },
      });
      signal?.throwIfAborted();
    }
    if (!opticalOnly && options.plan) {
      const n = options.plan.size;
      const edge = options.plan.tiles.some(
        (t, i) =>
          t.road && !t.water && (i % n === 0 || i % n === n - 1 || i < n || i >= n * (n - 1)),
      );
      walk = mountSiteTraversal(
        world,
        geometry,
        options.plan,
        camera,
        canvas,
        extension && edge
          ? {
              walk: (local, yaw, pitch) => extension.walk(local, yaw, pitch),
              inspect(eye, look, limit) {
                return inspectResident(batches, eye, look, limit);
              },
            }
          : undefined,
      );
    }
    const inspect = siteInspector(
      batches,
      geometry,
      options.plan,
      options.stock,
      () => extension?.origin ?? [0, 0],
    );
    flight = createFlightView({
      mayEnter: () => !walk?.road || walk.road.phase() === "survey",
      ...(extension && { expand: extension.expand }),
      scene: world,
      canvas,
      span,
      accepts: (mesh) => {
        if (retainedCurrent && !retainedCurrent()) return false;
        retireExpiredRoad();
        return batches.has(mesh);
      },
      resolve(hit) {
        retireExpiredRoad();
        const result = inspect(hit);
        if (!recoveredRoad || !result) return result;
        const picked = hit.pickedMesh && batches.get(hit.pickedMesh);
        const owner = picked && sitePartAtFace(picked, hit.faceId)?.owner;
        const bounds = owner && recoveredRoad.bounds(owner);
        return bounds ? { value: result.value, bounds } : result;
      },
      ...(options.observe && { observe: options.observe }),
    });
    world.onDisposeObservable.addOnce(publishSkyControls(flight, atmosphere));
    return {
      flight,
      ...(walk?.road && { road: walk.road }),
      ...(extension && { viewpoint: extension.viewpoint }),
      stats: {
        draws: batches.size + glazing.extra + (retainedActor?.meshes.length ?? 0),
        triangles,
      },
      dispose,
      pick,
      enterWalk: () => walk?.enter() ?? Promise.resolve(false),
      exitWalk: () => walk?.exit(),
      inspectWalk: () => walk?.inspect() ?? null,
      reset: () => {
        walk?.exit();
        current = recoveredRoad?.current() ? recoveredRoad.focus : geometry.bounds;
        angle = "perspective";
        fit();
      },
      setView: (next) => {
        walk?.exit();
        angle = next;
        fit();
      },
      frame: (id) => {
        retireExpiredRoad();
        const target =
          id === floorActor?.asset.owner && retainedActor?.current()
            ? retainedActor.bounds
            : (recoveredRoad?.bounds(id) ?? geometry.owners.find((o) => o.id === id)?.bounds);
        if (!target) return false;
        walk?.exit();
        current = target;
        angle = "perspective";
        fit();
        return true;
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
