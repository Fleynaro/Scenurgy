import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Scene } from "@babylonjs/core/scene";
import { CanopyBuilder, daylight, directBeam, observerVisibility } from "@scenurgy/atmosphere-pack";
import type { Atmosphere, SkyFrame } from "@scenurgy/atmosphere-pack";
import type { Vec3, WorldSeed } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { WaterLight, WaterReflection } from "./water";
import { SolarLight } from "./solar-light";
import { CloudBudget } from "./budget";
import { opticalUniforms } from "./uniforms";

/** Deliberately independent of any terrain or settlement entity type. */
export interface AtmosphereOptions {
  /** Canonical seed for the angular noise field, never drawn per tile. */
  readonly seed: WorldSeed;
  /** Optional film and environment controls. */
  readonly settings?: Partial<Atmosphere>;
  /** Explicit reference quality; otherwise choose once from the canvas. */
  readonly level?: 0 | 1 | 2;
  /** @returns Signed origin offset in metres for floating-origin flight. */
  readonly origin?: () => Vec3;
  /** @returns Optional resident horizontal visibility radius, not a weather change.
   * A finite moving window can fade to sky without hiding overhead clouds. */
  readonly residentRadius?: () => number | undefined;
  /** Optional bounds for an already supported directional shadow pass. */
  readonly shadow?: { readonly center: Vector3; readonly span: number };
  /** @param phase - One lifecycle operation, not a per-frame span. */
  readonly observe?: (
    phase: "renderer.atmosphere.mount" | "renderer.atmosphere.edit",
  ) => Pick<OperationObservation, "finish">;
}

/** The viewer owns this lease. Closing its scene also closes the lease. */
export interface AtmosphereLease {
  /** Directional source, usable by the caller's own shadow generator. */
  readonly sun: DirectionalLight;
  /** Immutable active projection settings, with the current local hour. */
  readonly settings: Atmosphere;
  /** Actual installed visual tier. */
  readonly level: number;
  /** Current cloud work including the last, possibly fading, octave. */
  readonly bands: number;
  /** Live snapshot, for bounded UI sampling rather than a React update per frame. */
  readonly frame: SkyFrame;
  /** @param changes - Sparse atomic overrides. Invalid edits preserve the previous field. */
  edit(changes: Partial<Atmosphere>): void;
  /** @param material - Uncompiled water finish belonging to this scene. */
  reflectWater(material: PBRMaterial): void;
  /** Restore the mounted profile and clock, including both cloud offsets. */
  reset(): void;
  /** Release resources, camera observer and projection; idempotent. */
  dispose(): void;
}

/** @param options - Optional host telemetry. @param phase - Operation name.
 * @returns Failure-isolated terminal observer for this edit or installation. */
function observation(
  options: AtmosphereOptions,
  phase: Parameters<NonNullable<AtmosphereOptions["observe"]>>[0],
) {
  let span: Pick<OperationObservation, "finish"> | undefined;
  try {
    span = options.observe?.(phase);
  } catch {
    /* The visual path is independent of the exporter. */
  }
  /** @param outcome - Terminal status. @param level - Installed quality. */
  return (outcome: "ok" | "error", level: number) => {
    try {
      span?.finish(outcome, "Daylight", {
        "scenurgy.atmosphere.level": level,
        "scenurgy.atmosphere.version": daylight.version,
      });
    } catch {
      /* A broken exporter must not orphan GPU resources. */
    }
  };
}

/**
 * @param scene - Right-handed Babylon viewport whose lights and fog this projection supplies.
 * @param options - Seed, visual policy, optional debugging and shadow ownership.
 * @returns One draw, one tiny mipmapped pattern, three lights and an editable clock.
 * No per-tile allocation or World mutation; no second requestAnimationFrame loop.
 */
export function mountAtmosphere(scene: Scene, options: AtmosphereOptions): AtmosphereLease {
  const engine = scene.getEngine();
  const width = engine.getRenderWidth();
  const level = options.level ?? (width <= 600 ? 2 : width < 1100 ? 1 : 0);
  const finish = observation(options, "renderer.atmosphere.mount");
  const release: (() => void)[] = [];
  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    // Reverse construction: detach observers before touching their dependencies.
    for (const free of release.reverse()) free();
    release.length = 0;
  };
  try {
    if (scene.isDisposed || !scene.useRightHandedSystem || engine.useReverseDepthBuffer)
      throw new Error("Sky requires a live right-handed standard-depth viewport");
    // Hold the admitted snapshot, not the caller's mutable options object.
    const installed = daylight.prepare(options.settings);
    let field = installed;
    let frame = field.sample(0);
    const asset = new CanopyBuilder().build(options.seed, level);
    // Only the borrowed noise needs to stay readable for the light probe,
    // not the original CPU normals or screen mesh descriptor.
    const lattice = { noise: asset.noise, size: asset.size };
    const texture = RawTexture.CreateRGBATexture(
      asset.noise,
      asset.size,
      asset.size,
      scene,
      true,
      false,
      RawTexture.TRILINEAR_SAMPLINGMODE,
    );
    release.push(() => {
      texture.dispose();
    });
    texture.name = "atmosphere:lattice";
    texture.wrapU = texture.wrapV = RawTexture.WRAP_ADDRESSMODE;
    const material = new ShaderMaterial("optical canopy", scene, asset.shader, {
      attributes: ["position"],
      uniforms: ["view", "projection"],
      samplers: ["lattice"],
      // Babylon sorts opaque geometry by material id. A sky allocated before
      // the terrain would shade the entire screen, even behind solid ground.
      // Select the subsequent cutout queue without actually discarding pixels:
      // early depth rejection stays possible, blending stays off, and glass,
      // sprites and particles still render over the already-lit background.
      needAlphaTesting: true,
    });
    release.push(() => {
      material.dispose();
    });
    material.backFaceCulling = false;
    material.disableDepthWrite = true;
    material.fogEnabled = false;
    material.setTexture("lattice", texture);
    const budget = new CloudBudget(asset.octaves, options.level === undefined);
    const uniforms = opticalUniforms(material, asset.size, asset.noise[0] ?? 0);
    let water: WaterLight | undefined;
    const mesh = new Mesh("atmosphere:sky", scene);
    release.push(() => {
      mesh.dispose();
    });
    const data = new VertexData();
    data.positions = asset.geometry.positions;
    data.indices = asset.geometry.indices;
    data.applyToMesh(mesh);
    mesh.material = material;
    mesh.applyFog = false;
    mesh.isPickable = false;
    mesh.alwaysSelectAsActiveMesh = true;
    const sun = new SolarLight("solar beam", Vector3.Down(), scene);
    release.push(() => {
      sun.dispose();
    });
    const moon = new DirectionalLight("moonlight", Vector3.Down(), scene);
    release.push(() => {
      moon.dispose();
    });
    moon.diffuse = new Color3(0.49, 0.64, 1);
    const ambient = new HemisphericLight("skylight", Vector3.Up(), scene);
    release.push(() => {
      ambient.dispose();
    });
    ambient.groundColor = new Color3(0.43, 0.39, 0.33);
    const old = {
      fogMode: scene.fogMode,
      start: scene.fogStart,
      end: scene.fogEnd,
      fogColor: scene.fogColor,
      density: scene.fogDensity,
      clear: scene.clearColor,
    };
    release.push(() => {
      if (scene.isDisposed) return;
      scene.fogMode = old.fogMode;
      scene.fogStart = old.start;
      scene.fogEnd = old.end;
      scene.fogDensity = old.density;
      scene.fogColor = old.fogColor;
      scene.clearColor = old.clear;
    });
    scene.fogMode = Scene.FOGMODE_EXP;
    scene.fogColor = new Color3();
    scene.clearColor = new Color4(0, 0, 0, 1);
    // The solar clock can be scrubbed independently of wind displacement.
    let solarSeconds = 0;
    const tint = new Color3();
    /** @param tick - Whether this is a real frame or a synchronous settings edit. */
    function update(tick: boolean): void {
      if (disposed) return;
      const p = field.parameters;
      let stepSeconds = 0;
      if (tick && p.daySeconds > 0) {
        // A sleeping, hidden or detached tab must not apply an unbounded jump.
        const milliseconds = engine.getDeltaTime();
        budget.sample(milliseconds);
        stepSeconds = Number.isFinite(milliseconds)
          ? Math.min(0.1, Math.max(0, milliseconds * 0.001))
          : 0;
        solarSeconds += stepSeconds;
        frame = field.sample(solarSeconds);
      }
      const camera = scene.activeCamera;
      const eye = camera?.globalPosition;
      const origin = options.origin?.();
      const altitude = (eye?.y ?? 0) + (origin?.[1] ?? 0);
      const visibility = observerVisibility(p, altitude);
      const deck = uniforms.apply(p, frame, {
        visibility,
        position: [
          (eye?.x ?? 0) + (origin?.[0] ?? 0),
          altitude,
          (eye?.z ?? 0) + (origin?.[2] ?? 0),
        ],
        stepSeconds,
        bands: budget.bands,
        pixel: (camera?.fov ?? 0.8) / Math.max(1, engine.getRenderHeight()),
      });
      water?.project(p, frame, origin, stepSeconds, deck.windX, deck.windZ);
      // Babylon light directions point from emitter to scene, the inverse
      // of the angular vectors used by reflection, highlights and disk masks.
      sun.direction.set(-frame.sun[0], -frame.sun[1], -frame.sun[2]);
      sun.diffuse.set(...frame.sunColour);
      // Consume the actual advected phases, never a second wind clock.
      sun.intensity = directBeam(lattice, deck, p, frame.sun, frame.sunPower);
      moon.direction.set(-frame.moon[0], -frame.moon[1], -frame.moon[2]);
      moon.intensity = directBeam(lattice, deck, p, frame.moon, frame.moonPower);
      ambient.diffuse.set(...frame.skyColour);
      ambient.intensity = frame.skyPower;
      tint.set(...frame.horizon).toGammaSpaceToRef(scene.fogColor);
      scene.clearColor.set(scene.fogColor.r, scene.fogColor.g, scene.fogColor.b, 1);
      // The PBR fog include converts its exponential blend to linear space;
      // compensate the default gamma=2.2 to preserve the requested range.
      // Inside a cloud, the same local extinction must reach the sky
      // uniform and every physical PBR finish without editing World weather.
      scene.fogDensity = (frame.extinction / 2.2) * (p.visibility / visibility);
      const radius = options.residentRadius?.();
      const height = Math.max(0, altitude);
      const sight =
        radius !== undefined && Number.isFinite(radius) && radius > 0
          ? Math.hypot(radius, height)
          : Infinity;
      // A streaming boundary is not atmospheric extinction. Attenuating
      // exponentially from the eye erased even the ground directly beneath
      // a high camera. Keep near detail intact, fading only the outer ring.
      if (radius !== undefined && sight < visibility) {
        scene.fogMode = Scene.FOGMODE_LINEAR;
        scene.fogStart = Math.hypot(0.62 * radius, height);
        scene.fogEnd = sight;
      } else {
        scene.fogMode = Scene.FOGMODE_EXP;
      }
      if (options.shadow) sun.project(options.shadow, tick ? stepSeconds : undefined);
    }
    update(false);
    // The flight controller may rebase the camera in onBeforeRender.
    // Observe the final camera matrices, not a mix of two adjacent origins.
    const paint = scene.onBeforeCameraRenderObservable.add(() => {
      update(true);
    });
    const end = scene.onDisposeObservable.addOnce(dispose);
    release.push(() => {
      scene.onBeforeCameraRenderObservable.remove(paint);
      scene.onDisposeObservable.remove(end);
    });
    /** @param changes - Ordinary input preserves advection even if the user
     * manually restores every original setting.
     * @param rewind - Only an explicit reset restarts both cloud layers. */
    function revise(changes: Partial<Atmosphere>, rewind = false): void {
      if (disposed) throw new Error("Sky already retired");
      const edited = observation(options, "renderer.atmosphere.edit");
      try {
        if (rewind) {
          field = installed;
          uniforms.rewind();
          water?.rewind();
        } else {
          field = daylight.prepare({ ...field.parameters, hour: frame.hour, ...changes });
        }
        solarSeconds = 0;
        frame = field.sample(0);
        update(false);
        edited("ok", level);
      } catch (error) {
        edited("error", level);
        throw error;
      }
    }
    finish("ok", level);
    return {
      level,
      sun,
      dispose,
      get bands() {
        return budget.bands;
      },
      get settings() {
        return { ...field.parameters, hour: frame.hour };
      },
      get frame() {
        return frame;
      },
      edit(changes) {
        revise(changes);
      },
      reflectWater(finish) {
        if (disposed || finish.getScene() !== scene)
          throw new Error("Expected live, scene-owned water");
        if (!water) {
          water = new WaterLight(lattice.size);
          water.project(field.parameters, frame, options.origin?.(), 0, 0, 0);
        }
        new WaterReflection(finish, water, texture);
      },
      reset() {
        revise({}, true);
      },
    };
  } catch (error) {
    dispose();
    finish("error", level);
    throw error;
  }
}
