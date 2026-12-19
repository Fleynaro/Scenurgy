import { bladeField } from "./blade-field";
import { ambientPlume, type AmbientOutlet } from "../gallery/rendering/ambient-plume";
import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { SceneInstrumentation } from "@babylonjs/core/Instrumentation/sceneInstrumentation";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Plane } from "@babylonjs/core/Maths/math.plane";
import { Color4 } from "@babylonjs/core/Maths/math.color";

import "@babylonjs/core/Culling/ray";

import { createStage } from "../gallery/rendering/stage";
import { sampling } from "../gallery/rendering/quality";
import type { ViewingQuality } from "../gallery/rendering/quality";
import { createFlightView } from "../rendering/flight";
import type { FlightSession } from "../rendering/flight";
import { viewpoints } from "./cameras";
import { periodFixture, practicalDarkness, streetPracticalLights } from "./street-lighting";
import { surfaces } from "./materials";
import type { FrameData, VectorGateway } from "./gateway";
import { PresentationQueue, spareSlice } from "./pacing";
import { follow } from "./follow";
import { install, WindowStream, type UploadStats } from "./residency";
import { pageKey } from "./window";
import { PAGE_SIZE } from "@scenurgy/generation-pack/authoring";

export interface Info {
  readonly draws: number;
  readonly triangles: number;
  readonly templates: number;
  readonly width: number;
  readonly height: number;
  readonly readyMs: number;
  readonly upload?: Readonly<UploadStats>;
}
export interface Controls {
  readonly shots: string[];
  show(name: string): void;
  fly(active: boolean): void;
  dispose(): void;
}

/** Observer only: one scene leases the canvas. A model, its materials and
 * GPU buffers go away together. No changes are committed to a World.
 * @param entryExperiment - Allows the trusted optional entry table in this scene; not a change in observation range. */
export function present(
  canvas: HTMLCanvasElement,
  frame: FrameData,
  floor: number,
  tier: ViewingQuality,
  onPick: (description: string | null) => void,
  onReady: (stats: Info) => void,
  onFail: (error: unknown) => void,
  gateway: VectorGateway,
  publish: (frame: FrameData) => void,
  notice: (status: string) => void,
  entryExperiment = false,
): Controls {
  let start = performance.now();
  const engine = new Engine(canvas, true, {
    preserveDrawingBuffer: true,
    stencil: false,
  });
  try {
    const scene = new Scene(engine);
    const queue = new PresentationQueue(
      engine.webGLVersion >= 2 ? canvas.getContext("webgl2") : null,
    );
    let presentable = true;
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
      {
        profile: sky ? "landscape" : "interior",
        floor: "none",
        sky: day ? "day" : "none",
      },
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
    const darkness = sky ? Math.max(0, Math.min(1, 1 - sky.intensity)) : 0;
    // Authored always-on oil lamps can be present in a streamed page not
    // mounted at start. All inferred lights are automatic; ordinary day
    // scenes still avoid allocating the two practical lights entirely.
    const authoredFire = frame.map.features.some(
      (f) =>
        f.kind === "point" && f.need?.params?.lightMode === "on" && periodFixture(f.need.classId),
    );
    const practicals =
      sky && frame.map.mode === "exterior" && (darkness > 0.58 || authoredFire)
        ? streetPracticalLights(scene, practicalDarkness(darkness))
        : undefined;
    const create = surfaces(
      scene,
      q,
      () => (sky ? darkness : stage.night()),
      practicals ? 5 : 4,
      entryExperiment,
    );
    let lease = install(frame, create);
    const blades = bladeField(scene, q.tier, wake, remaining => {
      if (remaining) canvas.dataset.bladePending = String(remaining);
      else if (canvas.dataset.bladePending) delete canvas.dataset.bladePending;
    });
    const outletSmoke = ambientPlume(scene, 0);
    const stream = new WindowStream(create, undefined, stage.shadows);
    const stars = (sky?.stars ?? []).map((part) => {
      const mesh = create(part);
      mesh.isPickable = false;
      mesh.infiniteDistance = true;
      return mesh;
    });
    function refresh() {
      const { center, size, span, casters } = lease;
      practicals?.read(frame.instances, lease.origin);
      const outlets: AmbientOutlet[] = [];
      // Signed placement owns the asset; the scene only rebases and rotates
      // the same local sockets as the installed building meshes.
      const region = lease.origin;
      blades.admit(frame, region);
      for (const instance of frame.instances) {
        if (!instance.outlets?.length) continue;
        const { at, yaw } = instance,
          dx = at.x - region[0],
          dz = at.z - region[1];
        if (Math.hypot(dx, dz) > 640) continue;
        const c = Math.cos(yaw), s = Math.sin(yaw);
        for (const o of instance.outlets) {
          if (o.rate <= 0) continue;
          const [x, y, z] = o.origin;
          outlets.push({ ...o, origin: [dx + c * x + s * z, at.y + y, dz - s * x + c * z] });
        }
      }
      outlets.sort((a,b)=>Math.hypot(a.origin[0], a.origin[2])-Math.hypot(b.origin[0], b.origin[2]));
      outletSmoke.set(outlets);
      const map = stage.shadows.getShadowMap();
      if (map) map.renderList = casters;
      stage.frame({
        center: [center.x, center.y, center.z],
        size: [size.x, size.y, size.z],
        span,
      });
      stage.shadows.frustumEdgeFalloff = 0.03;
      canvas.dataset.page = pageKey(frame.center);
      canvas.dataset.lod = String(frame.lod);
      if (frame.requestedLod === 0) canvas.dataset.requestedLod = "0";
      else delete canvas.dataset.requestedLod;
      canvas.dataset.instances = String(frame.instances.length);
      canvas.dataset.horizon = String(frame.surround?.length ?? 0);
      canvas.dataset.apron = String(frame.apron?.meshes.length ?? 0);
      canvas.dataset.retained = String(lease.retained);
      canvas.dataset.windowUploadBytes = String(lease.bytes);
      canvas.dataset.windowSurfaceTextureBytes = String(lease.surfaceTextureBytes);
      canvas.dataset.windowReusedFoliageTextureBytes = String(lease.reusedFoliageTextureBytes);
      canvas.dataset.packetBytes = String(frame.stats.bytes);
      canvas.dataset.activeMeshes = String(lease.binding.size);
      return viewpoints(frame, center, size, floor);
    }
    let shots = refresh();
    scene.onBeforeRenderObservable.add(() => {
      const view = scene.activeCamera ?? camera;
      stage.visibility(view.position, view.maxZ, true, false);
      practicals?.follow(view.position);
      outletSmoke.frame(performance.now() / 1000, darkness);
      // Infinite distance follows both the orbit and flight observers. Do not
      // allow native background stars to expand the shadow/fit bounds.
      for (const mesh of stars) mesh.isVisible = !scene.clipPlane;
    });
    const flight = createFlightView<string>({
      manual: true,
      canvas,
      scene,
      // A distant owner might extend far outside the page. It must not
      // make movement speed depend on whether a particular mesh was culled.
      span: frame.map.mode === "exterior" ? PAGE_SIZE : Math.min(32, lease.span),
      expand: (eye) =>
        follow(eye, frame.center, frame.radius, {
          anticipate: !!frame.horizon,
          canPublish: () => presentable,
          runway: (candidate) => (candidate ? stream.preparedRunway(candidate) : lease.runway),
          load: (center) =>
            stream.prepare(
              gateway.generate(
                {
                  map: frame.map,
                  center,
                  radius: frame.radius,
                  lod: frame.requestedLod ?? frame.lod,
                  ...(frame.focusDetail && { focusDetail: true }),
                  hour: frame.hour,
                  // The explicit Detail-only value survives a successful rebase.
                  ...(frame.horizon !== undefined && { horizon: frame.horizon }),
                },
                notice,
                { allowObserverMidFallback: true },
              ),
              lease,
            ),
          cancel: () => {
            stream.cancel();
            gateway.cancel();
          },
          notice(message) {
            dirty = 2;
            notice(message);
          },
          replace(next) {
            const then = performance.now();
            const updated = stream.commit(next);
            canvas.dataset.commitMs = (performance.now() - then).toFixed(2);
            if (stream.stats) {
              canvas.dataset.overlapBytes = String(stream.stats.overlapBytes);
              canvas.dataset.uploadSlices = String(stream.stats.slices);
              canvas.dataset.uploadPeakMs = stream.stats.longestMs.toFixed(2);
              canvas.dataset.uploadPeakBytes = String(stream.stats.largestBytes);
              canvas.dataset.earlyFacades = String(stream.stats.facades ?? 0);
              canvas.dataset.firstFacadeMs = stream.stats.firstFacadeMs?.toFixed(2) ?? "";
            }
            session?.clearSelection();
            lease = updated;
            frame = next;
            shots = refresh();
            start = then;
            settled = false;
            delete canvas.dataset.ready;
            dirty = 2;
            publish(next);
          },
        }),
      accepts: (m) => m.isPickable && lease.binding.has(m),
      resolve: (hit) => {
        const pick = hit.pickedMesh && lease.binding.get(hit.pickedMesh);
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
    let firstReady = false;
    let disposed = false,
      settled = false;
    let dirty = 2;

    const stats = () => {
      if (entryExperiment) canvas.dataset.horizonEntryAtlases = String(create.entryAtlasCount());
      onReady({
        draws: instrumentation.drawCallsCounter.current,
        triangles: lease.triangles,
        templates: lease.binding.size,
        width: engine.getRenderWidth(),
        height: engine.getRenderHeight(),
        readyMs: performance.now() - start,
        ...(stream.stats && { upload: stream.stats }),
      });
    };
    function show(name: string) {
      session?.exit();
      session = undefined;
      delete canvas.dataset.follow;
      const view = shots.find((v) => v.name === name) ?? shots[0];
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
    const spare = spareSlice(() => {
      if (disposed || document.hidden || !session || dirty || !settled || !queue.clear) return;
      try {
        if (stream.canUseSpareTime) stream.pump(true, true);
      } catch (error) {
        engine.stopRenderLoop();
        onFail(error);
      }
    });
    let lastPassiveSmoke = 0;
    engine.runRenderLoop(() => {
      spare.cancel();
      if (disposed || document.hidden || !canvas.clientWidth) return;
      try {
        const moving =
          Math.abs(camera.inertialAlphaOffset) +
          Math.abs(camera.inertialBetaOffset) +
          Math.abs(camera.inertialRadiusOffset) +
          Math.abs(camera.inertialPanningX) +
          Math.abs(camera.inertialPanningY);
        const idle = settled && !dirty && !moving && !flight.hasInput;
        const at = performance.now();
        queue.poll(at);
        stream.pump(idle, queue.clear);
        // Polling and motion continue on every animation tick. While the
        // next window needs its first shader queries, stop adding GPU debt.
        presentable = queue.available && !stream.needsDrain;
        if (session && !idle && flight.advance(presentable)) dirty = Math.max(dirty, 1);
        const updateSmoke = idle && outletSmoke.active && at - lastPassiveSmoke >= 66;
        if ((!updateSmoke && idle) || !presentable || (session && !dirty && settled && !updateSmoke)) {
          if (session && !dirty && settled && queue.clear && stream.canUseSpareTime) spare.offer();
          return;
        }
        if (updateSmoke) lastPassiveSmoke = at;
        dirty = Math.max(0, dirty - 1);
        // Reserve depth precision for centimetre-scale curbs. A five-centimetre
        // street near plane also used at 400 m would alias separate asphalt
        // and terrain sheets, despite their actual eight-centimetre gap.
        camera.minZ = Math.max(0.035, Math.min(4, camera.radius * 0.008));
        // The shared free camera defaults to a street-level near plane.
        // Climb above rooftops without losing depth separation at kerbs.
        if (session && scene.activeCamera && frame.map.mode === "exterior")
          scene.activeCamera.minZ = Math.max(
            0.036,
            Math.min(0.9, scene.activeCamera.position.y * 0.0038),
          );
        scene.render();
        if (blades.pending) dirty = Math.max(dirty, 1);
        if (settled || firstReady) queue.submit(at);
        if (session) {
          // Logical and projected coordinates allow visual QA to distinguish
          // genuine travel from a reset or an apparent origin jump.
          const eye = session.position();
          const active = scene.activeCamera;
          canvas.dataset.eye = eye.map((n) => n.toFixed(4)).join(",");
          canvas.dataset.previewFacades = String(stream.previewCount);
          canvas.dataset.follow = session.expansion?.status();
          if (active) {
            canvas.dataset.projected = active.position
              .asArray()
              .map((n) => n.toFixed(4))
              .join(",");
            canvas.dataset.look = active
              .getForwardRay()
              .direction.asArray()
              .map((n) => n.toFixed(6))
              .join(",");
          }
        }
        // Initial boot must wait for sky, material and shadow compilation.
        // During flight these resources stay live; WindowStream already
        // warmed every *new* draw in the active pass. Scanning scene.isReady
        // again also visits hidden outgoing meshes and stalls the first draw.
        if (!settled && (firstReady || scene.isReady())) {
          firstReady = true;
          // Evaluate after stage.visibility, even at boot. Only enabled
          // meshes belong to the displayed scene; retired meshes do not.
          canvas.dataset.displayedMeshes = String(
            scene.meshes.filter((mesh) => mesh.isEnabled()).length,
          );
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
      get shots() {
        return shots.map((shot) => shot.name);
      },
      show,
      fly(active) {
        session?.exit();
        session = undefined;
        delete canvas.dataset.follow;
        if (active) {
          // A clipped floor plan is a drafting aid, not a hole in the level.
          restoreSlice = scene.clipPlane;
          if (restoreSlice) {
            scene.clipPlane = null;
            stage.shadows.getShadowMap()?.resetRefreshCounter();
          }
          canvas.focus();
          session = flight.enter(onPick);
          session.expansion?.toggle();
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
        spare.cancel();
        queue.dispose();
        flight.dispose();
        stream.cancel();
        outletSmoke.dispose();
        instrumentation.dispose();
        scene.dispose();
        engine.dispose();
        delete canvas.dataset.ready;
        delete canvas.dataset.follow;
        delete canvas.dataset.windowSurfaceTextureBytes;
        delete canvas.dataset.windowReusedFoliageTextureBytes;
        if (entryExperiment) delete canvas.dataset.horizonEntryAtlases;
      },
    };
  } catch (e) {
    engine.dispose();
    throw e;
  }
}
