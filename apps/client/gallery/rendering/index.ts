import { Eta2Paint } from "./eta2-paint";
import {
  galleryFlowStride,
  galleryLensOwners,
  type GalleryLightControl,
} from "@scenurgy/asset-sdk";
import { EmissionBank } from "./emission-bank";
import type { FlightHost, FlightLayer } from "../range/host";
import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { Camera } from "@babylonjs/core/Cameras/camera";
import "@babylonjs/core/Culling/ray";
import { Engine } from "@babylonjs/core/Engines/engine";
import { SceneInstrumentation } from "@babylonjs/core/Instrumentation/sceneInstrumentation";
import { Material } from "@babylonjs/core/Materials/material";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Scene } from "@babylonjs/core/scene";
import type {
  GalleryMesh,
  GalleryModel,
  GalleryStage,
  GallerySurfaceMap,
  MotionRequest,
  MotionFrame,
} from "@scenurgy/asset-sdk";
import { framingRadius } from "../../assets/preview/framing";
import { measureModel, reviewAzimuth, reviewElevation } from "./bounds";
import type { ModelBounds } from "./bounds";
import { ScatteringShell } from "./scattering-shell";
import { OpticalBeam } from "./optical-beam";
import { ClearFinish, ApertureEmission } from "./clear-finish";
import { showsWindows, windowChart } from "./window-chart";
import { WindowSurface } from "./window-surface";
import { WaterBank } from "./water";
import { WaterSurface } from "./water-surface";
import { PhysicalSurface, effectiveStock } from "./physical-surface";
import { Microstructure, StockGrain } from "./microstructure";
import { bindWeathering } from "./patina";
import {
  AffineDraw,
  createInteractionPlayer,
  ownerOf,
  type InteractionPlayer,
  type InteractionContinuation,
} from "../interactions/player";
import { RigPlayer } from "./rig";
import { influenced } from "./isolation";
import { createProps } from "./props";
import {
  skinEnvelope,
  type MotionEnvelope,
  motionBounds,
  ensembleAngle,
  trackingPoint,
} from "./motion-bounds";
import { stageFor, highDetail, mipBytes, sampling, type ViewingQuality } from "./quality";
import { orbitRadius } from "./bounds";
import { createStage } from "./stage";
import { CellUploads } from "./cell-uploads";
import { deferredGalleryParts,indexGalleryParts, type GalleryParts, type PartHit } from "../semantic-parts";
import { drawIntervals, markPart, partBounds } from "./semantic-highlight";
import type { GalleryLight } from "./stage";

/** Named orientation in a right-handed Y-up asset frame. Side views use orthographic projection. */
export type CameraView =
  | "scene"
  | "perspective"
  | "front"
  | "back"
  | "left"
  | "right"
  | "top"
  | "bottom"
  | "portrait";

/** Independent inspection controls. All are local to the currently open viewer. */
export interface ViewOptions {
  /** Opt in to an admitted pack hint. Absent/false keeps the neutral stage. */ readonly context?: boolean;
  /** Local inspection quality, independent of geometry. Defaults to standard. */ readonly quality?: ViewingQuality;
  /** Stage lighting rig. */ readonly light: GalleryLight;
  /** Show metric floor subdivisions when above the floor. */ readonly grid: boolean;
  /** Draw model triangles as edges. */ readonly wireframe: boolean;
  /** Orbit around the current target using elapsed time. */ readonly rotate: boolean;
  /** Show only triangles with the selected part identity. */ readonly isolate: boolean;
  /** Light power multiplier with one as the authored value. */ readonly intensity: number;
}

/** One presentation layer, separate from both the saved Animate controls and World state. */
export interface MotionLayer {
  /** @param frame - Absolute pose. Call after every seek including backwards. */
  show(frame: MotionFrame): void;
  /** @param branch - Restrict the primary skin to affected triangles or restore its whole topology. */
  isolate(branch?: ReadonlySet<number>): void;
  /** @param draw - Called with the current view-projection after orbit, pan and pose changes.
   * @returns Detach the overlay without touching the scene. */
  observe(draw: (scene: Scene) => void): () => void;
  /** Remove all proxy draws and return the skin to the saved Animate clip. */
  dispose(): void;
}

/** Detached static geometry. Only a successful, current request may publish these hidden draws. */
interface PreparedStatic { readonly model:GalleryModel; readonly rows:readonly Mesh[]; readonly bounds:ModelBounds; adopted:boolean; release():void; }
/** One scene/context reused across parameter edits, picks and camera changes. */
export interface Viewer {
  readonly maxTextureSize: number;
  prepareStatic(model:GalleryModel,signal:AbortSignal):Promise<PreparedStatic>;
  /** Survey-space stream: keep camera and materials resident while replacing individual static cells. */
  appendCells(changes:readonly {id:string;model?:GalleryModel}[]):void;
  watchEye(fn:(x:number,y:number,z:number)=>void):()=>void;
  /** Local actuators for this exact installed instance, if any. */
  readonly interactions: InteractionPlayer | undefined;
  /** @param start - Start a transient layer on the current model.
   * @returns Release it without writing to the source model. */
  flight(start: (host: FlightHost) => FlightLayer): () => void;
  /** @param model - Complete worker projection. @param fit - Reset the camera and pose when true.
   * @param carry - Compatible strokes for an LOD-only rebuild of the same instance.
   * @returns Preview controls for a rig, valid until the next successful replacement or disposal. */
  setModel(
    model: GalleryModel,
    fit: boolean,
    carry?: InteractionContinuation,
    prepared?: PreparedStatic,
  ): RigPlayer | undefined;
  /** @param options - Complete desired inspection state. */
  setOptions(options: ViewOptions): void;
  /** @param view - Reset framing and target to this named orientation. */
  camera(view: CameraView): void;
  /** Actual visible parts and face bindings of the resident model. */
  readonly parts: GalleryParts;
  /** @param part - Exact part ID in the current model, or null to clear. */
  select(part: string | null): void;
  /** @param request - Admitted score. @param survey - Representative frames for a stable fit.
   * @param tight - Fill the frame for an unobstructed capture viewport.
   * @returns A layer bound to the current model until detached or replaced. */
  motion(request: MotionRequest, survey: readonly MotionFrame[], tight: boolean): MotionLayer;
  /** @returns The live canvas after a fully shader-ready paint at the current cursor. */
  draw(): Promise<HTMLCanvasElement>;
  /** @returns PNG of the current painted canvas, including lighting, camera and inspection options. */
  capture(): Promise<Blob>;
  /** @returns Effective settings and costs of the latest paint. Never infer
   * texture sharpness or GPU frame time from these counters alone. */
  reviewStats(): ReturnType<ReturnType<typeof createStage>["stats"]> & {
    readonly quality: ViewingQuality;
    readonly width: number;
    readonly height: number;
    readonly anisotropy: number;
    readonly drawCalls: number;
    readonly largestMap: number;
    readonly mapBytes: number;
    readonly maps: number;
  };
  /** Release controls, observers, pending animation, scene and WebGL ownership. */
  dispose(): void;
}

const orientations: Record<CameraView, readonly [number, number]> = {
  scene: [reviewAzimuth, Math.PI / 2 - 0.31],
  perspective: [reviewAzimuth, Math.PI / 2 - 0.31],
  front: [Math.PI / 2, Math.PI / 2],
  portrait: [Math.PI / 2, Math.PI / 2],
  back: [-Math.PI / 2, Math.PI / 2],
  left: [Math.PI, Math.PI / 2],
  right: [0, Math.PI / 2],
  top: [Math.PI / 2, 0.001],
  bottom: [Math.PI / 2, Math.PI - 0.001],
};

/** @param canvas - Measured, connected inspection canvas. @param onPick - Receives the exact clicked surface owner, or null.
 * @returns A synchronous controller. GPU compilation completes before the first ready paint or screenshot.
 */
export function createViewer(
  canvas: HTMLCanvasElement,
  onPick: (hit: PartHit | null) => void,
): Viewer {
  const engine = new Engine(canvas, true, {
    preserveDrawingBuffer: true,
    stencil: true,
    loseContextOnDispose: true,
  });
  const samples = (requested?: ViewingQuality) =>
    sampling(
      requested,
      engine.getCaps(),
      canvas.clientWidth,
      canvas.clientHeight,
      window.devicePixelRatio,
    );
  let quality = samples(),
    hint: GalleryStage | undefined;
  let space = false;
  engine.setHardwareScalingLevel(1 / quality.scale);
  const scene = new Scene(engine);
  const instrumentation = new SceneInstrumentation(scene);
  scene.useRightHandedSystem = true;
  scene.skipPointerMovePicking = true;
  scene.skipPointerDownPicking = true;
  scene.skipPointerUpPicking = true;
  const camera = new ArcRotateCamera(
    "Model inspection",
    ...orientations.perspective,
    4,
    Vector3.Zero(),
    scene,
  );
  camera.lowerBetaLimit = 0.001;
  camera.upperBetaLimit = Math.PI - 0.001;
  camera.fov = 0.58;
  camera.inertia = 0.67;
  camera.panningInertia = 0.65;
  camera.wheelDeltaPercentage = 0.012;
  camera.pinchDeltaPercentage = 0.009;
  camera.attachControl(canvas, false);
  const stage = createStage(scene);
  const listeners = new AbortController();
  let items: { source: GalleryMesh; mesh: Mesh }[] = [];
  let parts = indexGalleryParts([]);
  const cellMeshes=new Map<string,{mesh:Mesh;source:GalleryMesh}[]>();
  let spatialIndexDirty=false,streamShadowsDirty=false,spatialActive=false,streamShadowTime=0,streamReadyTime=0,shadowWake=0;
  const uploads=new CellUploads<GalleryMesh,{mesh:Mesh;source:GalleryMesh}>(
    source=>{const mesh=new Mesh(source.part,scene);mesh.setEnabled(false);geometry(mesh,source);mesh.material=material(source);
      mesh.freezeWorldMatrix();return {mesh,source};},
    (id,next)=>{const old=cellMeshes.get(id)??[];if(!old.length&&!next.length)return [];
      if(old.length){const drop=new Set(old.map(x=>x.mesh));items=items.filter(x=>!drop.has(x.mesh));
        for(const {mesh} of old){mesh.setEnabled(false);stage.shadows.removeShadowCaster(mesh,false);drawIndices.delete(mesh);}}
      if(next.length){cellMeshes.set(id,next);for(const r of next){r.mesh.setEnabled(true);items.push(r);stage.shadows.addShadowCaster(r.mesh,false);}}
      else cellMeshes.delete(id);
      spatialIndexDirty=true;streamShadowsDirty=true;return old;},
    r=>r.mesh.dispose(true)
  );
  // Most of a drive has no selected part and no open parts inspector. Do not reclassify
  // tens of thousands of native sub-faces for every asynchronous upload. A pick is still exact.
  function residentParts(){if(spatialIndexDirty){drawIndices.clear();items.forEach((r,i)=>drawIndices.set(r.mesh,i));
      parts=indexGalleryParts(items.map(r=>r.source));spatialIndexDirty=false;}return parts;}
  const drawIndices = new Map<Mesh, number>();
  const marks = new Map<Mesh, Mesh>();
  const narrowed = new Set<Mesh>();
  let player: RigPlayer | undefined;
  let interactions: InteractionPlayer | undefined;
  const lenses = new Map<string, GalleryLightControl>();
  const emitterDraws = new Map<string, Mesh[]>();
  const practicalPower = new Map<string, number>();
  const water = new WaterBank();
  const dimmers = new EmissionBank();
  let flight: FlightLayer | undefined;
  let envelope: MotionEnvelope | undefined;
  let backgroundRadius = 1;
  const backdrop: Mesh[] = [];
  const finishLeases: (
    | StockGrain
    | Microstructure
    | PhysicalSurface
    | WindowSurface
    | WaterSurface
  )[] = [];
  const finishes = new Map<string, PBRMaterial>();
  const maps = new Map<Uint8Array, { id: number; texture: RawTexture }>();
  let box: ModelBounds = { center: [0, 0, 0], size: [1, 1, 1], span: 1 };
  let selected: string | null = null,
    view: CameraView = "perspective";
  let options: ViewOptions = {
    light: "studio",
    grid: true,
    wireframe: false,
    rotate: false,
    isolate: false,
    intensity: 1,
  };
  let alive = true,
    frame = 0,
    passiveWaterFrame = false,
    last = 0,
    awaitingShaders = true,
    pristine = true;
  let paintedRadius: number | undefined;
  let orthoRatio = Math.tan(camera.fov / 2);
  const aspect = () => Math.max(1, engine.getRenderWidth()) / Math.max(1, engine.getRenderHeight());
  const selectedPart = () => (selected === null ? undefined : residentParts().byId.get(selected));

  /** @param map - Validated preview color stream. @returns A scene-owned,
   * mipmapped texture shared by draws that refer to the same pixel data. */
  function surfaceMap(map: GallerySurfaceMap) {
    const existing = maps.get(map.rgba);
    if (existing) return existing;
    // Row 0 is v=0. Babylon converts the authored sRGB channels in its PBR shader.
    const texture = RawTexture.CreateRGBATexture(
      map.rgba,
      map.width,
      map.height,
      scene,
      true,
      false,
      Texture.TRILINEAR_SAMPLINGMODE,
    );
    texture.gammaSpace = true;
    texture.hasAlpha = !!map.alpha;
    texture.wrapU = Texture.WRAP_ADDRESSMODE;
    texture.wrapV = map.repeatV ? Texture.WRAP_ADDRESSMODE : Texture.CLAMP_ADDRESSMODE;
    texture.anisotropicFilteringLevel = quality.anisotropy;
    const entry = { id: maps.size, texture };
    maps.set(map.rgba, entry);
    return entry;
  }

  /** @param source - Authored appearance including sRGB base and linear vertex modulation.
   * @returns A shared scene-local PBR material, unaffected by any part selection.
   */
  function material(source: GalleryMesh): PBRMaterial {
    const analytic=source.analyticPaint;
    const map = source.surfaceMap && surfaceMap(source.surfaceMap);
    const grain =
      source.surfaceMap?.repeatV &&
      !source.surfaceMap.alpha &&
      !source.skin &&
      !source.detail &&
      !source.unlit &&
      !source.emission &&
      (source.opacity ?? 1) === 1
        ? (source.surfaceMap.grain ?? 0)
        : 0;
    const stock = effectiveStock(source);
    const windows = showsWindows(source) && !!engine.getCaps().standardDerivatives;
    const lens = lenses.get(ownerOf(source));
    const circuit = dimmers.forMesh(source);
    const wet = water.domain(ownerOf(source));
    const key = [
      wet ?? "-",
      dimmers.key(circuit, source) ?? "-",
      lens?.light ?? "-",
      grain,
      analytic ? JSON.stringify(analytic) : "-",
      stock ?? "-",
      stock ? (source.stockStrength ?? 1) : "-",
      windows,
      ...source.color,
      source.roughness ?? 0.7,
      source.metallic ?? 0,
      source.opacity ?? 1,
      source.emission ?? 0,
      source.clearFinish ?? 0,
      source.weathering ?? 0,
      source.weatheringScale ?? (stock ? "-" : 1),
      source.detail?.kind ?? "",
      source.detail?.strength ?? 0,
      source.detail?.nap ?? "-",
      !!source.frontFacesOnly,
      source.opticalBeam ? JSON.stringify(source.opticalBeam) : "-",
      source.scatteringShell?.thickness ?? "-",
      source.scatteringShell?.density ?? "-",
      !!source.unlit,
      !!source.background,
      map?.id ?? "-",
      source.surfaceMap?.alphaCutoff ?? "-",
      !!source.surfaceMap?.emissionMask,
    ].join("/");
    let result = finishes.get(key);
    if (!result) {
      result = new PBRMaterial(source.material, scene);
      if(analytic&&engine.getCaps().standardDerivatives)new Eta2Paint(result,analytic);
      result.albedoColor = Color3.FromArray(source.color).toLinearSpace();
      if (map) {
        result.albedoTexture = map.texture;
        if (source.surfaceMap.emissionMask && source.emission) new ApertureEmission(result);
        if (source.surfaceMap.alpha) {
          result.useAlphaFromAlbedoTexture = true;
          // Binary foliage cards write depth and cast shaped shadows. A
          // single instanced draw has no per-card blending order to sort.
          const cutoff = source.surfaceMap.alphaCutoff;
          result.transparencyMode =
            cutoff === undefined ? Material.MATERIAL_ALPHABLEND : Material.MATERIAL_ALPHATEST;
          if (cutoff !== undefined) result.alphaCutOff = cutoff;
        }
      }
      result.unlit = !!source.unlit;
      result.disableDepthWrite = !!source.background;
      result.metallic = source.metallic ?? 0;
      if (source.detail?.strength) {
        const detail = new Microstructure(result, source.detail, highDetail(quality.tier));
        if (
          source.detail.kind === "weave" ||
          source.detail.kind === "laminate" ||
          source.detail.nap !== undefined
        )
          finishLeases.push(detail);
      }
      if (source.clearFinish && source.clearFinish > 0)
        new ClearFinish(result, Math.min(1, source.clearFinish));
      const wear = bindWeathering(result, source, stock);
      if (stock && engine.getCaps().standardDerivatives)
        finishLeases.push(
          new PhysicalSurface(result, stock, wear, quality.tier, source.stockStrength),
        );
      if (wet !== undefined)
        finishLeases.push(
          new WaterSurface(result, water.clock(wet), !!(wet & 1), highDetail(quality.tier)),
        );
      if (windows) finishLeases.push(new WindowSurface(result, quality.tier, stage.night));
      if (grain > 0 && engine.getCaps().standardDerivatives)
        finishLeases.push(new StockGrain(result, grain, highDetail(quality.tier)));
      result.enableSpecularAntiAliasing =
        highDetail(quality.tier) && engine.getCaps().standardDerivatives;
      result.roughness = source.roughness ?? 0.7;
      result.alpha = source.opacity ?? 1;
      // Thin open sheets are legitimate gallery geometry and can be inspected from underneath.
      result.backFaceCulling = !!source.frontFacesOnly;
      result.twoSidedLighting = !source.frontFacesOnly;
      // The optical shell integrates a complete ray once; leave ordinary open
      // transparent sheets two-sided and keep their existing finish unchanged.
      if (source.scatteringShell)
        new ScatteringShell(result, source.scatteringShell, stage.key, camera);
      if (source.opticalBeam) new OpticalBeam(result, source.opticalBeam, camera, source.color);
      result.wireframe = options.wireframe;
      // Part highlighting never changes lamp output or the source surface's finish.
      result.emissiveColor = result.albedoColor.scale(source.emission ?? 0);
      if (circuit) dimmers.attach(circuit, source, result);
      finishes.set(key, result);
    }
    return result;
  }

  /** Update the orthographic frustum after Babylon consumes wheel, drag and pinch input. */
  function ortho(): void {
    if (camera.mode !== Camera.ORTHOGRAPHIC_CAMERA) return;
    const half = camera.radius * orthoRatio;
    camera.orthoTop = half;
    camera.orthoBottom = -half;
    camera.orthoLeft = -half * aspect();
    camera.orthoRight = half * aspect();
  }
  const anchor = Vector3.Zero();
  const travel = Vector3.Zero();
  const portraitUp = Vector3.Up(),
    portraitForward = Vector3.Forward(),
    align = Matrix.Identity();
  let portraitYaw = 0;
  let layer:
    | { bounds: ModelBounds; angle: number; tight: boolean; orient: boolean; dispose: () => void }
    | undefined;
  scene.onBeforeAnimationsObservable.add(() => {
    if (!player) return;
    if (view !== "portrait") {
      if (layer) {
        camera.target.subtractInPlace(anchor).addInPlace(travel);
        anchor.copyFrom(travel);
      }
      return;
    }
    // Transport just the centre before Babylon updates its orbit camera. Preserve
    // any pan relative to the preceding frame, as well as the user's orbit and zoom.
    camera.target.subtractInPlace(anchor);
    if (layer?.orient) {
      // A fixed world +Z portrait sees the soles of a reclining actor. Align
      // the camera's orbit frame with the head's world axes, then measure the
      // remaining yaw in Babylon's +Y orbit space. Apply only the change so
      // a manual orbit remains relative to the moving focus.
      player.focusToRef(anchor, portraitUp, portraitForward);
      camera.upVector = portraitUp;
      Matrix.RotationAlignToRef(portraitUp, Vector3.UpReadOnly, align);
      Vector3.TransformNormalToRef(portraitForward, align, portraitForward);
      const yaw = Math.atan2(-portraitForward.x, portraitForward.z);
      camera.alpha += yaw - portraitYaw;
      portraitYaw = yaw;
    } else player.focusToRef(anchor);
    camera.target.addInPlace(anchor);
  });

  scene.onBeforeRenderObservable.add(() => {
    ortho();
    if (layer) stage.follow(travel);
    stage.visibility(
      camera.position,
      camera.maxZ,
      camera.mode === Camera.PERSPECTIVE_CAMERA,
      options.grid,
    );
    if (backdrop.length) {
      // Camera-relative shell, inside the far plane. It follows translation,
      // not rotation, so orbiting changes the visible star direction.
      const extent = (camera.maxZ * 0.55) / backgroundRadius;
      for (const mesh of backdrop) {
        mesh.position.copyFrom(camera.position);
        mesh.scaling.setAll(extent);
      }
    }
  });

  /** @param now - Monotonic RAF time. Draw during interaction or shader setup and stop scheduling when settled. */
  function paint(now: number): void {
    frame = 0;
    if (!alive || document.hidden) return;
    if(spatialActive){const installed=uploads.size?uploads.flush():false;
      canvas.dataset.streamUploadQueued=String(uploads.size);
      if(installed){canvas.dataset.streamResidentTriangles=String(items.reduce((n,r)=>n+r.source.indices.length/3,0));if(selected!==null){if(!residentParts().byId.has(selected))selected=null;markSelection();present();}}
      if(streamShadowsDirty){const delay=360-(now-streamShadowTime);if(delay<=0){if(shadowWake)window.clearTimeout(shadowWake);shadowWake=0;stage.shadows.getShadowMap()?.resetRefreshCounter();streamShadowsDirty=false;streamShadowTime=now;}
        else if(!shadowWake)shadowWake=window.setTimeout(()=>{shadowWake=0;wake();},Math.max(1,delay));}
    }
    // Water alone does not justify rendering a static object at 144 Hz.
    // Any real input calls wake(), which immediately clears this throttle.
    if (passiveWaterFrame && last && now - last < 1000 / (quality.tier === "eco" ? 15 : 30) - 0.5) {
      frame = requestAnimationFrame(paint);
      return;
    }
    passiveWaterFrame = false;
    if (interactions?.moving && last && interactions.advance(Math.max(0, now - last) / 1000))
      stage.shadows.getShadowMap()?.resetRefreshCounter();
    if (player?.playing && last) {
      player.advance(Math.max(0, Math.min(now - last, 80)) / 1000);
      stage.shadows.getShadowMap()?.resetRefreshCounter();
    }
    if (options.rotate && last) {
      camera.alpha += Math.min(now - last, 80) * 0.00026;
      pristine = false;
    }
    water.step(last ? (now - last) / 1000 : 0, marks);
    const activeFlight = flight?.tick(last ? Math.max(0, Math.min(now - last, 80)) / 1000 : 0);
    last = now;
    engine.beginFrame();
    scene.render();
    engine.endFrame();
    if (camera.radius !== paintedRadius) {
      paintedRadius = camera.radius;
      canvas.dataset.cameraRadius = String(paintedRadius);
    }
    if (awaitingShaders && (!spatialActive || (!uploads.size&&now-streamReadyTime>75))) {
      streamReadyTime=now;awaitingShaders = !scene.isReady(true);
      canvas.dataset.ready = String(!awaitingShaders && items.length > 0);
    }
    if (
      uploads.size || activeFlight ||
      interactions?.moving ||
      awaitingShaders ||
      player?.playing ||
      options.rotate ||
      camera.inertialAlphaOffset ||
      camera.inertialBetaOffset ||
      camera.inertialRadiusOffset ||
      camera.inertialPanningX ||
      camera.inertialPanningY
    ) {
      wake();
    } else if (water.moving) {
      passiveWaterFrame = true;
      frame = requestAnimationFrame(paint);
    } else last = 0;
  }
  /** Coalesce input and state changes; a settled canvas retains its last framebuffer. */
  function wake(): void {
    passiveWaterFrame = false;
    if (alive && !frame) frame = requestAnimationFrame(paint);
  }
  /** Schedule a real paint after a shader-affecting state transition. */
  function dirty(): void {
    awaitingShaders = true;
    canvas.dataset.ready = "false";
    wake();
  }

  /** One active hint; toggling never rebuilds a provider or contaminates
   * neutral elevation, pose, part and isolation measurements. */
  function context() {
    return options.context === true ? hint : undefined;
  }
  /** Swap only the viewer-owned support resources, leaving model buffers alone. */
  function treatment() {
    stage.environment(space, context(), quality);
    stage.light(options.light, options.intensity);
    canvas.dataset.quality = quality.tier;
    canvas.dataset.stage = context()?.profile ?? "neutral";
  }

  /** @param next - Named orientation. Recenter and fit the visible selection or entire model. */
  function frameView(next: CameraView): void {
    if (next === "portrait" && !player) next = "front";
    const sceneHint =
      next === "scene" && !layer && !(options.isolate && selected !== null) ? context() : undefined;
    if (next === "scene" && !sceneHint) next = "perspective";
    const perspective = next === "scene" || next === "perspective";
    camera.fov = 0.58;
    view = next;
    portraitYaw = 0;
    camera.upVector = Vector3.Up();
    const part = selectedPart();
    const detail = next === "portrait" ? player?.rig.focus : undefined;
    const diameter = (detail?.radius ?? 0) * 2;
    const focus: ModelBounds = detail
      ? { center: [...detail.at], size: [diameter, diameter, diameter], span: diameter }
      : ((options.isolate && part ? partBounds(part, items) : undefined) ?? layer?.bounds ?? box);
    const [azimuth, presetBeta] = orientations[next];
    const orbital = sceneHint?.profile === "orbit";
    const deck = sceneHint?.profile === "deck";
    const landscape = sceneHint?.profile === "landscape";
    // Flat desk objects need a plan view as much as a whole landscape.
    // Keep an intentional hangar deck sightline unless the pack asks otherwise.
    const lowEye =
      (deck && sceneHint.floor !== "matte") ||
      ((deck || landscape) && focus.size[1] / focus.span > 0.15);
    const alpha = orbital
      ? 0.96
      : deck
        ? 0.99
        : layer && next === "perspective"
          ? layer.angle
          : azimuth;
    const beta =
      sceneHint?.elevation !== undefined
        ? Math.PI / 2 - sceneHint.elevation
        : lowEye
          ? Math.PI / 2 - 0.27
          : orbital
            ? Math.PI / 2 - 0.36
            : perspective
              ? Math.PI / 2 - reviewElevation(focus.size)
              : presetBeta;
    camera.setTarget(Vector3.FromArray(focus.center));
    if (detail) anchor.copyFrom(camera.target);
    else anchor.setAll(0);
    camera.alpha = alpha;
    camera.beta = beta;
    camera.inertialAlphaOffset = camera.inertialBetaOffset = camera.inertialRadiusOffset = 0;
    camera.inertialPanningX = camera.inertialPanningY = 0;
    camera.mode = perspective ? Camera.PERSPECTIVE_CAMERA : Camera.ORTHOGRAPHIC_CAMERA;
    const [x, y, z] = focus.size;
    const vertical = next === "top" || next === "bottom" ? z : y;
    const horizontal = next === "left" || next === "right" ? z : x;
    // Fit inside the unobscured centre. On compact stages the top light switches and
    // bottom orbit toolbar occupy a larger fraction of the same canvas. Keep the
    // horizontal aperture independent for wide buildings and landscape models.
    const compact = canvas.clientWidth < 560 || canvas.clientHeight < 520;
    let verticalFraction = compact ? 0.59 : 0.66;
    if (player) {
      // A phone in Animate mode keeps the preview fixed above a second scroll pane.
      // Reserve the toolbar footprint in CSS pixels even when the stage gets short.
      const reserve = compact ? 76 : 98;
      verticalFraction = Math.min(
        verticalFraction,
        Math.max(0.35, 1 - (2 * reserve) / Math.max(1, canvas.clientHeight)),
      );
    }
    if (layer) {
      // Motion bounds already include soft-tissue and joint margins. The overview
      // toolbar occupies the edge while the actor stays near the horizontal centre.
      verticalFraction = layer.tight
        ? 0.92
        : Math.min(0.81, Math.max(0.52, 1 - 105 / Math.max(1, canvas.clientHeight)));
    }
    const frameAspect = (aspect() * 0.88) / verticalFraction;
    if (sceneHint && !sceneHint.camera) {
      camera.radius = orbitRadius(
        items,
        focus.center,
        alpha,
        beta,
        camera.fov,
        aspect(),
        compact ? 0.63 : 0.76,
      );
    } else if (perspective) {
      const safeFov = 2 * Math.atan((Math.tan(camera.fov / 2) * verticalFraction) / 0.88);
      camera.radius = framingRadius(focus.size, alpha, beta, safeFov, frameAspect);
    } else {
      const half =
        Math.max(vertical, horizontal / frameAspect, focus.span * 0.01) / (2 * verticalFraction);
      // In an end-on view the depth may dwarf both visible extents. Keep the eye
      // outside the solid while fitting its projected size independently of distance.
      camera.radius = Math.max(Math.hypot(...focus.size) * 0.66, half / Math.tan(camera.fov / 2));
      orthoRatio = half / camera.radius;
    }
    camera.radius = Math.max(camera.radius, focus.span * 0.01);
    camera.lowerRadiusLimit = focus.span * 0.015;
    camera.upperRadiusLimit = Math.max(camera.radius * 12, box.span * 18);
    camera.minZ = Math.max(0.000001, focus.span * 0.0008);
    camera.maxZ = camera.upperRadiusLimit + box.span * 85;
    if (sceneHint?.camera) {
      const [x, y, z, a, b, c, fov] = sceneHint.camera;
      const distance = Math.hypot(x - a, y - b, z - c);
      // A 300 m shell can have an eye 2 m from its target. The ordinary
      // full-asset orbit clamp would move us back through the nearest wall.
      camera.lowerRadiusLimit = Math.min(distance * 0.1, 0.01);
      camera.upperRadiusLimit = Math.max(distance * 12, box.span * 18);
      // Opt-in geographic stages retain identical eye/target/lens. A defensible near
      // plane allocates enough depth bits to separate facade layers a few cm apart.
      camera.minZ = sceneHint.cameraNear ?? Math.max(0.00001, Math.min(distance * 0.002, 0.035), distance * 0.0004);
      camera.maxZ = Math.max(distance * 20, box.span * 30);
      camera.fov = fov;
      camera.setTarget(new Vector3(a, b, c));
      camera.setPosition(new Vector3(x, y, z));
      // When the eye is unchanged Babylon may skip rebuilding its angles.
      camera.rebuildAnglesAndRadius();
    }
    camera.panningSensibility = 950 / Math.max(camera.radius, 0.0001);
    ortho();
    pristine = true;
    dirty();
  }

  /** @param mesh - Destination draw. @param source - Worker geometry.
   * The range uploads only replacement streams and uses the same winding,
   * normals, UV and procedural-detail conventions as the clean projection. */
  function geometry(mesh: Mesh, source: GalleryMesh): void {
    const data = new VertexData();
    data.positions = source.positions;
    data.indices = source.indices;
    if (source.normals) data.normals = source.normals;
    else {
      data.normals = new Float32Array(source.positions.length);
      VertexData.ComputeNormals(source.positions, source.indices, data.normals, {
        useRightHandedSystem: true,
      });
    }
    if (source.colors) {
      data.colors = source.colors;
      mesh.hasVertexAlpha = source.colors.some((alpha, i) => i % 4 === 3 && alpha < 0.999);
    }
    if (source.surfaceMap) data.uvs = source.surfaceMap.uv;
    data.applyToMesh(mesh, !!source.skin?.morphs.length);
    const aperture = engine.getCaps().standardDerivatives && windowChart(source);
    if (aperture) mesh.setVerticesData("paneFrame", aperture, false, 4);
    // Bind a separate immutable datum before a pose can update positions.
    // The UV pair follows a fibre bundle. Volumetric noise consumes XYZ.
    if (source.detail?.strength)
      mesh.setVerticesData(
        "detailCoord",
        source.flow ?? source.positions,
        false,
        source.flow ? galleryFlowStride(source.detail) : 3,
      );
    mesh.sideOrientation = Material.CounterClockWiseSideOrientation;
    // Concentric transparent shells share a centre. Use an explicit final
    // blend tier rather than relying on mesh creation/selection order.
    if (source.scatteringShell) mesh.alphaIndex = 1;
    mesh.receiveShadows = !space;
  }
  /** The lens keeps its own PBR material and visibility during travel, independent of selection. */
  function setLensEmission(mesh: Mesh, lens: GalleryLightControl) {
    if (!(mesh.material instanceof PBRMaterial)) return;
    const value = (practicalPower.get(lens.light) ?? lens.initial) * lens.ratedEmission;
    // Visibility is separate from selection/isolation, which own setEnabled.
    // A cold filament stays in place; an extinguished flame must vanish.
    if (lens.hideWhenOff) {
      mesh.isVisible = value > 0;
      const mark = marks.get(mesh);
      if (mark) mark.isVisible = mesh.isVisible;
    }
    mesh.material.albedoColor.scaleToRef(value, mesh.material.emissiveColor);
  }
  function setPractical(lens: GalleryLightControl, value: number) {
    practicalPower.set(lens.light, value);
    stage.setPracticalPower(lens.light, value);
    for (const mesh of emitterDraws.get(lens.lens) ?? []) setLensEmission(mesh, lens);
  }
  /** Release borrowed selection resources before their source meshes and materials. */
  function clearMarks(): void {
    for (const mark of marks.values()) mark.dispose();
    marks.clear();
  }

  /** Only the selected part leases tint meshes. They borrow buffers; neither
   * the rest of the model nor a neighboring instance needs a new render material. */
  function markSelection(): void {
    clearMarks();
    for (const { draw, ranges } of selectedPart()?.draws ?? []) {
      const entry = items[draw];
      if (!entry) continue;
      const mark = markPart(entry.mesh, entry.source, ranges, options.wireframe);
      if (mark) marks.set(entry.mesh, mark);
    }
  }

  /** Isolate native ranges, including a subset of a mixed draw. Do not
   * replace the index buffer: a subsequent pick still reports the original face ID. */
  function present(): void {
    const wasNarrowed = narrowed.size > 0;
    for (const mesh of narrowed) drawIntervals(mesh);
    narrowed.clear();
    const part = options.isolate ? selectedPart() : undefined;
    const visible = part && new Map(part.draws.map(({ draw, ranges }) => [draw, ranges]));
    let visibilityChanged = false;
    for (const [draw, { source, mesh }] of items.entries()) {
      const ranges = visible?.get(draw);
      const enabled = !visible || !!ranges || !!source.background;
      if (enabled !== mesh.isEnabled(false)) {
        mesh.setEnabled(enabled);
        visibilityChanged = true;
      }
      if (ranges && (ranges.length !== 1 || ranges[0]?.indexCount !== source.indices.length)) {
        drawIntervals(mesh, ranges);
        narrowed.add(mesh);
      }
    }
    // A translucent highlight doesn't change the shadow pass. Keep the
    // cached world shadow except when isolating or restoring actual stock.
    if (wasNarrowed || narrowed.size > 0 || visibilityChanged)
      stage.shadows.getShadowMap()?.resetRefreshCounter();
    dirty();
  }
  /** Release only the installed projection; scene and camera survive a parameter rebuild. */
  function clearModel(retainStaticMaterials=false): void {
    flight?.dispose();
    interactions?.dispose();
    interactions = undefined;
    dimmers.clear();
    water.clear();
    lenses.clear();
    emitterDraws.clear();
    practicalPower.clear();
    stage.resetPracticalPower();
    layer?.dispose();
    clearMarks();
    narrowed.clear();
    drawIndices.clear();
    if(shadowWake)window.clearTimeout(shadowWake);shadowWake=0;uploads.clear();cellMeshes.clear();spatialIndexDirty=false;spatialActive=false;streamShadowsDirty=false;
    delete canvas.dataset.streamUploadQueued;delete canvas.dataset.streamResidentTriangles;
    parts = indexGalleryParts([]);
    selected = null;
    for (const { mesh } of items) {
      stage.shadows.removeShadowCaster(mesh);
      mesh.dispose();
    }
    items = [];
    envelope = undefined;
    backdrop.length = 0;
    player?.dispose();
    player = undefined;
    if(retainStaticMaterials)return; // These identical scene-local PBRs are already used by the next prepared draws.
    for (const finish of finishes.values()) finish.dispose();
    finishes.clear();
    finishLeases.length = 0;
    for (const { texture } of maps.values()) texture.dispose();
    maps.clear();
  }
  engine.onContextRestoredObservable.add(dirty);
  const resize = new ResizeObserver(() => {
    quality = samples(options.quality);
    if (engine.getHardwareScalingLevel() !== 1 / quality.scale)
      engine.setHardwareScalingLevel(1 / quality.scale);
    else engine.resize();
    if (!flight && pristine && items.length) frameView(view);
    else {
      ortho();
      wake();
    }
  });
  resize.observe(canvas);

  let press: { id: number; x: number; y: number } | undefined;
  let zoomDrag: { id: number; y: number } | undefined;
  const signal = listeners.signal;
  // Babylon listens in the bubbling phase, where Ctrl+left normally pans.
  // Own the entire zoom gesture before that handler or the part picker sees it.
  const pointerListeners = { signal, capture: true };
  function consumeZoom(event: PointerEvent): void {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  function endZoom(): void {
    const drag = zoomDrag;
    zoomDrag = undefined;
    if (drag && canvas.hasPointerCapture(drag.id)) canvas.releasePointerCapture(drag.id);
  }
  window.addEventListener("blur", endZoom, { signal });
  document.addEventListener(
    "visibilitychange",
    () => {
      // On return the first paint displays the last visible pose, discarding hidden time.
      last = 0;
      if (document.hidden) endZoom();
      else wake();
    },
    { signal },
  );
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (!flight && e.pointerType === "mouse" && e.isPrimary && e.ctrlKey && e.button === 0) {
        consumeZoom(e);
        press = undefined;
        zoomDrag = { id: e.pointerId, y: e.clientY };
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch {
          // An inactive pointer may not be captured. Leaving the canvas ends the gesture.
        }
        canvas.focus({ preventScroll: true });
        camera.inertialAlphaOffset = camera.inertialBetaOffset = camera.inertialRadiusOffset = 0;
        camera.inertialPanningX = camera.inertialPanningY = 0;
        return;
      }
      press =
        e.isPrimary && e.button === 0 ? { id: e.pointerId, x: e.clientX, y: e.clientY } : undefined;
      wake();
    },
    pointerListeners,
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (zoomDrag?.id === e.pointerId) {
        consumeZoom(e);
        if (!(e.buttons & 1)) {
          endZoom();
          return;
        }
        const dy = e.clientY - zoomDrag.y;
        zoomDrag.y = e.clientY;
        if (dy !== 0) {
          // Scale relative to the current distance: one 180 CSS pixel drag
          // doubles or halves it on both room-sized and kilometre-sized assets.
          camera.radius = Math.min(
            camera.upperRadiusLimit ?? Infinity,
            Math.max(camera.lowerRadiusLimit ?? 0, camera.radius * Math.pow(2, dy / 180)),
          );
          pristine = false;
          wake();
        }
        return;
      }
      if (!e.buttons && !press) return;
      if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 4) press = undefined;
      pristine = false;
      wake();
    },
    pointerListeners,
  );
  canvas.addEventListener(
    "pointerup",
    (e) => {
      if (zoomDrag?.id === e.pointerId) {
        consumeZoom(e);
        endZoom();
        return;
      }
      if (
        !flight &&
        !layer &&
        press?.id === e.pointerId &&
        Math.hypot(e.clientX - press.x, e.clientY - press.y) <= 4
      ) {
        const rect = canvas.getBoundingClientRect();
        // Compute posed pick geometry only on a click. GPU skinning otherwise leaves
        // Babylon's CPU triangle cache at bind, which can select the wrong limb.
        if (player) {
          for (const { mesh } of items)
            if (mesh.skeleton && mesh.isEnabled())
              mesh.refreshBoundingInfo({ applySkeleton: true, updatePositionsArray: true });
        }
        const hit = scene.pick(
          e.clientX - rect.left,
          e.clientY - rect.top,
          (m) => m.isEnabled() && m.isVisible && m.isPickable,
        );
        const indexed=residentParts();const draw = hit.pickedMesh instanceof Mesh ? drawIndices.get(hit.pickedMesh) : undefined;
        onPick(draw === undefined ? null : indexed.at(draw, hit.faceId));
      }
      press = undefined;
      wake();
    },
    pointerListeners,
  );
  canvas.addEventListener(
    "pointercancel",
    (e) => {
      if (zoomDrag?.id === e.pointerId) {
        consumeZoom(e);
        endZoom();
      }
      press = undefined;
      wake();
    },
    pointerListeners,
  );
  for (const event of ["lostpointercapture", "pointerleave"] as const)
    canvas.addEventListener(
      event,
      (e) => {
        if (zoomDrag?.id === e.pointerId && !canvas.hasPointerCapture(e.pointerId)) endZoom();
      },
      { signal },
    );
  for (const event of ["wheel", "keydown", "keyup"] as const)
    canvas.addEventListener(
      event,
      () => {
        pristine = false;
        wake();
      },
      { signal, passive: true },
    );
  canvas.addEventListener(
    "contextmenu",
    (event) => {
      event.preventDefault();
    },
    { signal },
  );
  /** @returns The same preserved buffer for screenshots and contact sheets. */
  async function draw(): Promise<HTMLCanvasElement> {
    if (!alive) throw new Error("Viewer disposed");
    // isReady includes the shadow pass. Disposal also resolves the listener, so a
    // closing dialog cannot strand a capture awaiting shader compilation.
    if (!scene.isReady(true))
      await new Promise<void>((resolve, reject) => {
        const disposed = () => {
          reject(new DOMException("Viewer disposed", "AbortError"));
        };
        signal.addEventListener("abort", disposed, { once: true });
        scene.executeWhenReady(() => {
          signal.removeEventListener("abort", disposed);
          resolve();
        }, true);
      });
    signal.throwIfAborted();
    // The manual painter consumes the pending wake, avoiding duplicate GPU work
    // while exporting a large sheet on an otherwise idle stage.
    if (!flight && !options.rotate && !player?.playing && !interactions?.moving && !water.moving) {
      cancelAnimationFrame(frame);
      frame = last = 0;
    }
    engine.beginFrame();
    scene.render();
    engine.endFrame();
    awaitingShaders = false;
    canvas.dataset.ready = String(items.length > 0);
    return canvas;
  }
  stage.light(options.light, options.intensity);
  return {
    maxTextureSize: engine.getCaps().maxTextureSize,
    get interactions() {
      return interactions;
    },
    get parts() {
      return residentParts();
    },
    flight(start) {
      if (!alive || layer || flight || !items.length)
        throw Error("Flight requires a loaded model.");
      // This branch also protects callers other than the editor toolbar.
      // Flight owns a separate transient geometry and inspection state.
      this.select(null);
      const previous = options;
      const previousView = view;
      this.setOptions({ ...options, grid: false, rotate: false, isolate: false, wireframe: false });
      const fit = () => {
        frameView(context() ? "scene" : "perspective");
        camera.getViewMatrix(true);
      };
      endZoom();
      camera.detachControl();
      press = undefined;
      // Keep concealed draws separate from the inspector and orbit bounds.
      // Release temporary finishes on each reset, not just on leaving the
      // page: a rebuilt chart may arrive on a new ArrayBuffer.
      const extra: Mesh[] = [];
      const original = (index: number) => items[index]?.mesh ?? extra[index - items.length];
      const priorMaterials = new Set(finishes.keys());
      const priorMaps = new Set(maps.keys());
      const priorDetails = finishLeases.length;
      const restore = () => {
        for (const mesh of extra) mesh.dispose();
        for (const [key, finish] of finishes) {
          if (priorMaterials.has(key)) continue;
          finish.dispose();
          finishes.delete(key);
        }
        for (const [key, map] of maps) {
          if (priorMaps.has(key)) continue;
          map.texture.dispose();
          maps.delete(key);
        }
        finishLeases.length = priorDetails;
        if (!alive) return;
        camera.attachControl(canvas, false);
        this.setOptions(previous);
        frameView(previousView);
      };
      try {
        const mounted = start({
          scene,
          camera,
          canvas,
          group: space ? 1 : 0,
          fit,
          wake,
          span: box.span,
          framedEye: !!context()?.camera,
          // A neutral inspection grid is a ruler, not a landing surface for
          // a provider that explicitly asked to float or fly.
          supportY:
            hint?.profile === "orbit" || hint?.floor === "none" ? undefined : stage.supportY,
          prefix: () =>
            items.map(({ source }) => ({
              part: source.part,
              material: source.material,
              coordinates: source.positions.length,
              indices: source.indices.length,
            })),
          extend: (draws) => {
            for (const source of draws) {
              const mesh = new Mesh(source.part, scene);
              extra.push(mesh);
              geometry(mesh, source);
              mesh.material = material(source);
              mesh.isPickable = false;
              mesh.renderingGroupId = space ? 1 : 0;
            }
            if (draws.length) dirty();
          },
          // Sky geometry follows the eye, never the moving subject.
          stock: () => [
            ...items.filter(({ source }) => !source.background).map(({ mesh }) => mesh),
            ...extra,
          ],
          original,
          upload: (mesh, source, index) => {
            geometry(mesh, source);
            mesh.isPickable = false;
            mesh.renderingGroupId = space ? 1 : 0;
            // Structured cloning duplicates pixels by identity; keep the original GPU texture.
            mesh.material =
              (index === undefined ? undefined : original(index)?.material) ?? material(source);
            dirty();
          },
        });
        const lease: FlightLayer = {
          tick: (seconds) => mounted.tick(seconds),
          dispose: () => {
            if (flight !== lease) return;
            flight = undefined;
            mounted.dispose();
            restore();
          },
        };
        flight = lease;
        dirty();
        return () => {
          lease.dispose();
        };
      } catch (error) {
        restore();
        throw error;
      }
    },
    watchEye(fn){const emit=()=>fn(camera.position.x,camera.position.y,camera.position.z);const sub=scene.onAfterRenderObservable.add(emit);emit();return ()=>{scene.onAfterRenderObservable.remove(sub);};},
    appendCells(changes){
      if(!alive||!changes.length)return;spatialActive=true;
      for(const c of changes)uploads.set(c.id,c.model?.meshes.map(raw=>({...raw,part:"grid/"+c.id+"/"+raw.part})));
      canvas.dataset.streamUploadQueued=String(uploads.size);dirty();
    },
    async prepareStatic(model,signal){
      signal.throwIfAborted();if(model.rig||model.mechanisms||model.water?.length||model.lightControls?.length||model.emissionControls?.length||model.presentation==="space")
        throw Error("Only a static district may use the sliced installation");
      const rows:Mesh[]=[],lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity],hasSubject=model.meshes.some(s=>!s.background);
      const frame=()=>new Promise<void>((ok,fail)=>{let id=0;const abort=()=>{cancelAnimationFrame(id);fail(signal.reason);};
        signal.addEventListener("abort",abort,{once:true});id=requestAnimationFrame(()=>{signal.removeEventListener("abort",abort);ok();});});
      const release=()=>{for(const m of rows)if(!m.isDisposed())m.dispose(true);rows.length=0;};
      try{for(let i=0;i<model.meshes.length;){await frame();signal.throwIfAborted();if(!alive)throw Error("Viewer disposed");
        const t=performance.now();let step=0;do{const source=model.meshes[i++]!;const m=new Mesh(source.part,scene);m.setEnabled(false);rows.push(m);
          geometry(m,source);m.material=material(source);m.freezeWorldMatrix();
          if(!source.background||!hasSubject){const b=measureModel({meshes:[source]});for(const j of [0,1,2] as const){lo[j]=Math.min(lo[j]!,b.center[j]-b.size[j]/2);hi[j]=Math.max(hi[j]!,b.center[j]+b.size[j]/2);}}
          step++;}while(i<model.meshes.length&&step<12&&performance.now()-t<3.2);
      }const ctr:[number,number,number]=[0,0,0],size:[number,number,number]=[0,0,0];for(const j of [0,1,2] as const){ctr[j]=(lo[j]!+hi[j]!)/2;size[j]=hi[j]!-lo[j]!;}
      if(![...ctr,...size].every(Number.isFinite))throw Error("Nonfinite prepared extent");
      const result:PreparedStatic={model,rows,bounds:{center:ctr,size,span:Math.max(...size,.001)},adopted:false,release(){if(!result.adopted)release();}};return result;
      }catch(e){release();throw e;}
    },
    setModel(model, fit, carry, prepared) {
      if(prepared&&(prepared.model!==model||prepared.adopted||prepared.rows.length!==model.meshes.length))throw Error("Incompatible static snapshot");
      const measured = prepared?.bounds??measureModel(model);
      const previous = fit ? undefined : player?.pose;
      const previousFocus = view === "portrait" ? player?.rig.focus : undefined;
      const previousBox = box,
        wasIsolated = options.isolate && selected !== null;
      clearModel(!!prepared);
      selected = null;
      box = measured;
      space = model.presentation === "space";
      hint = model.stage ? stageFor(model) : undefined;
      const backgrounds = space ? model.meshes.filter((mesh) => mesh.background) : [];
      if (backgrounds.length) {
        const sky = measureModel({ meshes: backgrounds });
        backgroundRadius = Math.hypot(...sky.center) + Math.hypot(...sky.size) / 2 || 1;
      }
      try {
        const affine = new Set(
          model.mechanisms?.controls.flatMap((c) =>
            c.outputs.filter((o) => o.kind === "axialScale").map((o) => o.part),
          ),
        );
        water.install(model);
        dimmers.install(model.emissionControls);
        for (const effect of model.lightControls ?? [])
          for (const owner of galleryLensOwners(effect)) lenses.set(owner, effect);
        parts = prepared?deferredGalleryParts(model.meshes):indexGalleryParts(model.meshes);
        for (const [index,source] of model.meshes.entries()) {
          const Draw = affine.has(ownerOf(source)) ? AffineDraw : Mesh;
          const mesh = prepared?.rows[index]??new Draw(source.part, scene);
          if(prepared)mesh.setEnabled(true);
          drawIndices.set(mesh, items.length);
          items.push({ source, mesh });
          const lens = lenses.get(ownerOf(source));
          if (lens) {
            const group = emitterDraws.get(lens.lens) ?? [];
            group.push(mesh);
            emitterDraws.set(lens.lens, group);
          }
          if(!prepared)geometry(mesh, source);
          if (space) {
            if (source.background) {
              mesh.isPickable = false;
              mesh.alwaysSelectAsActiveMesh = true;
              backdrop.push(mesh);
            } else mesh.renderingGroupId = 1;
          } else if (!source.opticalBeam && water.domain(ownerOf(source)) === undefined)
            stage.shadows.addShadowCaster(mesh);
        }
        if (
          model.mechanisms?.controls.length ||
          model.lightControls?.length ||
          model.emissionControls?.length ||
          model.water?.some((f) => f.spray)
        )
          interactions = createInteractionPlayer(
            model.mechanisms,
            items,
            wake,
            carry,
            model.lightControls,
            setPractical,
            model,
            (control, value) => {
              dimmers.set(control, value);
              for (const id of control.practicals ?? []) stage.setPracticalPower(id, value);
            },
          );
        water.bind(model, interactions);
        if (model.rig)
          player = new RigPlayer(
            scene,
            model.rig,
            items,
            () => {
              stage.shadows.getShadowMap()?.resetRefreshCounter();
              wake();
            },
            previous,
          );
        stage.frame(box);
        treatment();
        for (const { source, mesh } of items) {
          if(!prepared)mesh.material = material(source);
          const wet = water.domain(ownerOf(source));
          if (wet !== undefined && wet % 2 === 1) water.clock(wet).jets.push(mesh);
          const lens = lenses.get(ownerOf(source));
          if (lens) setLensEmission(mesh, lens);
        }
        stage.shadows.getShadowMap()?.resetRefreshCounter();
        water.step(0, marks);
        if (fit) frameView(context() ? "scene" : player ? "front" : "perspective");
        else if (pristine || wasIsolated || (previousFocus && !player)) frameView(view);
        else {
          // Preserve the user's orbit, normalized zoom and pan when an edited model
          // moves or changes scale. The old metre radius may sit inside the new hull.
          const detail = previousFocus && player?.rig.focus;
          const ratio = detail ? detail.radius / previousFocus.radius : box.span / previousBox.span;
          const origin = detail ? anchor : Vector3.FromArray(previousBox.center);
          const target = camera.target.subtract(origin).scale(ratio);
          if (detail) anchor.set(...detail.at);
          camera.target.copyFrom(
            target.addInPlace(detail ? anchor : Vector3.FromArray(box.center)),
          );
          camera.radius *= ratio;
          camera.minZ *= ratio;
          camera.maxZ *= ratio;
          if (camera.lowerRadiusLimit !== null) camera.lowerRadiusLimit *= ratio;
          if (camera.upperRadiusLimit !== null) camera.upperRadiusLimit *= ratio;
          camera.panningSensibility /= ratio;
          ortho();
        }
        present();
        if(prepared)prepared.adopted=true;
        return player;
      } catch (error) {
        clearModel();
        throw error;
      }
    },
    setOptions(next) {
      const before = options;
      options = { ...next };
      const switchScene = (next.context === true) !== (before.context === true);
      const switchQuality = (next.quality ?? "standard") !== (before.quality ?? "standard");
      if (switchQuality) {
        quality = samples(next.quality);
        if (engine.getHardwareScalingLevel() !== 1 / quality.scale)
          engine.setHardwareScalingLevel(1 / quality.scale);
        for (const finish of finishLeases) {
          if (finish instanceof PhysicalSurface || finish instanceof WindowSurface)
            finish.setQuality(quality.tier);
          else finish.setQuality(highDetail(quality.tier));
        }
        for (const { texture } of maps.values())
          texture.anisotropicFilteringLevel = quality.anisotropy;
        for (const finish of finishes.values())
          finish.enableSpecularAntiAliasing =
            highDetail(quality.tier) && engine.getCaps().standardDerivatives;
      }
      if (switchScene || switchQuality) {
        if (items.length) treatment();
        if (switchScene && items.length && !layer)
          frameView(context() ? "scene" : player ? "front" : "perspective");
      } else if (next.light !== before.light || next.intensity !== before.intensity)
        stage.light(next.light, next.intensity);
      if (next.wireframe !== before.wireframe) {
        for (const finish of finishes.values()) finish.wireframe = next.wireframe;
        for (const mark of marks.values())
          if (mark.material) mark.material.wireframe = next.wireframe;
      }
      if (next.isolate !== before.isolate) {
        present();
        if (selected !== null) frameView(view);
      }
      dirty();
    },
    reviewStats() {
      let mapBytes = 0,
        largestMap = 0;
      for (const { texture } of maps.values()) {
        const { width, height } = texture.getSize();
        largestMap = Math.max(largestMap, width, height);
        mapBytes += mipBytes(width, height);
      }
      return {
        ...stage.stats(),
        quality: quality.tier,
        width: engine.getRenderWidth(),
        height: engine.getRenderHeight(),
        drawCalls: instrumentation.drawCallsCounter.current,
        anisotropy: quality.anisotropy,
        maps: maps.size,
        mapBytes,
        largestMap,
      };
    },
    camera: frameView,
    select(part) {
      const next = part !== null && residentParts().byId.has(part) ? part : null;
      if (selected === next) return;
      selected = next;
      markSelection();
      present();
      if (options.isolate) frameView(view);
    },
    motion(request, survey, tight) {
      const owner = player;
      if (!owner || !alive) throw Error("A live rig is required.");
      this.select(null);
      // Measure once per build. Subsequent score changes cost O(joints ×
      // survey samples), not O(vertices × survey samples).
      envelope ??= skinEnvelope(owner.rig, items);
      const bounds = motionBounds(survey, request.props, box.size[1], envelope);
      const props = createProps(scene, stage.shadows, owner.rig, items, request.props ?? []);
      layer?.dispose();
      let active = true;
      let masked = false;
      /** @param branch - Apply an optional joint mask only when it changes. Position
       * buffers, normals, inverse binds and shared source indices remain unmodified. */
      function isolate(branch?: ReadonlySet<number>) {
        if (!active || (!branch && !masked)) return;
        for (const { mesh, source } of items) {
          const subset = branch ? influenced(source, branch) : source.indices;
          if (subset.length) mesh.setIndices(subset);
          mesh.setEnabled(subset.length > 0);
        }
        masked = !!branch;
        stage.shadows.getShadowMap()?.resetRefreshCounter();
        dirty();
      }
      /** A stale React cleanup must never detach the successor layer. */
      const dispose = () => {
        if (!active) return;
        isolate();
        active = false;
        props.dispose();
        layer = undefined;
        owner.set({});
        stage.frame(box);
        frameView(view);
      };
      layer = {
        bounds,
        tight,
        dispose,
        angle: ensembleAngle(survey, request.props, reviewAzimuth),
        // Choose once for the whole take. Preserve the fixed front reference
        // for small upright gestures. If the body tilts past 45 degrees or
        // turns away, use its posed focus frame for every seek. These are the
        // +Y and +Z diagonal entries of the root rotation matrix.
        orient: survey.some((frame) => {
          const q = frame.rotations[0];
          if (!q) return false;
          const [x, y, z] = q;
          return 1 - 2 * (x * x + z * z) < Math.SQRT1_2 || 1 - 2 * (x * x + y * y) < 0;
        }),
      };
      stage.motion(bounds);
      travel.setAll(0);
      frameView(view);
      return {
        show(sample) {
          if (!active) throw Error("Expired motion projection.");
          owner.solve(sample);
          props.update(sample.props);
          const root = trackingPoint(sample);
          travel.set(root[0], 0, root[2]);

          wake();
        },
        isolate,
        observe(draw) {
          const observer = scene.onAfterRenderObservable.add(draw);
          wake();
          return () => {
            scene.onAfterRenderObservable.remove(observer);
          };
        },
        dispose,
      };
    },
    draw,
    async capture() {
      await draw();
      return new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((blob) => {
          if (blob) resolve(blob);
          else reject(new Error("PNG capture failed"));
        }, "image/png");
      });
    },
    dispose() {
      if (!alive) return;
      alive = false;
      endZoom();
      listeners.abort();
      resize.disconnect();
      cancelAnimationFrame(frame);
      camera.detachControl();
      clearModel();
      instrumentation.dispose();
      stage.shadows.dispose();
      scene.dispose();
      engine.dispose();
      delete canvas.dataset.ready;
      delete canvas.dataset.cameraRadius;
      delete canvas.dataset.quality;
      delete canvas.dataset.stage;
    },
  };
}
