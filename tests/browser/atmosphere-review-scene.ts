import { reviewSoil } from "./soil-review-scene";
import { FinishFrame } from "../../apps/client/rendering/finish-frame";
import { SiteSurfaceDetail } from "../../apps/client/rendering/site/surface-detail";
import { StoneDetail } from "../../apps/client/rendering/stone-detail";
import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import { parseWorldSeed } from "@scenurgy/contracts";
import type { Atmosphere } from "@scenurgy/atmosphere-pack";
import {
  WindowHorizon,
  type ResidentFootprint,
} from "../../apps/client/rendering/atmosphere/horizon";
import { mountAtmosphere } from "../../apps/client/rendering/atmosphere";
import { compassReview, stellarReview } from "./stellar-review";

/** Capture only public rendering outputs, never a second implementation of sky colours.
 * @returns A test-only viewer with a matte PBR ground ruler and no production debug hook. */
function openReview() {
  const canvas = document.querySelector("canvas");
  if (!canvas) throw new Error("Missing review canvas");
  const engine = new Engine(canvas, true, { preserveDrawingBuffer: true });
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  // A failed shader otherwise leaves the scene waiting until the outer
  // browser timeout, discarding the actionable GLSL compiler diagnostics.
  const compileFailure = new Promise<never>((_, reject) => {
    engine.onEffectErrorObservable.addOnce(({ errors }) => {
      reject(new Error(errors));
    });
  });
  const ready = () => Promise.race([scene.whenReadyAsync(), compileFailure]);
  const camera = new TargetCamera("atmosphere review", new Vector3(0, 14, 0), scene);
  camera.fov = 1.03;
  camera.maxZ = 6000;
  const floor = CreateGround("visibility ruler", { width: 8000, height: 8000 }, scene);
  const finish = new PBRMaterial("grass average", scene);
  finish.albedoColor = new Color3(0.17, 0.28, 0.1);
  finish.roughness = 0.9;
  finish.metallic = 0;
  floor.material = finish;
  const gl = canvas.getContext("webgl2");
  if (!gl) throw new Error("WebGL2 required for review");
  /** @param fraction - Horizontal viewport position. @param row - Lower-origin height.
   * @returns An actual framebuffer sample, not a second colour formula. */
  const sample = (fraction: number, row = 0.5) => {
    const pixels = new Uint8Array(4);
    gl.readPixels(
      Math.floor(fraction * gl.drawingBufferWidth),
      Math.floor(row * gl.drawingBufferHeight),
      1,
      1,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      pixels,
    );
    return Array.from(pixels);
  };
  /** @returns Actual frame luminance bounds and a comparison digest of the rendered RGB. */
  const photometry = () => {
    const pixels = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
    gl.readPixels(
      0,
      0,
      gl.drawingBufferWidth,
      gl.drawingBufferHeight,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      pixels,
    );
    let sum = 0,
      peak = 0,
      signature = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const rgb = (pixels[i] ?? 0) + (pixels[i + 1] ?? 0) + (pixels[i + 2] ?? 0);
      sum += rgb;
      peak = Math.max(peak, rgb);
      signature = Math.imul(signature ^ rgb, 16777619);
    }
    return {
      mean: sum / (pixels.length * 0.75),
      peak,
      signature,
    };
  };
  let sky: ReturnType<typeof mountAtmosphere> | undefined;
  const draws: number[] = [];
  let witness: { depth: boolean; write: boolean; blend: boolean } | null = null;
  const native = gl.drawElements.bind(gl);
  gl.drawElements = (mode, count, type, offset) => {
    if (mode === gl.TRIANGLES) draws.push(count);
    if (mode === gl.TRIANGLES && count === 864) {
      // Read only the uniquely indexed LOD 1 canopy, not the matte ground
      // or either of the two diagnostic panels installed later.
      witness = {
        depth: gl.isEnabled(gl.DEPTH_TEST),
        write: Boolean(gl.getParameter(gl.DEPTH_WRITEMASK)),
        blend: gl.isEnabled(gl.BLEND),
      };
    }
    native(mode, count, type, offset);
  };
  return {
    /** @param options - Exact optical profile, observer and view; no time advances during capture.
     * @returns Readbacks of actual WebGL pixels and native resources. */
    async review(options: {
      level: 0 | 1 | 2;
      settings: Partial<Atmosphere>;
      yaw: number;
      elevation?: number;
      seed?: number;
      origin?: readonly [number, number, number];
      radius?: number;
      x?: number;
      height?: number;
      z?: number;
      fov?: number;
    }) {
      sky?.dispose();
      const {
        level,
        settings,
        yaw,
        elevation = 0.26,
        seed = 9217,
        x = 0,
        height = 14,
        z = 0,
        fov = 1.03,
      } = options;
      sky = mountAtmosphere(scene, {
        level,
        seed: parseWorldSeed(seed),
        origin: () => options.origin ?? [0, 0, 0],
        residentRadius: () => options.radius,
        settings: { daySeconds: 0, ...settings },
      });
      camera.position.set(x, height, z);
      camera.fov = fov;
      camera.setTarget(
        new Vector3(x + Math.sin(yaw), height + Math.tan(elevation), z - Math.cos(yaw)),
      );
      await ready();
      draws.length = 0;
      scene.render();
      return {
        ...photometry(),
        draws: [...draws],
        error: gl.getError(),
        pickables: scene.meshes.filter((mesh) => mesh.isPickable).length,
        lights: scene.lights.length,
        bands: sky.bands,
        density: scene.fogDensity,
        linear: scene.fogMode === Scene.FOGMODE_LINEAR,
        start: scene.fogStart,
        end: scene.fogEnd,
        sun: sky.sun.intensity,
        time: sky.frame.hour,
      };
    },
    /** @returns Fixed sky rays under physical aperture and resolution changes. */
    stellar() {
      sky?.dispose();
      sky = undefined;
      return stellarReview(scene, camera, gl, ready);
    },
    /** @returns Same local sightlines after turning both World and observer bearings. */
    compass() {
      sky?.dispose();
      sky = undefined;
      return compassReview(scene, camera, gl, ready);
    },
    /** @returns The middle 80 × 80 lower-origin green channel samples.
     * At a 0.28-radian field of view on the 440 px reference canvas, a
     * six-degree body is 164 px across. This patch excludes the soft limb. */
    lunarPatch() {
      const side = 80,
        data = new Uint8Array(side * side * 4);
      gl.readPixels(
        Math.floor((gl.drawingBufferWidth - side) / 2),
        Math.floor((gl.drawingBufferHeight - side) / 2),
        side,
        side,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        data,
      );
      if (gl.getError()) throw Error("Cannot sample lunar surface");
      return Array.from(data.filter((_, i) => i % 4 === 1));
    },
    /** @returns Atomic rejection and changed-light evidence from the same lease.
     * No scene reload or second mesh is involved in a weather edit. */
    edit() {
      if (!sky) throw new Error("Missing active sky");
      const first = sky.settings;
      let rejected = false;
      try {
        sky.edit({ latitude: 91 });
      } catch {
        rejected = sky.settings.latitude === first.latitude;
      }
      sky.edit({ hour: 0, latitude: 0, declination: 0, daySeconds: 0 });
      scene.render();
      const night = sky.sun.intensity;
      sky.edit({ hour: 12 });
      scene.render();
      return { rejected, night, noon: sky.sun.intensity, meshes: scene.meshes.length };
    },
    /** @returns Actual draw order and front surface samples with new geometry
     * streamed into a viewport that already has its sky installed. */
    async queue() {
      if (!sky) throw new Error("Missing active sky");
      sky.edit({ cover: 0, visibility: 4200 });
      // This witness uses the final LOD 1 shot looking above the horizon.
      // A matte green wall covers the left sample, a half-red glass pane
      // covers the centre and the right sample remains in clear air.
      /** @param x - Camera-relative offset. @param divisions - Distinct draw identifier.
       * @param colour - Unlit primary colour. @param alpha - Opacity of the test pane.
       * @returns A local test surface at four metres. */
      const pane = (x: number, divisions: number, colour: Color3, alpha: number) => {
        const mesh = CreateGround(
          "test panel",
          { width: 2, height: 2, subdivisions: divisions },
          scene,
        );
        mesh.parent = camera;
        mesh.position.set(x, 0, -4);
        mesh.rotation.x = Math.PI / 2;
        const material = new StandardMaterial("test finish", scene);
        material.backFaceCulling = false;
        material.disableLighting = true;
        material.fogEnabled = false;
        material.emissiveColor = colour;
        material.alpha = alpha;
        mesh.material = material;
        return mesh;
      };
      const wall = pane(-1.3, 3, Color3.Green(), 1);
      const glass = pane(0.85, 2, Color3.Red(), 0.5);
      try {
        await ready();
        draws.length = 0;
        witness = null;
        scene.render();
        return {
          draws: [...draws],
          witness,
          wall: sample(0.3),
          glass: sample(0.5),
          air: sample(0.85),
          error: gl.getError(),
        };
      } finally {
        wall.dispose(false, true);
        glass.dispose(false, true);
      }
    },
    /** @returns Observe the same XZ coordinate at different heights and after
     * turning a streamed window back into an ordinary, static survey. */
    async horizon() {
      if (!sky) throw new Error("Missing active sky");
      camera.position.set(0, 14, 0);
      camera.setTarget(new Vector3(0, 14, -1));
      const board = CreateGround("vertical ruler", { width: 12, height: 12 }, scene);
      board.position.set(0, 14, -4);
      board.rotation.x = Math.PI / 2;
      const surface = new PBRMaterial("visible ruler", scene);
      surface.backFaceCulling = false;
      surface.unlit = true;
      surface.albedoColor = Color3.Green();
      const bounds = { x: 0, z: -4, halfWidth: 2, halfDepth: 2 };
      let footprint: ResidentFootprint | undefined = bounds;
      new WindowHorizon(surface, () => footprint);
      board.material = surface;
      try {
        await ready();
        scene.render();
        const centre = sample(0.5),
          foot = sample(0.73, 0.15),
          crown = sample(0.73, 0.8),
          edge = sample(0.86);
        const fog = scene.fogColor.asArray().map((channel) => Math.round(255 * channel));
        footprint = undefined;
        scene.render();
        const restored = sample(0.86);
        footprint = bounds;
        scene.render();
        const returned = sample(0.86);

        // The same material may see a finite survey, then a signed lease
        // before its next draw. At this eye the green board is within 6 m,
        // yet the sampled texel is past the rim of a 4 m wide survey.
        const guard = { radius: 6, strength: 1, backdrop: 0.25 };
        footprint = { ...bounds, guard };
        scene.render();
        const guarded = sample(0.86);
        guard.radius = 1;
        scene.render();
        const distant = sample(0.86);
        guard.radius = 6;
        footprint = bounds;
        scene.render();
        const signed = sample(0.86);

        // The western sun is now just below the horizon in front of the
        // camera. Compare the same ray with and without the faded board.
        // A short ground mesh used to expose a bright peach stripe behind
        // the more muted fog, despite the nominal horizon colours matching.
        sky.edit({ latitude: 0, declination: 0, north: 90, hour: 18.12, cover: 0 });
        scene.render();
        const duskGround = sample(0.86, 0.47);
        board.setEnabled(false);
        floor.setEnabled(false);
        scene.render();
        const duskAir = sample(0.86, 0.47);
        const duskGlow = sample(0.5, 0.56);
        return {
          centre,
          foot,
          crown,
          edge,
          fog,
          restored,
          returned,
          guarded,
          distant,
          signed,
          duskGround,
          duskAir,
          duskGlow,
          error: gl.getError(),
        };
      } finally {
        floor.setEnabled(true);
        board.dispose(false, true);
      }
    },
    /** @returns Actual sky pixels before and after editing wind velocity.
     * Hold all other uniforms still, including the solar clock. The fixed
     * reference tier rules out pressure adaptation as a source of differences. */
    wind() {
      if (!sky) throw new Error("Missing active sky");
      camera.setTarget(new Vector3(0, 15.5, -1));
      const look = {
        hour: 12,
        daySeconds: 0,
        wind: 80,
        bearing: 75,
        cover: 0.5,
        clouds: "mixed",
        visibility: 4200,
      } as const;
      sky.reset();
      sky.edit(look);
      const capture = () => {
        scene.render();
        return photometry().signature;
      };
      const initial = capture();
      const original = engine.getDeltaTime.bind(engine);
      try {
        sky.edit({ daySeconds: 86400 });
        // Travel 1 km in 12.5 seconds. Advance only the existing observation
        // clock, then submit the final pose once with a deterministic sun.
        engine.getDeltaTime = () => 50;
        for (let i = 0; i < 250; i++) scene.onBeforeCameraRenderObservable.notifyObservers(camera);
        sky.edit({ hour: 12, daySeconds: 0 });
        const advected = capture();
        sky.edit({ wind: 0 });
        const still = capture();
        sky.edit({ wind: 107 });
        const gust = capture();
        // Restoring the same numeric settings leaves the bank in place.
        // The explicit reset should instead clear both motion integrals.
        sky.edit(look);
        const ordinary = capture();
        sky.edit({ bearing: -41, cloudScale: 917, cloudResponse: 1 });
        sky.reset();
        const restored = sky.settings;
        sky.edit(look);
        const replay = capture();
        return { initial, advected, still, gust, ordinary, restored, replay, error: gl.getError() };
      } finally {
        engine.getDeltaTime = original;
      }
    },
    /** @returns Actual frames at reproducible synthetic pacing inputs, not
     * a device throughput measurement. Hold wind, time, camera, seed and sky
     * fixed so only the workload can cause the recovered image to differ. */
    async adapt() {
      sky?.dispose();
      const lease = mountAtmosphere(scene, {
        seed: parseWorldSeed(9217),
        settings: { clouds: "cumulus", hour: 11, wind: 0, cover: 0.53, daySeconds: 0 },
      });
      sky = lease;
      camera.setTarget(new Vector3(-1, 14.9, -1));
      await ready();
      const original = engine.getDeltaTime.bind(engine);
      /** @param ms - Synthetic pacing. @param samples - Clock ticks, not browser wall time.
       * @returns A real framebuffer and installed resource counts after convergence. */
      const observe = (ms: number, samples: number) => {
        lease.edit({ daySeconds: 86400 });
        engine.getDeltaTime = () => ms;
        for (let i = 0; i < samples; i++)
          scene.onBeforeCameraRenderObservable.notifyObservers(camera);
        lease.edit({ daySeconds: 0, hour: 11 });
        draws.length = 0;
        scene.render();
        return {
          bands: lease.bands,
          signature: photometry().signature,
          draws: [...draws],
          error: gl.getError(),
        };
      };
      try {
        return { first: observe(16, 0), slow: observe(60, 65), recovered: observe(16, 1600) };
      } finally {
        engine.getDeltaTime = original;
      }
    },
    /** @returns Signed soil probes in a fresh scene on this engine. */
    soil: () => reviewSoil(engine, gl),
    /** @returns Native surface readbacks along identical eye-to-ground rays.
     * Shift the draw and camera together, undoing an equal signed origin change.
     * Lighting, physical distances, seed and weather stay fixed. */
    async finishes() {
      sky?.dispose();
      let origin: readonly [number, number, number] = [0, 0, 0];
      const lease = mountAtmosphere(scene, {
        seed: parseWorldSeed(9217),
        origin: () => origin,
        settings: { hour: 12, daySeconds: 0, cover: 0, visibility: 10000 },
      });
      sky = lease;
      const samples = [];
      const frame = new FinishFrame();
      const boards: ReturnType<typeof CreateGround>[] = [];
      const programs = new Set<number>();
      let projectedStone = 0;
      let previewStone = 0;
      floor.setEnabled(false);
      try {
        // Keep every material alive to exercise Babylon's shared shader cache.
        // Disposing each one after its draw can hide an incompatible UBO reuse.
        for (const slot of ["earth", "wood", "water", "stone", "plain", "preview"] as const) {
          const board = CreateGround(slot, { width: 8, height: 8 }, scene);
          boards.push(board);
          const m = new PBRMaterial(slot, scene);
          m.roughness = 1;
          m.metallic = 0;
          m.albedoColor = new Color3(0.25, 0.29, 0.31);
          if (slot === "stone") new StoneDetail(m, frame);
          else if (slot === "preview") new StoneDetail(m);
          else if (slot !== "plain") new SiteSurfaceDetail(m, slot, frame);
          if (slot === "water") lease.reflectWater(m);
          if (slot !== "preview") new WindowHorizon(m, () => undefined);
          board.material = m;
          try {
            await ready();
            const capture = (east: number, south: number, dx = 0, dz = 0) => {
              origin = [east + dx, 0, south + dz];
              frame.move([east + dx, south + dz]);
              board.position.set(-dx, 0, -dz);
              camera.position.set(-dx, 1, 1.25 - dz);
              camera.setTarget(board.position);
              scene.render();
              const pixels = new Uint8Array(192 * 128 * 4);
              gl.readPixels(245, 150, 192, 128, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
              return pixels;
            };
            const difference = (a: Uint8Array, b: Uint8Array) => {
              let total = 0,
                peak = 0;
              for (let i = 0; i < a.length; i++) {
                const n = Math.abs(Number(a[i]) - Number(b[i]));
                peak = Math.max(peak, n);
                total += n;
              }
              return { mean: total / (a.length * 0.75), peak };
            };
            // Distinct actual pixels, not just distinct plugin names or defines.
            const digest = capture(0, 0).reduce((n, c) => Math.imul(n ^ c, 16777619), 0);
            programs.add(digest);
            if (slot === "stone") projectedStone = digest;
            if (slot === "preview") previewStone = digest;
            if (slot === "plain" || slot === "preview") continue;
            for (const [east, south, pitch] of [
              [0, 0, 2],
              // Straddle the 2048-cell wrap with different terrestrial axes.
              [(1024 - 0.2) / 5.3, (1024 + 0.2) / 0.62, 1.5],
              [-3900011 * 4.3, 3900097 * 4.3, 4.3],
              [2199001701 * 8.25, -1299867111 * 8.25, 8.25],
            ] as const) {
              const before = capture(east, south);
              const positive = difference(before, capture(east, south, 8 * pitch));
              const negative = difference(before, capture(east, south, 0, -8 * pitch));
              const diagonal = difference(before, capture(east, south, -8 * pitch, 8 * pitch));
              const unrelated = difference(before, capture(east + 21.3, south - 3.1));
              const restored = difference(before, capture(east, south));
              samples.push({ slot, pitch, positive, negative, diagonal, unrelated, restored });
            }
          } finally {
            board.setEnabled(false);
          }
        }
        return {
          samples,
          distinct: programs.size,
          previewStone,
          projectedStone,
          error: gl.getError(),
        };
      } finally {
        for (const board of boards) board.dispose(false, true);
        floor.setEnabled(true);
      }
    },
    /** @returns Grazing water responses at identical camera rays. The dry
     * control differs only by the absence of the reflection plugin. */
    async water() {
      sky?.dispose();
      const noon = { hour: 12, daySeconds: 0, wind: 8, cover: 0, visibility: 100000 } as const;
      const lease = mountAtmosphere(scene, {
        seed: parseWorldSeed(1241),
        level: 1,
        settings: noon,
      });
      sky = lease;
      floor.setEnabled(false);
      const lake = CreateGround("open water", { width: 100, height: 100 }, scene);
      const original = engine.getDeltaTime.bind(engine);
      const fov = camera.fov;
      camera.fov = 0.49;
      const materials: PBRMaterial[] = [];
      const results = [];
      try {
        for (const water of [false, true]) {
          const m = new PBRMaterial("test water", scene);
          materials.push(m);
          m.albedoColor = new Color3(0.027, 0.2, 0.28);
          m.metallic = 0;
          m.roughness = 0.19;
          // Deliberately reverse the registration order relative to the Site
          // renderer. The horizon guard must still attenuate the final sheen.
          let distant = false;
          new WindowHorizon(m, () =>
            distant ? { x: 0, z: 0, halfWidth: 0.1, halfDepth: 0.1 } : undefined,
          );
          if (water) lease.reflectWater(m);
          lake.material = m;
          await ready();
          const read = (height = 1.8) => {
            camera.position.set(0, height, 5);
            camera.setTarget(new Vector3(0, 0, -8));
            draws.length = 0;
            scene.render();
            const pixels = new Uint8Array(144 * 32 * 4);
            gl.readPixels(278, 204, 144, 32, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
            let count = 0,
              red = 0,
              blue = 0,
              low = 255,
              high = 0,
              contrast = 0,
              digest = 0;
            for (let i = 0; i < pixels.length; i += 4) {
              const r = Number(pixels[i]),
                b = Number(pixels[i + 2]);
              count++;
              red += r;
              blue += b;
              low = Math.min(low, r);
              high = Math.max(high, r);
              // Compare horizontal neighbours at a fixed angular
              // separation, not brightness changes with distance.
              if (count % 144 > 11) contrast += Math.abs(r - Number(pixels[i - 44]));
              digest = Math.imul(digest ^ r, 16777619);
            }
            return {
              red: red / count,
              blue: blue / count,
              spread: high - low,
              contrast: contrast / (132 * 32),
              digest,
            };
          };
          lease.reset();
          const day = read(),
            steep = read(18);
          lease.edit({ wind: 0 });
          const calm = read();
          lease.edit({ wind: 34 });
          const windy = read();
          lease.edit({ hour: 5.5, wind: 8 });
          const dawn = read();
          lease.edit({ hour: 12, clouds: "storm", cover: 1 });
          const storm = read();
          lease.edit({ hour: 0, cover: 0 });
          const night = read();
          lease.reset();
          lease.edit({ daySeconds: 86400 });
          engine.getDeltaTime = () => 40;
          for (let i = 0; i < 30; i++) scene.onBeforeCameraRenderObservable.notifyObservers(camera);
          lease.edit(noon);
          const moving = read();
          lease.reset();
          const replay = read();
          distant = true;
          const hidden = read();
          results.push({
            water,
            day,
            steep,
            calm,
            windy,
            dawn,
            storm,
            night,
            moving,
            replay,
            hidden,
            draws: [...draws],
            textures: scene.textures.length,
          });
        }
        return { results, error: gl.getError() };
      } finally {
        engine.getDeltaTime = original;
        camera.fov = fov;
        lake.dispose();
        for (const m of materials) m.dispose();
        floor.setEnabled(true);
      }
    },
    /** @returns A moving column survey at a fixed hour, without relocating the
     * ground. The shape of the active cloud deck is not known to the test. */
    async beams() {
      sky?.dispose();
      let x = 0,
        z = 0;
      const scale = 410;
      const lease = mountAtmosphere(scene, {
        seed: parseWorldSeed(18617),
        level: 2,
        origin: () => [x, 0, z],
        // At the equator and equinox the 10:00 sun lies 60 degrees
        // above the eastern horizon. Make the disk clearly resolved.
        settings: {
          latitude: 0,
          declination: 0,
          hour: 10,
          daySeconds: 0,
          cover: 0.48,
          clouds: "cumulus",
          cloudScale: scale,
          cloudBase: 760,
          sunDiameter: 1.8,
          wind: 0,
          cloudResponse: 1,
        },
      });
      sky = lease;
      camera.position.set(0, 1, 0);
      await ready();
      const records = [];
      for (let i = -8; i <= 8; i++) {
        x = i * scale * 0.83;
        z = i * scale * 0.51;
        // Identify exposed and occulted positions from native pixels. Then
        // turn to inspect the same matte ground, keeping direction and origin.
        camera.setTarget(new Vector3(0.5, 1 + Math.sqrt(3) / 2, 0));
        scene.render();
        const disk = sample(0.5);
        const direct = lease.sun.intensity;
        camera.setTarget(new Vector3(0, 0, -1));
        scene.render();
        const ground = sample(0.5);
        records.push({
          x,
          z,
          disk: Number(disk[0]) + Number(disk[1]) + Number(disk[2]),
          direct,
          ground: Number(ground[0]) + Number(ground[1]) + Number(ground[2]),
        });
      }
      return { records, error: gl.getError() };
    },
    /** @returns Remaining resources after explicit lease release and then full shutdown. */
    close() {
      sky?.dispose();
      sky?.dispose();
      const result = {
        meshes: scene.meshes.length,
        lights: scene.lights.length,
        fog: scene.fogMode,
        textures: scene.textures.filter((t) => t.name === "atmosphere:lattice").length,
      };
      scene.dispose();
      engine.dispose();
      return result;
    },
  };
}

export type SkyReview = ReturnType<typeof openReview>;
declare global {
  interface Window {
    skyReview: SkyReview;
  }
}
window.skyReview = openReview();
