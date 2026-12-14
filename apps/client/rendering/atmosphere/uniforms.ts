import type { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { Vector3, Vector4 } from "@babylonjs/core/Maths/math.vector";
import type { Atmosphere, SkyFrame } from "@scenurgy/atmosphere-pack";
import type { Vec3 } from "@scenurgy/contracts";
import { cloudLayers } from "@scenurgy/atmosphere-pack";
import { cloudMotion } from "./advection";

/** Earth-independent presentation input. Bearings are measured from the local
 * north; deck offsets include the floating origin, not a chunk-relative seed. */
export interface OpticalView {
  /** Camera position including the current world origin, in metres. */
  readonly position: Vec3;
  /** Local two-percent contrast distance, including any cloud crossing. */
  readonly visibility: number;
  /** Vertical angular sampling interval in radians per framebuffer pixel. */
  readonly pixel: number;
  /** Active seconds since the last frame, zero on an edit. */
  readonly stepSeconds: number;
  /** Active noise octave count, bounded by the compiled representation. */
  readonly bands: number;
}

/** @param material - Per-lease shader, not shared with a different scene.
 * @param size - Noise texture period, in lattice cells.
 * @param phase - Stable seeded shift of the stellar pattern.
 * @returns A per-lease binding that reuses Babylon uniform objects on every draw. */
export function opticalUniforms(material: ShaderMaterial, size: number, phase: number) {
  const molecular = new Vector3(),
    sun = new Vector3(),
    moon = new Vector3(),
    lunarPole = new Vector3(),
    beam = new Vector3(),
    horizon = new Vector3(),
    rotation = new Vector4(),
    light = new Vector4(),
    bodies = new Vector4(),
    low = new Vector4(),
    high = new Vector4(),
    weather = new Vector4(),
    detail = new Vector4(),
    streak = new Vector3();
  material
    .setVector3("molecular", molecular)
    .setVector3("sunDir", sun)
    .setVector3("moonDir", moon)
    .setVector3("lunarPole", lunarPole)
    .setVector3("beam", beam)
    .setVector3("horizon", horizon)
    .setVector4("sidereal", rotation)
    .setVector4("light", light)
    .setVector4("bodies", bodies)
    .setVector4("lowDeck", low)
    .setVector4("highDeck", high)
    .setVector4("weather", weather)
    .setVector4("detail", detail)
    .setVector3("streak", streak);
  const degree = Math.PI / 180;
  let motion = cloudMotion(size);

  /** @param p - Admitted projection profile. @param frame - Current illumination.
   * @param view - Actual camera measurement.
   * @returns Borrowed projection for this frame, including integrated wind. */
  const apply = (p: Atmosphere, frame: SkyFrame, view: OpticalView) => {
    molecular.set(...frame.molecular);
    sun.set(...frame.sun);
    moon.set(...frame.moon);
    lunarPole.set(...frame.lunarPole);
    beam.set(...frame.sunColour);
    horizon.set(...frame.horizon);
    // The pole is due north in local coordinates, so its east component
    // is zero. Use that slot for the bearing itself: extracting longitude
    // from a World-space pole would become singular at either geographic pole.
    rotation.set(p.north * degree, frame.pole[1], -Math.cos(p.latitude * degree), frame.angle);
    light.set(frame.daylight, frame.twilight, p.exposure, frame.aerosol);
    // The chord of half the angular diameter is 2sin(diameter/4).
    bodies.set(
      2 * Math.sin((p.sunDiameter * degree) / 4),
      2 * Math.sin((p.moonDiameter * degree) / 4),
      frame.illuminated,
      p.stars,
    );
    const deck = motion(p, view.position, view.stepSeconds);
    streak.set(deck.windX, deck.windZ, view.bands);
    const height = p.cloudBase - view.position[1];
    low.set(deck.waterU, deck.waterV, height, p.cloudScale);
    high.set(deck.iceU, deck.iceV, height + cloudLayers.iceOffset, deck.iceScale);
    weather.set(
      p.cover,
      p.clouds === "cirrus" ? 0 : 1,
      p.clouds === "cirrus" ? 1 : p.clouds === "mixed" ? cloudLayers.mixedIce : 0,
      p.clouds === "storm" ? 1 : 0,
    );
    detail.set(p.clouds === "stratus" ? 1 : 0, view.visibility, view.pixel, phase);
    return deck;
  };
  return {
    apply,
    // An intentional reset starts from the seed's absolute lattice, even
    // after anchoring scale changes around a distant observer. Discard the
    // tiny CPU integrator only; all GPU resources remain live.
    rewind() {
      motion = cloudMotion(size);
    },
  };
}
