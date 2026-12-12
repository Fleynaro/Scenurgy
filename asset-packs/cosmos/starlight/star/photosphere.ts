import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { cosmosRelief, createCosmosStarSurface } from "../../geometry";
import type { CosmosVec3 } from "../../geometry";
import { orient, stellarColour, surface } from "../light";
import type { BoundSurfaces, rotation } from "../light";
import type { StellarRecipe } from "./index";

/** @param p - Position or unit normal on the unflattened sphere. @param axis - Tilt/yaw.
 * @param v - Spin shape. @param normal - Use inverse transpose and renormalize for normals.
 * @returns A point or unit normal in the same tilted ellipsoid frame as the magnetic field. */
export function reshape(
  [x, y, z]: CosmosVec3,
  axis: ReturnType<typeof rotation>,
  v: StellarRecipe,
  normal = false,
): CosmosVec3 {
  const b = 1 - v.flattening;
  if (!normal) return orient([x, y * b, z], axis);
  const q = y / b,
    inv = 1 / Math.hypot(x, q, z);
  return orient([x * inv, q * inv, z * inv], axis);
}

/** @param k - Local colour temperature. @param filter - Normalised amber imaging response.
 * @returns The intrinsic relative spectrum or an explicitly chosen artistic solar filter.
 * Narrow-band photographs are often mapped to amber; 0.195/0.008 are the chosen
 * linear green/blue weights, not the spectral response of a particular instrument. */
export function tint(k: number, filter: number): CosmosVec3 {
  const [r, g, b] = stellarColour(k);
  return [r + (1 - r) * filter, g * (1 - 0.805 * filter), b * (1 - 0.992 * filter)];
}

/**
 * @param segments - Effective longitude count at this LOD, divisible by two.
 * @param step - Sample every first/second/fourth ring and longitude.
 * @param triangle - Consumer of nondegenerate, outward CCW triangles in the decimated mesh.
 * Each UV pole has a duplicate for every longitude. Drop its zero-area half-quad;
 * do not ask a geometric epsilon to distinguish tiny valid near-pole triangles.
 */
function sphereTriangles(
  segments: number,
  step: number,
  triangle: (a: number, b: number, c: number) => void,
): void {
  const s = segments / step,
    rows = s / 2;
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < s; x++) {
      const a = y * (s + 1) + x,
        b = a + s + 1;
      if (y > 0) triangle(a, a + 1, b);
      if (y < rows - 1) triangle(a + 1, b + 1, b);
    }
}

/**
 * @param v - Admitted optical controls. @param segments - Requested sphere resolution.
 * @param base - Transformed, unscaled displacement, normal and colour streams.
 * @param solid - Radius of optically thick material. @returns A compact translucent
 * draw of concentric emission layers. This approximates reduced optical depth at
 * the limb from every direction without assuming a fixed camera in object space.
 */
function atmosphere(
  v: StellarRecipe,
  segments: number,
  base: { positions: Float32Array; normals: Float32Array; colors: Float32Array },
  solid: number,
): GalleryMesh | undefined {
  const surfaces: BoundSurfaces = [];
  const layers: { radius: number; alpha: number; step: number; part: string; slot: string }[] = [];
  const edge = v.lod === "near" ? 5 : v.lod === "mid" ? 3 : 2;
  const halo = v.lod === "near" ? 8 : v.lod === "mid" ? 5 : 3;
  // Step sizes must divide both dimensions exactly. Retain a minimum of
  // 32 meridians where available, so coarser shells cannot cut through the limb.
  const limbStep = segments >= 64 && segments % 4 === 0 ? 2 : 1;
  const haloStep = segments >= 128 && segments % 8 === 0 ? 4 : limbStep;
  if (v.limbDarkening > 0) {
    for (let i = 1; i <= edge; i++) {
      const u = i / edge;
      // Evenly integrate the visible annulus. Normalising optical depth by
      // the number of shells avoids a jump in opacity when changing LOD.
      layers.push({
        radius: solid + (1 - solid) * u,
        alpha: 1 - Math.exp(-(1.4 - 0.84 * u) / edge),
        step: limbStep,
        part: "star.limb.layer." + String(i),
        slot: "plasma-limb",
      });
    }
  }
  if (v.coronaBrightness > 0)
    for (let i = 1; i <= halo; i++) {
      const u = i / halo;
      // Quadratic spacing resolves the inner glow. Corona lies outside the
      // reference radius and fades rapidly rather than expanding the opaque star.
      layers.push({
        radius: 1 + v.coronaExtent * u * u,
        alpha: 1 - Math.exp((-v.coronaBrightness * 0.74 * Math.exp(-3.5 * u) * (1.05 - u)) / halo),
        step: haloStep,
        part: "star.corona.layer." + String(i),
        slot: "plasma-corona",
      });
    }
  if (layers.length === 0) return undefined;
  let vertices = 0,
    triangles = 0;
  for (const { step } of layers) {
    const s = segments / step;
    vertices += (s + 1) * (s / 2 + 1);
    triangles += s * (s - 2);
  }
  const positions = new Float32Array(vertices * 3),
    normals = new Float32Array(vertices * 3),
    colors = new Float32Array(vertices * 4);
  const indices = new Uint32Array(triangles * 3);
  let cursor = 0,
    vertex = 0;
  for (const layer of layers) {
    const offset = vertex,
      start = cursor;
    for (let y = 0; y <= segments / 2; y += layer.step)
      for (let x = 0; x <= segments; x += layer.step) {
        const source = y * (segments + 1) + x;
        // Sample a continuous wind field at the underlying surface direction.
        // The same radial warp at every depth keeps the nested halo ordered,
        // while avoiding concentric rings that read like opaque nested shells.
        const corona = layer.slot === "plasma-corona";
        const wind = corona
          ? cosmosRelief(
              [
                base.positions[3 * source] ?? 0,
                base.positions[3 * source + 1] ?? 0,
                base.positions[3 * source + 2] ?? 0,
              ],
              v.seed ^ 0x43a7,
              1,
              11,
            )
          : 0;
        const radius = corona
          ? 1 + (layer.radius - 1) * Math.max(0.14, Math.min(1, 0.68 + 0.86 * wind))
          : layer.radius;
        for (let k = 0; k < 3; k++) {
          positions[3 * vertex + k] = (base.positions[3 * source + k] ?? 0) * radius;
          normals[3 * vertex + k] = base.normals[3 * source + k] ?? 0;
          // The outer emission follows a redder passband than the
          // photosphere only when a false-colour observation is requested.
          const response = corona && k > 0 ? 1 - 0.92 * v.solarFilter : 1;
          colors[4 * vertex + k] = (base.colors[4 * source + k] ?? 0) * response;
        }
        colors[4 * vertex + 3] = layer.alpha * Math.max(0.1, 1 + 1.8 * wind);
        vertex++;
      }
    sphereTriangles(segments, layer.step, (a, b, c) => {
      indices[cursor++] = a + offset;
      indices[cursor++] = b + offset;
      indices[cursor++] = c + offset;
    });
    surfaces.push(surface(layer.part, start, cursor - start, layer.slot));
  }
  return {
    part: "star.atmosphere",
    material: "translucent-plasma",
    surfaces,
    positions,
    normals,
    colors,
    indices,
    unlit: true,
    color: [1, 1, 1],
  };
}

/**
 * @param v - Admitted shape, temperature and activity controls. @param axis - Shared spin frame.
 * @returns The emitting photosphere and optional atmosphere, the measured
 * active fraction of emitted triangles and the opaque radius for loop roots.
 */
export function photosphere(v: StellarRecipe, axis: ReturnType<typeof rotation>) {
  const lod = v.lod === "near" ? 0 : v.lod === "mid" ? 1 : 2;
  const segments = v.segments / 2 ** lod;
  const mesh = createCosmosStarSurface({
    segments: v.segments,
    lod,
    seed: v.seed,
    granulation: v.granulation,
    spotCoverage: v.spotCoverage,
    magneticComplexity: v.magneticComplexity,
  });
  const { positions, normals, temperatureFactor, magneticMask } = mesh;
  const colors = new Float32Array(4 * temperatureFactor.length);
  const activity = new Float32Array(temperatureFactor.length);
  const exposure = 2 ** v.exposure;
  for (let i = 0; i < temperatureFactor.length; i++) {
    const j = i * 3;
    const p: CosmosVec3 = [positions[j] ?? 0, positions[j + 1] ?? 0, positions[j + 2] ?? 0];
    const inv = 1 / Math.hypot(...p);
    const d: CosmosVec3 = [p[0] * inv, p[1] * inv, p[2] * inv];
    // Temperature deficits in the kernel are 0.42 times a magnetic strength
    // up to 0.70. Calibrate the darkest possible umbra to the selected ratio.
    // Suppress tiny granulation residuals when there is no magnetic region.
    const spot =
      v.spotCoverage === 0
        ? 0
        : Math.min(1, Math.max(0, (1 - (temperatureFactor[i] ?? 1)) / 0.294));
    activity[i] = spot;
    const field = magneticMask[i] ?? 0;
    const pole = 1 - v.gravityDarkening * (1 - d[1] * d[1]);
    const thermal = pole * (1 - (1 - v.spotTemperatureRatio) * spot);
    // Two independent, direction-space fields keep convection continuous at
    // the meridian and both poles. Large cells live at one sixth the frequency.
    const cell = cosmosRelief(d, v.seed ^ 0x1231, v.granulation, v.granulationScale);
    const large = cosmosRelief(d, v.seed ^ 0x7127, v.supergranulation, v.granulationScale / 6);
    const facula = field * (1 - spot) * v.faculaBrightness;
    // Local intensity is proportional to T^4 before exposure. Exponential
    // rolloff preserves both dark umbrae and hot facular detail at high EV.
    const power = thermal ** 4 * exposure * Math.exp(3.6 * cell + 1.75 * large + 3.1 * facula);
    const [r, g, b] = tint(v.effectiveTemperatureK * thermal, v.solarFilter);
    // Exposure shoulder compresses red first in narrow-band images:
    // unusually hot cells move through gold to near-white rather than clipping.
    const boost = power ** (0.64 * v.solarFilter);
    colors.set(
      [
        1 - Math.exp(-1.9 * r * power),
        1 - Math.exp(-1.55 * g * power * boost),
        1 - Math.exp(-1.65 * b * power * boost * boost),
        1,
      ],
      i * 4,
    );
    positions.set(reshape(p, axis, v), j);
    normals.set(
      reshape([normals[j] ?? 0, normals[j + 1] ?? 0, normals[j + 2] ?? 0], axis, v, true),
      j,
    );
  }
  // Partition faces, not vertices. A triangle has exactly one optical owner
  // even across smoothly interpolated magnetic borders, and the batch stays compact.
  const quiet: number[] = [],
    faculae: number[] = [],
    penumbra: number[] = [],
    umbra: number[] = [];
  sphereTriangles(segments, 1, (a, b, c) => {
    const spot = ((activity[a] ?? 0) + (activity[b] ?? 0) + (activity[c] ?? 0)) / 3;
    const magnetic = ((magneticMask[a] ?? 0) + (magneticMask[b] ?? 0) + (magneticMask[c] ?? 0)) / 3;
    // Visual classification thresholds in the normalized scalar maps; no
    // facular hits when the corresponding channel is disabled.
    const region =
      spot > 0.55
        ? umbra
        : spot > 0.19
          ? penumbra
          : magnetic > 0.085 && v.faculaBrightness > 0
            ? faculae
            : quiet;
    region.push(a, b, c);
  });
  const surfaces: BoundSurfaces = [];
  const indices = new Uint32Array(segments * (segments - 2) * 3);
  let index = 0;
  for (const [name, stream] of [
    ["quiet", quiet],
    ["faculae", faculae],
    ["penumbra", penumbra],
    ["umbra", umbra],
  ] as const) {
    if (stream.length === 0) continue;
    surfaces.push(surface("star.photosphere." + name, index, stream.length, "plasma-" + name));
    indices.set(stream, index);
    index += stream.length;
  }
  // The maximum optical annulus is deliberately only 3.5% of a display
  // radius. The outer limb is always at radius one, independent of LOD.
  const solidRadius = 1 - 0.035 * v.limbDarkening;
  const optical = atmosphere(v, segments, { positions, normals, colors }, solidRadius);
  for (let i = 0; i < positions.length; i++) positions[i] = (positions[i] ?? 0) * solidRadius;
  const meshes: GalleryMesh[] = [
    {
      part: "star.photosphere",
      material: "stellar-plasma",
      positions,
      normals,
      colors,
      indices,
      surfaces,
      unlit: true,
      color: [1, 1, 1],
    },
  ];
  if (optical) meshes.push(optical);
  return { meshes, regions: 1 - quiet.length / indices.length, solidRadius };
}
