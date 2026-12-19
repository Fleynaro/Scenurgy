import type {
  GalleryMesh,
  GalleryStage,
  GallerySurfaceMap,
  GalleryTextureQuality,
} from "@scenurgy/asset-sdk";
import type { GeometryBatch } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { centre, defaults, molten, noise, type Finish, type TerrainParams } from "./profile";

/** Smooth lattice noise on a torus. Wrapping the lattice, not the sample,
 * keeps the values and their derivatives continuous under GPU mip filtering.
 * @param seed - A private channel of the terrain seed.
 * @param u - Lateral chart coordinate in tiles; negative and >1 values wrap.
 * @param v - Downstream coordinate in tiles.
 * @param size - Integer power-of-two repeat count.
 * @returns A tileable −1…1 signal. */
function field(seed: number, u: number, v: number, size: number) {
  const a = u * size,
    b = v * size,
    i = Math.floor(a),
    j = Math.floor(b);
  const smooth = (x: number) => x * x * (3 - 2 * x);
  const x = smooth(a - i),
    y = smooth(b - j),
    m = size - 1;
  const row = (k: number) =>
    noise(seed, i & m, k & m) * (1 - x) + noise(seed, (i + 1) & m, k & m) * x;
  return row(j) * (1 - y) + row(j + 1) * y;
}
/** @returns The saturating [0,1] transfer for a scalar optical channel. */
const unit = (v: number) => Math.max(0, Math.min(1, v));

/** One shared flow map per build. RGB describes hot/cooling material;
 * A is linear incandescence, never transparency, glow or irradiance.
 * @param p - Upstream pigment, heat and flow controls.
 * @param tier - Independent of tessellation. The smallest sampler is still
 * needed at Eco so hardened rafts and molten seams remain distinguishable.
 * @returns One RGBA8 tile per request. U wraps by the SDK default, V by flag. */
function current(p: TerrainParams, tier: GalleryTextureQuality) {
  const n = { eco: 64, standard: 128, hd: 512, ultra: 1024 }[tier];
  const rgba = new Uint8Array(n * n * 4),
    seed = p.rockSeed;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = x / n,
        v = y / n,
        k = (n * y + x) * 4;
      // Stretch the advection field along the river, shearing the islands of
      // cooling stock with smaller side eddies. Frequencies remain integral:
      // pitch changes the number of metres per tile, not the chart seam.
      const drift = field(seed + 2, u, v, 4);
      const a = u + 0.038 * drift + 0.011 * field(seed + 7, u, v, 16);
      const b = v + 0.028 * field(seed + 35, u, v, 8);
      const slow = field(seed + 13, a, b, 8);
      const fold = field(seed + 51, a, b, 32);
      const ripple = field(seed + 79, a, b, n >= 128 ? 64 : 16);
      // HD resolves additional 128/256-cell filaments. Only Ultra has
      // two source samples per 512-cell grain; never upscale a weaker tile.
      const fine =
        n >= 512 ? 0.11 * field(seed + 17, a, b, 128) + 0.04 * field(seed + 9, a, b, 256) : 0;
      const grain = n >= 1024 ? 0.035 * field(seed + 73, a, b, 512) : 0;
      const lobe = slow * 0.34 + fold * 0.46 + ripple * 0.2 + fine + grain;
      // Bright filaments pass through the chilled plates instead of merely
      // drawing an orange diffuse film. The field stays detailed when unlit.
      const fissure = unit(1 - 9 * Math.abs(fold + 0.32 * ripple + fine + 0.21 * slow));
      const hot = unit(0.56 + lobe * 0.94 + drift * 0.18 + fissure * 0.4 - p.crust * 0.64);
      // These are artistic pigment ramps, not a temperature calibration.
      // Dark raft → red exposed seam → yellow-white high heat. The steeper
      // blue-channel exponent reserves white for the hottest small cores.
      const mix = unit((hot - 0.16) * 4.8);
      rgba[k] = 42 + mix * 193 + hot * 19;
      rgba[k + 1] = 21 + mix * 28 + hot * hot * 183;
      rgba[k + 2] = 16 + hot ** 4 * 118;
      rgba[k + 3] = 255 * hot ** 2.2;
    }
  return { width: n, height: n, rgba, repeatV: true, emissionMask: true } as const;
}

/** Produce one metre-space chart across the whole river, independent of
 * material boundaries, tessellation and world origin. At a vertical fall
 * the Y contribution follows the descending path instead of smearing it.
 * @param b - Untransformed, right-handed facets.
 * @param p - Shared river controls.
 * @param across - Rotate the chart down the tributary walls.
 * @returns Two UV floats per vertex; the chart is shared by every part. */
function chart(b: GeometryBatch, p: TerrainParams, across: boolean) {
  const out = new Float32Array((b.positions.length / 3) * 2);
  for (let i = 0, j = 0; i < b.positions.length; i += 3, j += 2) {
    const x = b.positions[i] ?? NaN,
      y = b.positions[i + 1] ?? NaN,
      z = b.positions[i + 2] ?? NaN;
    // Use projected path length: add upstream elevation or downstream
    // descent to |Z|. Horizontal run + drop is a stable approximation at
    // a steep cascade, and never ties texture phase to an LOD's edge count.
    const station = z - (z < -100 ? y + p.lavaDrop : Math.min(0, y + p.lavaDrop));
    // A low-frequency continuous displacement de-correlates successive
    // repeats; identical seam positions still yield bit-identical UVs.
    const cross =
      x -
      centre(z, p) +
      Math.sin(z * 0.42) * 0.32 +
      Math.cos(z * 0.085) * 1.52 +
      Math.cos(x * 0.14 + z * 0.065) * 1.4;
    // The 2.1:1 aspect elongates the lobes with the current. A 0.44
    // station shear across the stream avoids aligned rows of hot spots.
    out[j] = (across ? z : cross) / p.pitch;
    out[j + 1] =
      (across
        ? -Math.abs(x - 36) - y
        : station + Math.sin(cross * 0.23 + z * 0.11) * 2.75 + cross * 0.44) /
      (p.pitch * 2.1);
  }
  return out;
}

/** Pigment of cooled lava, separate from the incandescence chart.
 * Crucially these dark lines are fractures *in the stock*, not shadows
 * from the cliff, the station walls or any other environment geometry.
 * @param p - Shared source seed and intensity of natural erosion.
 * @param tier - Physical source resolution. Eco carries no second map.
 * @returns A per-request wrapped RGB tile with opaque alpha, if warranted. */
function igneous(p: TerrainParams, tier: GalleryTextureQuality) {
  const n = { eco: 0, standard: 64, hd: 128, ultra: 256 }[tier];
  if (!n) return;
  const rgba = new Uint8Array(n * n * 4),
    seed = p.rockSeed + 303;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = x / n,
        v = y / n,
        k = (y * n + x) * 4;
      // Distort the veins by a broad folding field. The two ridged terms
      // produce seams at several scales, not a regular grid of tile joints.
      const mass = field(seed, u, v, 4);
      const a = u + 0.035 * field(seed + 5, u, v, 8);
      const b = v + 0.17 * mass;
      const flank = field(seed + 13, a, b, 8);
      const grit = field(seed + 8, a, b, 32);
      const ash = n >= 128 ? field(seed + 17, u, v, 64) : 0;
      const grains = n >= 256 ? field(seed + 19, u, v, 128) : 0;
      const fracture = unit(1 - 10 * Math.abs(flank + 0.1 * grit));
      const granular = 0.34 * mass + 0.4 * grit + 0.22 * ash + 0.17 * grains;
      const weight = unit(0.725 + granular * 0.76 - 0.52 * p.erosion * fracture);
      const stone = 52 + 201 * weight;
      rgba[k] = stone;
      rgba[k + 1] = stone * (0.97 - 0.028 * mass);
      rgba[k + 2] = stone * (0.95 - 0.045 * mass);
      rgba[k + 3] = 255;
    }
  return { width: n, height: n, rgba, repeatV: true } as const;
}

/** @param b - Hard, already split triangle corners.
 * @param p - Physical deposit scale and descent, independent of quality.
 * @returns Oblique metric projection for upright banks, with a separate
 * unwrapped chart for the basalt tongue over the falls. Using |X−36|
 * across that crown folds the UVs back over themselves at the divide. */
function basaltChart(b: GeometryBatch, p: TerrainParams) {
  const uv = new Float32Array((b.positions.length / 3) * 2);
  const pitch = p.veinPitch;
  for (const surface of b.surfaces) {
    // The tongue's side walls use a separate, triplanar slag finish. Its
    // dry cap spans both sides of the river axis and turns over the
    // waterfall lip, so unwrap it once from west to east. Each cross
    // section has one station, even if individual rocks vary in height.
    const crown = surface.slot === "gorge.tongue.island.basalt";
    const end = surface.firstIndex + surface.indexCount;
    for (let n = surface.firstIndex; n < end; n++) {
      const v = b.indices[n] ?? NaN;
      const i = 3 * v,
        j = 2 * v;
      const x = b.positions[i] ?? NaN,
        y = b.positions[i + 1] ?? NaN,
        z = b.positions[i + 2] ?? NaN;
      if (crown) {
        // 74% of the drop is taken back by the exposed divide. The
        // remainder contributes to surface run over the four-metre lip.
        const slope = 0.26 * p.falls;
        const station = z + unit((z - 96) / 4) * (Math.hypot(4, slope) - 4);
        uv[j] = (0.96 * x + 0.28 * station) / pitch;
        uv[j + 1] = (0.96 * station - 0.28 * x) / pitch;
      } else {
        uv[j] = (Math.abs(x - 36) + y * 0.9 + 0.19 * z + 0.33 * Math.cos(z * 0.44)) / pitch;
        uv[j + 1] = (z - x * 0.17 - y * 0.08 + 0.53 * Math.sin(x * 0.3)) / pitch;
      }
    }
  }
  return uv;
}

type Layer = Pick<
  GalleryMesh,
  "color" | "stock" | "stockStrength" | "roughness" | "metallic" | "emission" | "surfaceMap"
>;
/** Surface stock is independent of the loaded shape. Live source intensity
 * comes from pigment and a physically separate, bounded practical light rig.
 * @param p - Admitted surface controls in survey coordinates.
 * @param quality - Source sampling tier, independent of the contact mesh.
 * @returns A per-build material closure. Never cache transferred pixel data. */
export function finishTerrain(p: TerrainParams, quality: GalleryTextureQuality) {
  const tile = current(p, quality);
  const rock = igneous(p, quality);
  return (b: GeometryBatch, f: Finish): Layer => {
    if (molten(f)) {
      const map: GallerySurfaceMap = { ...tile, uv: chart(b, p, f === "spill") };
      return {
        color: [1, 0.39, 0.065],
        roughness: 0.74,
        metallic: 0,
        emission: p.flowHeat * 4.75,
        surfaceMap: map,
      };
    }
    const scale = f === "ash" ? 1.22 : f === "slag" ? 0.82 : 1.14;
    const ch = (n: number) => unit((((p.basaltColor >> n) & 255) * scale) / 255);
    const color: Vec3 = [ch(16), ch(8), ch(0)];
    // Coarser scoria keeps the shared metric stock; ash and basalt
    // have a dedicated, non-emissive chart. Never silently layer an
    // architectural treatment over this geological pigment.
    if (rock && f !== "slag")
      return {
        color,
        roughness: f === "ash" ? 0.93 : 0.77,
        metallic: 0,
        surfaceMap: { ...rock, uv: basaltChart(b, p) },
      };
    // Shared physical stone stock supplies metre-space pigment, normals
    // and roughness on HD/Ultra. Never tile an architectural panel here.
    return {
      color,
      roughness: f === "slag" ? 0.62 : 0.88,
      metallic: 0,
      stock: "stone",
      stockStrength: 0.98,
    };
  };
}

/** @param values - Same channel depth/ambient controls as the built mesh.
 * @returns A regular Gallery landscape treatment. Lamps are real stage
 * lights, so another object over the stream can receive their contribution. */
export function terrainStage(values: Partial<TerrainParams> = {}): GalleryStage {
  const p = { ...defaults, ...values };
  return {
    profile: "landscape",
    sky: "day",
    floor: "none",
    intensity: 1.1,
    atmosphere: { phase: 0.648, visibility: p.visibility },
    camera: [21, 10, 72, 36, -5, -7, 0.91],
    // Approximate a long warm source with two finite, inverse-square
    // practicals. Offset towards opposite banks, three metres above the
    // molten bed. Zero heat extinguishes both lights and the pixel mask.
    lights: [-14, 41].map((z) => ({
      at: [centre(z, p) + (z < 0 ? -9 : 12), 3 - p.lavaDrop, z],
      color: 0xff6c25,
      range: 56,
      intensity: 6200 * p.flowHeat,
    })),
  };
}
