import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { ImageProcessingConfiguration as Tone } from "@babylonjs/core/Materials/imageProcessingConfiguration";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Scene } from "@babylonjs/core/scene";
import type { FrameData } from "../../generation/gateway";
import type { surfaces } from "../../generation/materials";
import { practicalDarkness, streetPracticalLights } from "../../generation/street-lighting";
import type { WindowLease } from "../../generation/residency";
import type { sampling } from "../../gallery/rendering/quality";
import { skyCycle } from "../../gallery/rendering/sky-cycle";
import type { createStage } from "../../gallery/rendering/stage";
import { shadowEdge, skyDarkness, type LightingOptions } from "./lighting";

type Stage = ReturnType<typeof createStage>;
type Quality = ReturnType<typeof sampling>;
type Surfaces = ReturnType<typeof surfaces>;
type Sky = FrameData["sky"];
type Stars = { sky: Sky; meshes: Mesh[] };

/** One bounded scene rig shared by Drive and City. Decisions about the hour
 * are taken by the world worker; exposure is not a substitute for changing it. */
export function driveLightRig(scene: Scene, stage: Stage) {
  const practicals = streetPracticalLights(scene, 0);
  let active: Stars | undefined;
  let pending: Stars | undefined;
  let phase = 0;

  function discard(band: Stars | undefined) {
    for (const mesh of band?.meshes ?? []) mesh.dispose();
  }
  function cancel() {
    discard(pending);
    pending = undefined;
  }

  function prepare(sky: Sky, create: Surfaces) {
    if (active?.sky === sky || pending?.sky === sky) {
      if (active?.sky === sky) cancel();
      return;
    }
    cancel();
    const next: Stars = { sky, meshes: [] };
    try {
      for (const part of sky?.stars ?? []) {
        const mesh = create(part);
        next.meshes.push(mesh);
        mesh.isPickable = false;
        mesh.infiniteDistance = true;
        mesh.applyFog = false;
        mesh.setEnabled(false);
      }
      pending = next;
    } catch (cause) {
      discard(next);
      throw cause;
    }
  }

  function configure(sky: Sky, q: Quality, options: LightingOptions) {
    phase = skyDarkness(sky?.intensity);
    const caps = scene.getEngine().getCaps();
    const atmosphere = sky && options.clouds ? { phase, visibility: 1400 } : undefined;
    stage.environment(
      false,
      {
        profile: sky ? "landscape" : "interior",
        floor: "none",
        sky: atmosphere ? "day" : "none",
        ...(atmosphere && { atmosphere }),
      },
      {
        ...q,
        shadow: shadowEdge(options.shadows, q.shadow, Math.min(caps.maxRenderTextureSize, caps.maxTextureSize)),
      },
    );

    // The budget is two environmental sources plus two nearby real street lamps.
    // Far-away bulbs and windows keep their own emissive surfaces.
    stage.rim.setEnabled(false);
    const daylight = sky?.intensity ?? 1;
    stage.light(sky ? "day" : "studio", sky ? 0.46 + 0.54 * daylight : 1);
    if (sky) {
      const cycle = skyCycle(phase);
      // A below-horizon sun must not light the underside of the whole city.
      // Keep the native solar azimuth in daytime, then blend to the cooler,
      // above-horizon lunar source through civil twilight.
      const weight = Math.min(1, Math.max(0, (phase - 0.55) / 0.38));
      stage.key.direction
        .set(
          -sky.sun.x * (1 - weight) + cycle.direction.x * weight,
          -Math.max(0.04, sky.sun.y) * (1 - weight) + cycle.direction.y * weight,
          -sky.sun.z * (1 - weight) + cycle.direction.z * weight,
        )
        .normalize();
      stage.key.diffuse.copyFrom(cycle.tint);
      stage.fill.diffuse.copyFrom(cycle.fill);
      // Set absolute coefficients so disabling clouds changes the sky shell,
      // not the brightness of a vehicle or building.
      stage.key.intensity = 2.5 * cycle.lightScale * (0.46 + 0.54 * daylight);
      stage.fill.intensity = 0.75 * (0.32 + 0.68 * cycle.bounce);
      scene.environmentIntensity = 0.95 * (0.2 + 0.8 * cycle.bounce) * options.fill;
      scene.clearColor = new Color4(...sky.color, 1);
      scene.fogMode = options.haze > 0 ? Scene.FOGMODE_EXP2 : Scene.FOGMODE_NONE;
      scene.fogColor = Color3.FromArray(sky.color);
      scene.fogDensity = options.haze / 1220;
    }
    stage.key.intensity *= options.sun;
    stage.fill.intensity *= options.fill;
    stage.key.shadowEnabled = options.shadows !== "off" && stage.key.intensity > 0;
    const processing = scene.imageProcessingConfiguration;
    processing.toneMappingEnabled = options.tone !== "off";
    processing.toneMappingType =
      options.tone === "aces" ? Tone.TONEMAPPING_ACES
      : options.tone === "neutral" ? Tone.TONEMAPPING_KHR_PBR_NEUTRAL
      : Tone.TONEMAPPING_STANDARD;
    processing.exposure = 2 ** options.exposure;
    processing.contrast = options.contrast;
  }

  return {
    darkness: () => phase,
    prepare,
    cancel,
    configure,
    publish(next: FrameData, lease: WindowLease, q: Quality, options: LightingOptions) {
      if (active?.sky !== next.sky) {
        // prepareSky populates this band while the old window is still visible.
        // Do not allocate celestial meshes during the scene commit.
        const admitted = pending?.sky === next.sky ? pending : undefined;
        discard(active);
        if (!admitted) discard(pending);
        active = admitted;
        pending = undefined;
        for (const mesh of active?.meshes ?? []) mesh.setEnabled(true);
        configure(next.sky, q, options);
      }
      practicals.read(next.instances, lease.origin, practicalDarkness(phase));
    },
    follow: practicals.follow,
    record(canvas: HTMLCanvasElement, options: LightingOptions) {
      canvas.dataset.lightingTone = options.tone;
      canvas.dataset.shadowSize = String(stage.key.shadowEnabled ? stage.shadows.mapSize : 0);
      canvas.dataset.skyDarkness = phase.toFixed(3);
    },
  };
}
