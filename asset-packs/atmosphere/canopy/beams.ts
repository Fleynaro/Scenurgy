import type { Vec3 } from "@scenurgy/contracts";
import { cloudLayers } from "../sky/layers";
import { degree } from "../sky/orbit";
import type { Atmosphere } from "../sky/parameters";
import { directOpacity, ramp } from "../sky/transport";
import type { Canopy } from "./index";

/** Only this borrowed lattice must survive geometry upload. */
type Lattice = Pick<Canopy, "noise" | "size">;

/** Borrowed advection frame, shared with the angular canopy shader. */
export interface DeckFrame {
  /** East component of the unit wind vector. */
  readonly windX: number;
  /** South component of the unit wind vector. */
  readonly windZ: number;
  /** Cirrus correlation length, in metres per unwarped cell. */
  readonly iceScale: number;
  /** Phase of the water sheet in complete periods at the observer's easting. */
  readonly waterU: number;
  /** Phase of the water sheet in complete periods at the observer's southing. */
  readonly waterV: number;
  /** Along-wind high sheet phase, after stretch. */
  readonly iceU: number;
  /** Cross-wind high sheet phase, after stretch. */
  readonly iceV: number;
}

/** @param map - The canopy's original RGBA8 power-of-two lattice; never a GPU readback.
 * @param x - Continuous horizontal cell, centre of cell zero at zero.
 * @param z - Continuous vertical cell, centre of cell zero at zero.
 * @param channel - 0 is the cubic value field; 1 and 2 are linear warp offsets.
 * @returns A signed, zero-centred value. Index masking wraps negative neighbours
 * and the final row/column exactly as the native repeating texture does. */
function texel(map: Lattice, x: number, z: number, channel: 0 | 1 | 2): number {
  const { noise, size } = map,
    mask = size - 1;
  const i = Math.floor(x),
    j = Math.floor(z);
  let u = x - i,
    v = z - j;
  if (!channel) {
    u *= u * (3 - 2 * u);
    v *= v * (3 - 2 * v);
  }
  const left = (i & mask) * 4 + channel,
    right = ((i + 1) & mask) * 4 + channel;
  const top = (j & mask) * size * 4,
    bottom = ((j + 1) & mask) * size * 4;
  const a = Number(noise[top + left]),
    b = Number(noise[top + right]);
  const c = Number(noise[bottom + left]),
    d = Number(noise[bottom + right]);
  return ((a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v) / 255 - 0.5;
}

/** @param map - Existing seeded noise and dimensions.
 * @param frame - Already advected lattice origin used by the optical draw.
 * @param p - Validated presentation profile.
 * @param ray - Current direction toward the actual emitter, not the camera sight line.
 * @param ice - Whether to use the higher wind-aligned layer.
 * @returns A filtered local loading between zero and one, in the same units
 * as the area-mean loading used in sky transport. */
function column(map: Lattice, frame: DeckFrame, p: Atmosphere, ray: Vec3, ice: boolean): number {
  const scale = ice ? frame.iceScale : p.cloudScale;
  const height = p.cloudBase + (ice ? cloudLayers.iceOffset : 0);
  // Project onto the reference terrain datum under the observer, not the eye.
  // Flying above a solid deck should not brighten the wet ground below.
  const range = height / (scale * ray[1]);
  const dx = range * ray[0],
    dz = range * ray[2];
  let x = ice
    ? map.size * frame.iceU + cloudLayers.along * (dx * frame.windX + dz * frame.windZ)
    : map.size * frame.waterU + dx;
  let z = ice
    ? map.size * frame.iceV + cloudLayers.across * (dz * frame.windX - dx * frame.windZ)
    : map.size * frame.waterV + dz;
  // A half-texel offset converts the two plain normalized texture samples
  // in radiance.ts to this function's cell-centred coordinate convention.
  const width = ice ? cloudLayers.iceWarp : cloudLayers.waterWarp;
  const warpX = texel(map, x - 0.5, z - 0.5, 1);
  const warpZ = texel(map, x - 0.5, z - 0.5, 2);
  x += width * warpX;
  z += width * warpZ;
  // Keep only the three largest structures even on desktop. Smaller wisps
  // decorate the disk but must not flicker the whole scene when LOD changes.
  let amount = 0,
    weight = cloudLayers.amplitude;
  for (let i = 0; i < 3; i++) {
    amount += weight * texel(map, x, z, 0);
    const old = x;
    x = 2 * x - z + cloudLayers.stepU * map.size;
    z = old + 2 * z + cloudLayers.stepV * map.size;
    weight *= cloudLayers.persistence;
  }
  const flat = p.clouds === "stratus";
  const cutoff = 0.34 - 0.73 * p.cover + (ice ? 0.045 : flat ? -0.075 : 0);
  const spread = ice ? 0.13 : flat ? 0.21 : 0.078;
  const density = ramp(cutoff - spread, cutoff + spread, amount);
  const resolved = (density + (1 - density) * ramp(0.92, 1, p.cover)) * ramp(0, 0.08, p.cover);
  // The horizontal footprint of a fixed angle grows as 1/sin²(altitude).
  // Low-angle or very distant formations cannot be resolved over a finite
  // patch. Blend to the area mean between 1/4 and 1 whole cell per 2° cone.
  const span = (range * (2 * degree)) / ray[1];
  const mean = p.cover * p.cover;
  return mean + (resolved - mean) * (1 - ramp(0.25, 1, span));
}

/** @param map - Existing canopy, including its retained noise.
 * @param frame - Signed origin and cumulative wind phases.
 * @param p - Weather and optional local response weight.
 * @param ray - Solar or lunar direction toward the source.
 * @param power - Corresponding area-averaged direct intensity.
 * @returns Near-field direct power. This is one lighting estimate per scene,
 * not an extra shadow map or a visibility claim for individual surfaces.
 * Inactive, below-horizon, clear and solid profiles do not read the lattice. */
export function directBeam(
  map: Lattice,
  frame: DeckFrame,
  p: Atmosphere,
  ray: Vec3,
  power: number,
): number {
  if (!power || !p.cloudResponse || !p.cover || p.cover === 1 || ray[1] <= 0.038) return power;
  const ice = p.clouds === "cirrus";
  let local = column(map, frame, p, ray, ice);
  if (p.clouds === "mixed") {
    // A mixed bank's thin veil influences, but cannot dominate, a water deck.
    const fraction = cloudLayers.iceOpacity * cloudLayers.mixedIce;
    local += fraction * (column(map, frame, p, ray, true) - local);
  }
  const mean = p.cover * p.cover;
  const opacity = directOpacity(p.clouds);
  const response = p.cloudResponse * ramp(0.038, 0.18, ray[1]);
  // Undo the existing mean attenuation, then interpolate power, not sRGB.
  // Opacity is below one even in a storm; the denominator is at least 0.02.
  return power * (1 + (response * opacity * (mean - local)) / (1 - opacity * mean));
}
