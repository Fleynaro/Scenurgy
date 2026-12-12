import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { cosmosHash } from "../../geometry";
import { stellarColour, TURN } from "../light";
import type { StellarRecipe } from "./index";

/** A complete, worker-owned sRGB albedo atlas and its local UV chart. */
type PhotosphericMap = NonNullable<GalleryMesh["surfaceMap"]>;

/** @param k - Local colour temperature. @param filter - Normalised amber imaging response.
 * @returns The intrinsic relative spectrum or an explicitly chosen artistic solar filter.
 * Narrow-band photographs are often mapped to amber; 0.195/0.008 are the chosen
 * linear green/blue weights, not the spectral response of a particular instrument. */
export function tint(k: number, filter: number) {
  const [r, g, b] = stellarColour(k);
  return [r + (1 - r) * filter, g * (1 - 0.805 * filter), b * (1 - 0.992 * filter)] as const;
}

/** @param t - Fraction inside one cell. @returns Zero-slope cubic blend at both endpoints. */
function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

/** @param seed - Independent octave address. @param x - Sample coordinates in
 * lattice units. @param y - North coordinate. @param z - Third coordinate.
 * @returns Smooth scalar in [-1,1], evaluated in 3D so neither a derivative
 * discontinuity at the prime meridian nor texture pinching at the poles is baked in. */
function field(seed: number, x: number, y: number, z: number): number {
  const i = Math.floor(x),
    j = Math.floor(y),
    k = Math.floor(z);
  const u = smooth(x - i),
    v = smooth(y - j),
    w = smooth(z - k);
  const a = (1 - u) * cosmosHash(seed, i, j, k) + u * cosmosHash(seed, i + 1, j, k);
  const b = (1 - u) * cosmosHash(seed, i, j + 1, k) + u * cosmosHash(seed, i + 1, j + 1, k);
  const c = (1 - u) * cosmosHash(seed, i, j, k + 1) + u * cosmosHash(seed, i + 1, j, k + 1);
  const d = (1 - u) * cosmosHash(seed, i, j + 1, k + 1) + u * cosmosHash(seed, i + 1, j + 1, k + 1);
  return 2 * ((1 - w) * ((1 - v) * a + v * b) + w * ((1 - v) * c + v * d)) - 1;
}

/**
 * @param seed - Stable address for granule centres. @param x - Warped solar
 * coordinates in cells. @param y - North coordinate. @param z - Third coordinate.
 * @returns Relative log radiance. One jittered feature per lattice cube creates
 * hot rising centres and thin, dark downflow lanes where the nearest two squared
 * distances nearly agree. We need only two minima; no per-texel arrays, sorting
 * or square roots. Skip candidate centres whose bounding box cannot contribute.
 */
function granule(seed: number, x: number, y: number, z: number): number {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    iz = Math.floor(z);
  let first = Infinity,
    second = Infinity;
  // The centre stays in [1/8,7/8], avoiding coincident adjacent hot cores.
  // Ten independently addressed hash bits per coordinate give subpixel jitter.
  const jitter = 0.75 / 1024;
  for (let k = iz - 1; k <= iz + 1; k++) {
    const dz = k + 0.125 - z;
    for (let j = iy - 1; j <= iy + 1; j++) {
      const dy = j + 0.125 - y;
      const minZ = Math.max(dz, -dz - 0.75, 0),
        minY = Math.max(dy, -dy - 0.75, 0);
      if (minY * minY + minZ * minZ >= second) continue;
      for (let i = ix - 1; i <= ix + 1; i++) {
        const h = cosmosHash(seed, i, j, k) * 0x100000000;
        const px = i + 0.125 - x + jitter * (h & 1023);
        const py = dy + jitter * ((h >>> 10) & 1023);
        const pz = dz + jitter * ((h >>> 20) & 1023);
        const d = px * px + py * py + pz * pz;
        if (d < first) {
          second = first;
          first = d;
        } else if (d < second) second = d;
      }
    }
  }
  // Softly bounded lane width, then a broad core gradient. Limit the response
  // away from boundaries so a jittered gap never becomes a bright pinhole.
  const interior = smooth(Math.min(1, (second - first) * 6));
  return 0.74 * (interior - 0.7) + 0.96 * (0.26 - first);
}

/** @param a - One of the scalar kernel fields. @param i - NW sample in the
 * duplicated-seam grid. @param stride - Kernel row length. @param u - East blend.
 * @param v - South blend. @returns A continuous scalar, not interpolated final RGB. */
function bilinear(a: Float32Array, i: number, stride: number, u: number, v: number): number {
  return (
    (1 - v) * ((1 - u) * (a[i] ?? 0) + u * (a[i + 1] ?? 0)) +
    v * ((1 - u) * (a[i + stride] ?? 0) + u * (a[i + stride + 1] ?? 0))
  );
}

/** Unit exposure shoulder sampled through eight e-folds. Past this point
 * 1-exp(-8) already rounds to 255. Keeping the two transfer curves in one table
 * avoids millions of exp/pow calls without ever averaging in gamma space. */
const shoulder = Uint8Array.from({ length: 32768 }, (_, i) => {
  const linear = 1 - Math.exp(-i / 4096);
  const srgb = linear <= 0.0031308 ? 12.92 * linear : 1.055 * linear ** (1 / 2.4) - 0.055;
  return Math.round(255 * srgb);
});

/** @param stimulus - Nonnegative linear radiance times exposure. @returns One opaque sRGB channel. */
function encode(stimulus: number): number {
  return shoulder[Math.min(32767, Math.round(stimulus * 4096))] ?? 255;
}

/**
 * @param v - Admitted physical and observational settings.
 * @param segments - Longitude count of the requested low-cost geometry.
 * @param uv - The kernel's seam-split north-to-south equirectangular chart.
 * @param activity - Spot cooling, before the director's spot temperature ratio.
 * @param magnetic - Magnetic field strength in the same grid.
 * @returns One opaque colour texture, never an added draw or a second diffuse
 * modulation. Work scales with this LOD's atlas only, not full-resolution geometry.
 */
export function bakeConvection(
  v: StellarRecipe,
  segments: number,
  uv: Float32Array,
  activity: Float32Array,
  magnetic: Float32Array,
): PhotosphericMap {
  const width = v.lod === "near" ? 1024 : v.lod === "mid" ? 512 : 256;
  const height = width / 2;
  const rgba = new Uint8Array(width * height * 4);
  const stride = segments + 1,
    rows = segments / 2;
  const cos = new Float64Array(width),
    sin = new Float64Array(width);
  for (let i = 0; i < width; i++) {
    const longitude = (TURN * (i + 0.5)) / width;
    cos[i] = Math.cos(longitude);
    sin[i] = Math.sin(longitude);
  }
  // Cache the three-sample Planck result by local temperature factor. The
  // minimum 0.35 spot ratio times 0.75 polar ratio remains above 0.25.
  const palette = Array.from({ length: 769 }, (_, i) =>
    tint((v.effectiveTemperatureK * (256 + i)) / 1024, v.solarFilter),
  );
  const scale = v.granulationScale;
  const superScale = scale / 6;
  const exposure = 2 ** v.exposure;
  // Suppress frequencies that would alias at LOD transitions. The centres
  // remain in the same place; only contrast rolls off below two texels/cell.
  const bandwidth = Math.min(1, width / (TURN * scale * 2));
  const fineGain = bandwidth * bandwidth;
  const seed = v.seed;
  for (let j = 0; j < height; j++) {
    // A pole is a single point even though each meridian owns a UV there.
    // Collapse the endpoint texel rows so clamp-V filtering always agrees.
    const polar = j === 0 ? 0 : j === height - 1 ? 1 : (j + 0.5) / height;
    const y = Math.cos(Math.PI * polar),
      radius = polar === 0 || polar === 1 ? 0 : Math.sin(Math.PI * polar);
    const row = Math.min(rows - 1, Math.floor(polar * rows));
    const south = polar * rows - row;
    const gravity = 1 - v.gravityDarkening * (1 - y * y);
    for (let i = 0; i < width; i++) {
      const gx = (segments * (i + 0.5)) / width,
        col = Math.floor(gx),
        east = gx - col;
      const index = row * stride + col;
      const spot = bilinear(activity, index, stride, east, south);
      const flux = bilinear(magnetic, index, stride, east, south);
      const x = radius * (cos[i] ?? 0),
        z = radius * (sin[i] ?? 0);
      // Two slower currents advect cell locations tangentially. Distinct
      // lattice offsets avoid a single diagonal shear or repeated UV tiles.
      const a = field(seed ^ 0x7127, x * superScale, y * superScale, z * superScale);
      const b = field(seed ^ 0x3297, x * scale * 0.43, y * scale * 0.43, z * scale * 0.43);
      const u = x * scale + 0.68 * a,
        vn = y * scale + 0.48 * b,
        w = z * scale + 0.36 * (b - a);
      const cell = v.granulation > 0 ? granule(seed ^ 0x7513, u, vn, w) : 0;
      const fine = field(seed ^ 0x5e71, 1.87 * u, 1.87 * vn, 1.87 * w);
      // Irregular umbrae, a filamentary penumbra and intermittent faculae
      // share the magnetic map used for semantic hits. Suppress fine cells
      // inside cool umbrae instead of placing a noise decal over dark cores.
      const localSpot = Math.min(
        1,
        spot * (1 + v.magneticComplexity * (0.36 * b + 0.23 * fine * fineGain)),
      );
      // Umbrae stay compact and cool. Smooth the transition at the
      // observed core threshold rather than blurring the whole active belt.
      const thermal =
        gravity * (1 - (1 - v.spotTemperatureRatio) * smooth(Math.min(1, localSpot / 0.88)));
      const active = Math.min(1, flux * 3.7) * (1 - localSpot);
      const ridge = Math.max(0, 1 - 4 * Math.abs(b + fine * 0.28));
      // Narrow bright plages surround spots; a quiet region has no
      // imported speckle even when the observer requests strong faculae.
      const belt = spot * (1 + v.magneticComplexity * (0.86 * b + 0.52 * fine * fineGain));
      const cover = smooth(Math.min(1, Math.max(0, 3 * a + 1.3 * b + 0.4)));
      const plage =
        (0.24 + 0.76 * cover) *
        smooth(Math.min(1, Math.max(0, (belt - 0.065) * 5))) *
        (1 - smooth(Math.min(1, Math.max(0, (belt - 0.32) * 3))));
      const facula =
        v.faculaBrightness *
        (active * (0.66 + v.magneticComplexity * (ridge * 2.8 + fine)) +
          plage * v.magneticComplexity * (1.9 + 2.6 * ridge + fine));
      const convection =
        v.granulation * (1 - localSpot) * (0.52 * b + bandwidth * cell + fineGain * 0.64 * fine);
      // Local brightness is proportional to T⁴. Passband and exposure are
      // optical choices only; neither writes back into stellar luminosity.
      const power =
        thermal ** 4 * exposure * Math.exp(1.24 * v.supergranulation * a + convection + facula);
      const spectrum = palette[Math.round(thermal * 1024) - 256] ?? [1, 1, 1];
      const boost = power ** (0.64 * v.solarFilter);
      const out = 4 * (j * width + i);
      rgba[out] = encode(1.9 * spectrum[0] * power);
      rgba[out + 1] = encode(1.55 * spectrum[1] * power * boost);
      rgba[out + 2] = encode(1.65 * spectrum[2] * power * boost * boost);
      rgba[out + 3] = 255;
    }
  }
  return { width, height, rgba, uv };
}
