import { parseLocalId } from "@scenurgy/contracts";
import type { GeometryBatch, SurfaceRange, PreparedAsset } from "@scenurgy/asset-sdk";
import type { TreeDetail, TreeSpecies } from "../canopy-form";
import { stockRadius } from "../canopy-form";
import { growth } from "./controls";
import { prepareTree } from "./stock";
import { treeCutoff } from "./atlas";
import type { TreeAtlas } from "./atlas";

/** Independent display edition for new signed visits. These are fixed
 * parameter sets for the three climate outputs that the existing worker can
 * transport. The tree generator itself does not read species identifiers.
 * The stock radius and mouth clearance of that distribution are immutable.
 * Gallery dimensions and additional climate profiles need their own grants. */
export const woodlandVersion = "nature:woodland-atlas/v1";
export const woodlandShapes = Object.freeze({
  oak: growth({
    seed: 314,
    height: 4.7,
    radius: 1.1,
    trunkRadius: 0.19,
    bend: 0.13,
    lean: 0,
    crownBase: 0.21,
    leader: 0.52,
    flare: 0.58,
    limbRadius: 0.47,
    tiers: 7,
    whorl: 2,
    lift: 0.62,
    forks: 4,
    twigs: 0.26,
    cluster: 0.89,
    leafDensity: 1,
    rootReach: 1.6,
    rootCount: 5,
  }),
  spruce: growth({
    seed: 709,
    height: 5.9,
    radius: 1,
    trunkRadius: 0.15,
    crownBase: 0.11,
    leader: 1,
    peak: 0.1,
    lower: 0.12,
    upper: 1,
    tiers: 8,
    whorl: 3,
    turn: 63,
    branchDensity: 1,
    limbRadius: 0.18,
    lift: 0.08,
    arch: -0.07,
    droop: 0.13,
    forkSpread: 0.3,
    forks: 2,
    twigs: 0.18,
    crooked: 0.12,
    cluster: 0.71,
    needle: 1,
    leafWidth: 0.13,
    leafPoint: 1,
    lobes: 0,
    leafDensity: 1,
    pendant: 0.14,
    irregularity: 0.2,
    bend: 0.05,
    lean: 0,
    rootCount: 4,
    rootReach: 1.8,
    foliage: 0x234d3c,
    flush: 0x68954e,
  }),
  palm: growth({
    seed: 219,
    height: 4.8,
    radius: 1.2,
    crownBase: 0.84,
    peak: 0.31,
    upper: 0.68,
    lower: 0.08,
    leader: 0.93,
    trunkRadius: 0.13,
    taper: 0.21,
    lean: 0.04,
    bend: 0.26,
    fluting: 0.08,
    barkBands: 0.72,
    barkGrain: 0.26,
    tiers: 6,
    whorl: 3,
    branchDensity: 0.93,
    limbRadius: 0.21,
    crooked: 0.07,
    arch: 0.79,
    lift: 0.87,
    droop: 0.84,
    forks: 0,
    twigs: 0,
    leafDensity: 1,
    cluster: 0.61,
    pinnate: 1,
    leafPoint: 1,
    leafWidth: 0.17,
    lobes: 0,
    rootCount: 4,
    rootExposure: 0.2,
    rootReach: 2,
    foliage: 0x28683b,
    flush: 0x8db442,
  }),
} satisfies Record<TreeSpecies, ReturnType<typeof growth>>);

/** The three existing residency rings deliberately omit inspection-only
 * LOD0. LOD1 supplies real branches; LOD3 and 4 keep bounded fan groups. */
export const woodlandLevels = [1, 3, 4] as const;

/** @param species - Installed climate outcome. @param catalog - Parent pin.
 * @returns A stock-specific tree, not authority to place a new tree. */
export function prepareWoodland(species: TreeSpecies, catalog: string) {
  return prepareTree(woodlandShapes[species], catalog);
}

/** @param species - Existing climate output. @param tier - Flight ring.
 * @param recipe - Authoritative local construction, never supplied by the worker.
 * @returns A narrow host-side schedule. Caps add two centres and two sets
 * of rays; each tube has a duplicated UV seam; every card has four vertices.
 * No geometry generation, named mesh lookup or trusting remote slot labels. */
function schedule(species: TreeSpecies, tier: TreeDetail, recipe: PreparedAsset) {
  const shape = woodlandShapes[species],
    level = woodlandLevels[tier];
  const parts = new Map(recipe.construction.parts.map((part) => [part.id, part]));
  const exact = recipe.construction.lods[level]?.exactParts;
  if (!exact) throw Error("Missing woodland level");
  return exact.map((slot) => {
    const part = parts.get(slot);
    switch (part?.type) {
      case "nature:Trunk": {
        const rings = ([11, 5, 4] as const)[tier],
          rays = ([12, 5, 3] as const)[tier];
        return { slot, vertices: rings * (rays + 1) + 2, faces: rings * rays * 2 };
      }
      case "nature:ButtressRoot":
        return { slot, vertices: 20, faces: 24 };
      case "nature:Branch": {
        const main = part.parent === "stem";
        if (!main) return { slot, vertices: 6, faces: 4 };
        return { slot, vertices: ([25, 6, 4] as const)[tier], faces: ([32, 4, 2] as const)[tier] };
      }
      case "nature:TwigFan": {
        const strands = Math.ceil(3 * shape.twigs);
        return { slot, vertices: 4 * strands, faces: 2 * strands };
      }
      case "nature:LeafCluster":
      case "nature:Frond": {
        const cards = ([5, 4, 3] as const)[tier];
        return { slot, vertices: 4 * cards, faces: 2 * cards };
      }
      default:
        throw Error("Unsupported woodland part");
    }
  });
}

/** @param species - Host-owned family. @param tier - Flight tier.
 * @param recipe - Checked local stock. @param raw - Detached worker arrays.
 * @returns One batch with independently reconstructed surface ranges.
 * Reject cross-part indices, erased foliage alpha, missing leaves, reused
 * stores and any overhang outside the originally authorized dry envelope. */
export function bindWoodland(
  species: TreeSpecies,
  tier: TreeDetail,
  recipe: PreparedAsset,
  raw: unknown,
): GeometryBatch {
  if (!Array.isArray(raw) || raw.length !== 5) throw Error("Invalid woodland packet");
  const [positions, normals, colors, indices, uv] = raw as readonly unknown[];
  if (
    !(positions instanceof Float32Array) ||
    !(normals instanceof Float32Array) ||
    !(colors instanceof Float32Array) ||
    !(indices instanceof Uint16Array) ||
    !(uv instanceof Float32Array)
  )
    throw Error("Invalid woodland arrays");
  const buffers = [positions, normals, colors, indices, uv];
  if (
    buffers.some(
      (a) => !(a.buffer instanceof ArrayBuffer) || a.byteLength !== a.buffer.byteLength,
    ) ||
    new Set(buffers.map((a) => a.buffer)).size !== 5
  )
    throw Error("Aliased woodland storage");
  let v = 0,
    firstIndex = 0;
  const surfaces: SurfaceRange[] = [];
  for (const { slot, vertices, faces } of schedule(species, tier, recipe)) {
    const indexCount = faces * 3;
    const leaf = slot.endsWith("-fan");
    for (let j = firstIndex; j < firstIndex + indexCount; j++) {
      const index = Number(indices[j]);
      if (!(index >= v && index < v + vertices)) throw Error("Crossed woodland surface");
    }
    for (let k = v; k < v + vertices; k++) {
      const x = Number(positions[k * 3]),
        y = Number(positions[k * 3 + 1]),
        z = Number(positions[k * 3 + 2]);
      const u = Number(uv[k * 2]),
        w = Number(uv[k * 2 + 1]);
      if (!(u >= 0 && u <= 1 && w >= 0 && w <= 1) || leaf !== (u > 0.5 || w > 0.5))
        throw Error("Wrong woodland atlas quadrant");
      if (!(Math.hypot(x, z) <= stockRadius * (y <= 0 ? 1 : 4.4) && y >= -0.29 && y <= 6.52))
        throw Error("Escaped woodland footprint " + species + "/" + String(tier) + " " + slot);
    }
    surfaces.push({ slot, firstIndex, indexCount });
    v += vertices;
    firstIndex += indexCount;
  }
  if (
    indices.length !== firstIndex ||
    positions.length !== v * 3 ||
    normals.length !== positions.length ||
    colors.length !== v * 4 ||
    uv.length !== v * 2 ||
    colors.some((x, i) => (i % 4 === 3 ? x !== 1 : !(x >= 0 && x <= 1)))
  )
    throw Error("Wrong woodland length or pigment");
  return {
    id: parseLocalId("tree", "/woodland"),
    positions,
    normals,
    colors,
    indices,
    surfaces,
    mapping: { kind: "uv0", uv },
  };
}

/** @param map - Host-owned chart. @param u - Normalized surface position.
 * @param v - Vertical component, north first. @returns Base-level bilinear
 * coverage, not a collision result or a promise of exact GPU mip filtering. */
export function treeCovered(map: TreeAtlas, u: number, v: number) {
  if (!(u >= 0 && u <= 1 && v >= 0 && v <= 1)) return false;
  const s = map.side,
    x = u * s - 0.5,
    y = v * s - 0.5;
  const a = Math.floor(x),
    b = Math.floor(y),
    sx = x - a,
    sy = y - b;
  const sample = (i: number, j: number) =>
    Number(map.pixels[4 * ((i & (s - 1)) + s * Math.max(0, Math.min(s - 1, j))) + 3]) / 255;
  const top = sample(a, b) * (1 - sx) + sample(a + 1, b) * sx;
  const bottom = sample(a, b + 1) * (1 - sx) + sample(a + 1, b + 1) * sx;
  return top * (1 - sy) + bottom * sy >= treeCutoff;
}
