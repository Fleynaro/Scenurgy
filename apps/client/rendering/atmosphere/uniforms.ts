import type { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { Vector3, Vector4 } from "@babylonjs/core/Maths/math.vector";
import type { Atmosphere, SkyFrame } from "@scenurgy/atmosphere-pack";
import type { Vec3 } from "@scenurgy/contracts";

/** Earth-independent presentation input. Bearings are measured from the local
 * north; deck offsets include the floating origin, not a chunk-relative seed. */
export interface OpticalView {
  /** Camera position including the current world origin, in metres. */
  readonly position: Vec3;
  /** Vertical angular sampling interval in radians per framebuffer pixel. */
  readonly pixel: number;
  /** Unwrapped elapsed seconds during active presentation, not solar hours. */
  readonly elapsed: number;
  /** Active noise octave count, bounded by the compiled representation. */
  readonly bands: number;
}

/** @param material - Per-lease shader, not shared with a different scene.
 * @param size - Noise texture period, in lattice cells.
 * @param phase - Stable seeded shift of the stellar pattern.
 * @returns One binding function that reuses Babylon uniform objects on every draw. */
export function opticalUniforms(material: ShaderMaterial, size: number, phase: number) {
  const molecular = new Vector3(),
    sun = new Vector3(),
    moon = new Vector3(),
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
  /** @param value - World coordinate in units of whole noise tiles.
   * @returns A positive periodic coordinate before converting to float32. */
  const repeat = (value: number) => value - Math.floor(value);

  /** @param p - Admitted projection profile. @param frame - Current illumination.
   * @param view - Actual camera measurement. */
  return (p: Atmosphere, frame: SkyFrame, view: OpticalView) => {
    molecular.set(...frame.molecular);
    sun.set(...frame.sun);
    moon.set(...frame.moon);
    beam.set(...frame.sunColour);
    horizon.set(...frame.horizon);
    rotation.set(...frame.pole, frame.angle);
    light.set(frame.daylight, frame.twilight, p.exposure, frame.aerosol);
    // The chord of half the angular diameter is 2sin(diameter/4).
    bodies.set(
      2 * Math.sin((p.sunDiameter * degree) / 4),
      2 * Math.sin((p.moonDiameter * degree) / 4),
      frame.illuminated,
      p.stars,
    );
    const wind = (p.north + p.bearing) * degree;
    const wx = Math.sin(wind),
      wz = -Math.cos(wind);
    streak.set(wx, wz, view.bands);
    const [x, y, z] = view.position;
    const distance = p.wind * view.elapsed;
    const period = size * p.cloudScale;
    low.set(
      repeat((x - wx * distance) / period),
      repeat((z - wz * distance) / period),
      p.cloudBase - y,
      p.cloudScale,
    );
    // High ice layer: greater velocity and different principal axes. Use
    // double precision to apply the same anisotropy as the directional path.
    const highScale = p.cloudScale * 1.7;
    high.set(
      repeat(((x * wx + z * wz - 1.6 * distance) * 0.56) / (size * highScale)),
      repeat(((-x * wz + z * wx) * 1.85) / (size * highScale)),
      p.cloudBase + 5300 - y,
      highScale,
    );
    weather.set(
      p.cover,
      p.clouds === "cirrus" ? 0 : 1,
      p.clouds === "cirrus" ? 1 : p.clouds === "mixed" ? 0.46 : 0,
      p.clouds === "storm" ? 1 : 0,
    );
    detail.set(p.clouds === "stratus" ? 1 : 0, p.visibility, view.pixel, phase);
  };
}
