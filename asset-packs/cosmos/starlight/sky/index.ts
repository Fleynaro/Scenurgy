import type { GalleryBuilder, GalleryMesh, GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";
import { cosmosHash, cosmosRelief } from "../../geometry";
import type { CosmosVec3 } from "../../geometry";
import { controls } from "../controls";
import { DEG, TURN, frame, orient, rotation, stellarColour, surface } from "../light";
import type { BoundSurfaces } from "../light";

/** One angular catalogue, not a population of physical bodies at the display distance. */
const sky = controls({
  skyRadius: [
    "Projection",
    "Sky radius",
    1,
    100000,
    1,
    1,
    "display units",
    "Camera-relative shell, not the distance to any star.",
  ],
  systems: ["Catalogue", "Primary systems", 64, 16000, 1, 9500],
  binaryFraction: ["Catalogue", "Visual double fraction", 0, 1, 0.01, 0.07],
  separationDeg: [
    "Catalogue",
    "Double separation",
    0.03,
    5,
    0.01,
    0.22,
    "°",
    "Apparent angular separation of visual doubles.",
  ],
  companionRatio: ["Catalogue", "Companion flux ratio", 0.05, 1, 0.01, 0.46],
  warmFraction: ["Catalogue", "Cool population", 0, 1, 0.01, 0.38],
  coolTemperatureK: ["Catalogue", "Cool population temperature", 1800, 5500, 10, 3940, "K"],
  hotTemperatureK: ["Catalogue", "Hot population temperature", 5600, 40000, 10, 10200, "K"],
  colourSpread: ["Catalogue", "Temperature scatter", 0, 1, 0.01, 0.68],
  discFraction: ["Galactic plane", "Disc population", 0, 1, 0.01, 0.48],
  coreFraction: ["Galactic plane", "Bulge share of disc", 0, 1, 0.01, 0.21],
  coreWidthDeg: ["Galactic plane", "Bulge longitude spread", 5, 90, 1, 33, "°"],
  bandWidthDeg: ["Galactic plane", "Disc latitude spread", 1, 25, 0.1, 6.4, "°"],
  tiltDeg: ["Galactic plane", "Inclination", -90, 90, 0.1, -33, "°"],
  yawDeg: ["Galactic plane", "Position angle", -180, 180, 0.1, -159, "°"],
  warpDeg: ["Galactic plane", "Warp amplitude", 0, 12, 0.1, 3.4, "°"],
  dust: ["Interstellar medium", "Dust extinction", 0, 1, 0.01, 0.87],
  laneWidthDeg: ["Interstellar medium", "Dust lane width", 0.1, 8, 0.1, 1.3, "°"],
  patchiness: ["Interstellar medium", "Cloud structure", 0, 1, 0.01, 0.77],
  airglow: [
    "Interstellar medium",
    "Unresolved galactic light",
    0,
    1,
    0.01,
    0.47,
    undefined,
    "A transparent emission ribbon. Set zero for individual stars only.",
  ],
  exposure: ["Optics", "Exposure", -3, 3, 0.1, 0, "EV"],
  contrast: ["Optics", "Magnitude contrast", 0.2, 1.8, 0.01, 1],
  pointRadiusArcmin: [
    "Optics",
    "Faint point radius",
    1,
    12,
    0.1,
    4.8,
    "arcmin",
    "Optical blur at catalogue limit; not stellar diameters.",
  ],
  brightScale: ["Optics", "Bright point size multiplier", 1, 6, 0.1, 3.4],
});
/** Exact public input admitted by the sky editor schema. */
type Sky = ReturnType<typeof sky.admit>;

/** @param v - Seeded catalogue. @param i - Stable primary system. @param salt - Independent normal pair.
 * @returns A standard normal via Box-Muller. 1 - u is strictly positive for our [0,1) hash. */
function normal(v: Sky, i: number, salt: number): number {
  return (
    Math.sqrt(-2 * Math.log(1 - cosmosHash(v.seed, i, salt))) *
    Math.cos(TURN * cosmosHash(v.seed, i, salt + 1))
  );
}

/** @param angle - Galactic longitude, in radians. @param v - Warp in degrees.
 * @returns A periodic, smooth midplane (no UV discontinuity at a revolution). */
function plane(angle: number, v: Sky): number {
  return v.warpDeg * DEG * (0.72 * Math.sin(2 * angle) + 0.28 * Math.sin(5 * angle + 0.7));
}

/**
 * @param v - Sky photometry. @param a - Galactic longitude in radians.
 * @param b - Galactic latitude in radians, relative to the warped midplane.
 * @returns Direct transmission and unresolved cloud brightness. The central
 * lane crosses the luminous band; a second, weaker harmonic breaks symmetry.
 * Density noise samples a unit circle, so both sides of the seam use the same dust.
 */
function medium(v: Sky, a: number, b: number): readonly [number, number] {
  const width = v.bandWidthDeg * DEG;
  // No need to sample five octaves in the clear halo beyond four Gaussian sigmas.
  if (Math.abs(b) > 4 * width + 4 * v.laneWidthDeg * DEG) return [1, 0];
  const cloud =
    v.patchiness === 0
      ? 0
      : cosmosRelief([Math.cos(a), b * 1.7, Math.sin(a)], v.seed, 1, 9) * v.patchiness;
  // Slightly displaced clumps cut different pieces from the bulge and its two wings.
  const lane = (b + width * (0.11 * Math.sin(9 * a) + 0.38 * cloud)) / (v.laneWidthDeg * DEG);
  const scatter = Math.max(0.05, 1 + cloud * 2);
  const transmission = Math.exp(-3 * v.dust * Math.exp(-0.5 * lane * lane) * scatter);
  // cos(a)=1 at the nucleus. Subtracting one gives a wrap-safe angular Gaussian.
  const core = Math.exp((Math.cos(a) - 1) / (v.coreWidthDeg * DEG) ** 2);
  const light = Math.exp(-0.5 * (b / width) ** 2) * scatter * transmission * (0.32 + 0.68 * core);
  return [transmission, light];
}

/** @param v - Editor settings. @param orientation - Shared plane rotation.
 * @returns Open, feathered strip of unresolved sources. No vertex can reach
 * opacity one; poles and both caps are deliberately absent. The foreground
 * stars sit just inside the strip, avoiding coplanar depth ambiguity. */
function unresolved(v: Sky, orientation: ReturnType<typeof rotation>): GalleryMesh {
  const segments = v.lod === "near" ? 320 : v.lod === "mid" ? 160 : 80;
  const rows = segments / 5;
  const n = (segments + 1) * (rows + 1);
  const positions = new Float32Array(3 * n),
    normals = new Float32Array(3 * n),
    colors = new Float32Array(4 * n);
  const indices = new Uint32Array(6 * segments * rows);
  let cursor = 0;
  // 3.5 sigma leaves under 0.3% of the profile. Stop at 76° so even
  // the largest 12° warp cannot fold the ribbon across either pole.
  const half = Math.min(76, 3.5 * v.bandWidthDeg) * DEG;
  for (let row = 0; row <= rows; row++) {
    const b = half * ((2 * row) / rows - 1);
    for (let col = 0; col <= segments; col++) {
      const a = (TURN * (col % segments)) / segments;
      const id = row * (segments + 1) + col;
      const [x, y, z] = orient(frame(a, Math.sin(b + plane(a, v)))[0], orientation);
      const radius = 1.02 * v.skyRadius;
      positions.set([x * radius, y * radius, z * radius], id * 3);
      normals.set([-x, -y, -z], id * 3);
      const [t, brightness] = medium(v, a, b);
      // Sky background is nearly black. Modest amber extinction and a cooler
      // unobscured halo make dust observable without laying a solid dome over objects.
      const alpha = row === 0 || row === rows ? 0 : Math.min(0.35, 0.22 * brightness * v.airglow);
      colors.set([0.23, 0.16 + 0.07 * t, 0.11 + 0.24 * t, alpha], 4 * id);
      if (row < rows && col < segments) {
        const upper = id + segments + 1;
        indices.set([id, id + 1, upper, id + 1, upper + 1, upper], cursor);
        cursor += 6;
      }
    }
  }
  return {
    part: "sky.unresolved",
    material: "galactic-light",
    surfaces: [surface("sky.unresolved.band", 0, indices.length, "galactic-light")],
    unlit: true,
    background: true,
    color: [1, 1, 1],
    positions,
    normals,
    colors,
    indices,
  };
}

/** Inward point spread functions share one GPU batch and exactly one range per star.
 * The counter hash is addressed by primary number, never by the number of emitted
 * points: changing binary fraction cannot resample positions of later primaries. */
class Catalogue {
  /** Display directions scaled in local display units. */
  readonly positions: Float32Array;
  /** Inward unit normals per glyph. */
  readonly normals: Float32Array;
  /** Radially feathered linear colours. */
  readonly colors: Float32Array;
  /** CCW fans when seen from the central observer. */
  readonly indices: Uint32Array;
  /** Stable addresses in the index stream, not thousands of render nodes. */
  readonly surfaces: BoundSurfaces = [];
  /** Number of facets per point, in descending LOD order. */
  readonly sides: number;
  /** @param count - Checked total primaries + companions. @param v - Selected representation. */
  constructor(count: number, v: Sky) {
    this.sides = v.lod === "near" ? 8 : v.lod === "mid" ? 6 : 4;
    const vertices = count * (this.sides + 1);
    this.positions = new Float32Array(vertices * 3);
    this.normals = new Float32Array(vertices * 3);
    this.colors = new Float32Array(vertices * 4);
    this.indices = new Uint32Array(count * this.sides * 3);
  }
  /** @param part - Stable system/component ID. @param d - Already oriented unit direction.
   * @param radius - Display shell radius. @param spread - Angular radius in radians.
   * @param colour - Linear RGB after extinction and exposure. */
  emit(part: string, d: CosmosVec3, radius: number, spread: number, colour: CosmosVec3): void {
    const first = this.surfaces.length * (this.sides + 1),
      index = this.surfaces.length * this.sides * 3;
    const [, east, north] = frame(Math.atan2(d[2], d[0]), d[1]);
    // A tangent disc of radius D*tan(theta) subtends exactly theta at its centre.
    const size = radius * Math.tan(spread);
    const centre: CosmosVec3 = [radius * d[0], radius * d[1], radius * d[2]];
    const n: CosmosVec3 = [-d[0], -d[1], -d[2]];
    this.positions.set(centre, first * 3);
    this.normals.set(n, first * 3);
    this.colors.set([...colour, 1], first * 4);
    for (let i = 0; i < this.sides; i++) {
      const a = (i * TURN) / this.sides,
        c = Math.cos(a) * size,
        s = Math.sin(a) * size;
      const vertex = first + i + 1;
      this.positions.set(
        [
          centre[0] + east[0] * c + north[0] * s,
          centre[1] + east[1] * c + north[1] * s,
          centre[2] + east[2] * c + north[2] * s,
        ],
        3 * vertex,
      );
      this.normals.set(n, 3 * vertex);
      this.colors.set([...colour, 0], 4 * vertex);
      this.indices.set([first, vertex, first + 1 + ((i + 1) % this.sides)], index + i * 3);
    }
    this.surfaces.push(surface(part, index, this.sides * 3, "stellar-point"));
  }
}

/** @param v - Admitted recipe. @returns A deterministic subset of the common angular population.
 * Binary offsets are along great circles, not longitude offsets (which collapse at a pole). */
function buildSky(v: Sky): GalleryModel {
  const count = Math.ceil(v.systems * (v.lod === "near" ? 1 : v.lod === "mid" ? 0.5 : 0.25));
  const orientation = rotation(v.tiltDeg, v.yawDeg);
  // Count the independent binary flags first: allocate exact typed arrays, avoiding
  // transient arrays of millions of boxed numbers and an unused companion tail.
  let doubles = 0;
  for (let i = 0; i < count; i++) if (cosmosHash(v.seed, i, 1) < v.binaryFraction) doubles++;
  const data = new Catalogue(count + doubles, v);
  for (let i = 0; i < count; i++) {
    const disc = cosmosHash(v.seed, i, 2) < v.discFraction;
    const bulge = disc && cosmosHash(v.seed, i, 3) < v.coreFraction;
    const a = bulge ? normal(v, i, 4) * v.coreWidthDeg * DEG : TURN * cosmosHash(v.seed, i, 6);
    // A uniform polar cosine is essential in the halo. Using a uniform latitude
    // instead artificially crowds both poles, especially in ultra-wide shots.
    const latitude = disc
      ? plane(a, v) + normal(v, i, 7) * v.bandWidthDeg * DEG
      : Math.asin(2 * cosmosHash(v.seed, i, 9) - 1);
    // The broadest allowed Gaussian has rare samples crossing a pole.
    // Continue along the great circle rather than reflecting on the same meridian.
    const longitude = Math.cos(latitude) < 0 ? a + Math.PI : a;
    const [d, east, north] = frame(longitude, Math.sin(latitude));
    const [transmission] = medium(v, longitude, Math.asin(d[1]) - plane(longitude, v));
    const binary = cosmosHash(v.seed, i, 1) < v.binaryFraction;
    const separation = v.separationDeg * DEG,
      angle = TURN * cosmosHash(v.seed, i, 10);
    const c = Math.cos(separation),
      e = Math.cos(angle) * Math.sin(separation),
      n = Math.sin(angle) * Math.sin(separation);
    // Sample cumulative counts approx. N(<m) ~ 10^(0.6m) for a uniform local
    // population. Convert relative apparent magnitudes to flux with Pogson's
    // 0.4 exponent. The EV control affects brightness only, not positions.
    const rank = 1 - cosmosHash(v.seed, i, 11);
    const delta = -Math.log10(rank) / 0.6;
    const signal = 0.25 * 2 ** v.exposure * 10 ** (0.4 * delta * v.contrast);
    for (let k = 0; k < (binary ? 2 : 1); k++) {
      const ray: CosmosVec3 =
        k === 0
          ? d
          : [
              d[0] * c + east[0] * e + north[0] * n,
              d[1] * c + east[1] * e + north[1] * n,
              d[2] * c + east[2] * e + north[2] * n,
            ];
      const base =
        cosmosHash(v.seed, i, 12, k) < v.warmFraction ? v.coolTemperatureK : v.hotTemperatureK;
      const temperature =
        base * (1 + v.colourSpread * 0.31 * (2 * cosmosHash(v.seed, i, 13, k) - 1));
      const [r, g, b] = stellarColour(temperature);
      const received = signal * (k === 0 ? 1 : v.companionRatio) * transmission;
      // Soft compression keeps bright primaries distinct without clipping the
      // rest. Shorter wavelengths lose more flux through the interstellar lane.
      const exposed = 1 - Math.exp(-received);
      const size = ((v.pointRadiusArcmin * DEG) / 60) * (1 + (v.brightScale - 1) * exposed ** 2);
      data.emit(
        "sky.system." + String(i) + (k === 0 ? ".primary" : ".companion"),
        orient(ray, orientation),
        v.skyRadius,
        size,
        [r * exposed, g * exposed * Math.sqrt(transmission), b * exposed * transmission],
      );
    }
  }
  const points: GalleryMesh = {
    part: "sky.catalogue",
    material: "stellar-point",
    unlit: true,
    background: true,
    color: [1, 1, 1],
    positions: data.positions,
    indices: data.indices,
    normals: data.normals,
    colors: data.colors,
    surfaces: data.surfaces,
  };
  return {
    presentation: "space",
    meshes: v.airglow > 0 ? [unresolved(v, orientation), points] : [points],
    facts: {
      lod: v.lod,
      skyRadius: v.skyRadius,
      systems: v.systems,
      visibleSystems: count,
      visibleDoubles: doubles,
      points: count + doubles,
      collision: "none · distant light",
    },
  };
}

/** Camera-relative, optically open stellar background for both a card and a space scene. */
export class StarSkyBuilder implements GalleryBuilder {
  /** Persistent gallery identifier. */ readonly id = "star-sky";
  /** Inspector name. */ readonly name = "Star sky";
  /** Editor summary. */ readonly description =
    "All-sky stellar catalogue with a warped Milky Way, extinction, doubles and an open halo.";
  /** Gallery grouping. */ readonly category = "Space";
  /** Search terms. */ readonly tags = [
    "sky",
    "stars",
    "Milky Way",
    "dust",
    "binaries",
    "background",
  ];
  /** Explicit preview avoids generating a dense field while scrolling. */ readonly heavy = true;
  /** Bounded, independent catalogue and optics inputs. */ readonly fields = sky.fields;
  /** Reproducible starting points; no prior scene is needed. */
  readonly presets = [
    sky.preset("Dark Milky Way", "A tilted star river cut by a warped, dusty lane."),
    sky.preset("Binary field", "Cool and blue visual doubles with resolved separations.", {
      seed: 734,
      systems: 4000,
      binaryFraction: 0.76,
      separationDeg: 0.46,
      companionRatio: 0.82,
      discFraction: 0.18,
      tiltDeg: -22,
      airglow: 0.06,
      pointRadiusArcmin: 5.4,
      exposure: 0.6,
    }),
    sky.preset("Deep sparse", "A clear, isotropic halo with no diffuse layer.", {
      seed: 9811,
      systems: 2600,
      discFraction: 0,
      binaryFraction: 0,
      dust: 0,
      airglow: 0,
      brightScale: 4.4,
      pointRadiusArcmin: 4,
    }),
    sky.preset(
      "Galactic nucleus",
      "Face the dense bulge, cooler through an irregular foreground lane.",
      {
        seed: 840,
        systems: 15500,
        discFraction: 0.71,
        coreFraction: 0.55,
        coreWidthDeg: 19,
        bandWidthDeg: 10,
        tiltDeg: -14,
        warpDeg: 4.8,
        airglow: 0.8,
        dust: 0.94,
        patchiness: 0.96,
      },
    ),
  ];
  /** @param values - Complete controls. @returns Sparse, inward-facing emission, never terrain. */
  build(values: GalleryValues): GalleryModel {
    return buildSky(sky.admit(values));
  }
}
