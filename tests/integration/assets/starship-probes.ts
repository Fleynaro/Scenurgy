import { createHash } from "node:crypto";
import { AssetRegistry } from "@scenurgy/asset-runtime";
import type {
  BuiltAsset,
  GeometryBatch,
  PreparedAsset,
  ProviderData,
  ProviderResult,
  SurfaceRange,
} from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import {
  linkVenator,
  linkProvidence,
  linkArclight,
  linkFalcon,
  linkMunificent,
  linkImperial,
  linkLaat,
  starWarsManifest,
  starWarsSetting,
} from "@scenurgy/star-wars-pack";

export const budget = { bytes: 8 * 1024 * 1024, triangles: 50000, work: 128 };
/** @param result - Registry-validated provider result. @returns The requested witness, or a diagnostic for the fixture report. */
export function witness<T>(result: ProviderResult<T>): T {
  if (result.kind !== "Witness")
    throw Error("Expected starship witness, received " + JSON.stringify(result));
  return result.value;
}

/** @param design - Installed ship to build. @returns A fresh scoped production registry and the same resource limits as the gallery worker. */
export async function fixture(
  design:
    | "arclight"
    | "venator"
    | "providence"
    | "falcon"
    | "laat"
    | "munificent"
    | "imperial" = "arclight",
) {
  const pin = {
    namespace: starWarsManifest.namespace,
    version: starWarsManifest.version,
    digest: await canonicalHash(starWarsManifest),
  };
  const bytes = new TextEncoder().encode(canonicalJson(starWarsManifest));
  const catalog = await loadCatalog([pin], {
    read: (requested) => Promise.resolve(requested.digest === pin.digest ? bytes : undefined),
  });
  const registry = new AssetRegistry(catalog, [
    linkArclight(pin),
    linkFalcon(pin),
    linkMunificent(pin),
    linkVenator(pin),
    linkProvidence(pin),
    linkLaat(pin),
    linkImperial(pin),
  ]);
  const operations = {
    arclight: ["cruiser", "star-wars:arclightCruiser"],
    venator: ["cruiser", "star-wars:venatorCruiser"],
    providence: ["cruiser", "star-wars:providenceCruiser"],
    falcon: ["freighter", "star-wars:yt1300Freighter"],
    laat: ["star-wars:Gunship", "star-wars:laatGunship"],
    munificent: ["frigate", "star-wars:munificentFrigate"],
    imperial: ["cruiser", "star-wars:imperialCruiser"],
  } as const;
  const [output, provider] = operations[design];
  const operation = registry.open(output, provider, { setting: starWarsSetting });
  const frame = parseDurableId("fixture:space", "");
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    revision: 0,
    writerEpoch: 1,
    branch: parseLocalId("root", ""),
    job: parseLocalId("cruiser", ""),
  };
  const input = {
    frame,
    catalog: catalog.lock,
    params: {},
    seed: parseWorldSeed(1729),
    feature: "fleet/escort",
    scope: { min: [-1600, -1600, -1600], max: [1600, 1600, 1600] } as const,
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
    token,
    budget,
  };
  const control = { signal: new AbortController().signal };
  /** @param params - Public sparse assignments. @param seed - World seed for deterministic detail. @returns A validated, sealed recipe. */
  async function prepare(params: ProviderData = {}, seed = 1729) {
    return witness(
      await operation.prepare({ ...input, params, seed: parseWorldSeed(seed) }, control),
    );
  }
  /** @param prepared - Recipe from the public registry. @param level - Requested representation. @returns Geometry after SDK checks for winding, ranges, normals, bounds and buffer budgets. */
  async function build(prepared: PreparedAsset, level: number) {
    return witness(await operation.build({ prepared, level, token, budget }, control));
  }
  return { operation, control, input, prepare, build };
}

/** Actual triangles joined to stable semantic ownership, independent of mesh IDs and draw order. */
export interface Draw {
  /** Geometry batch in the public metre frame. */ readonly mesh: GeometryBatch;
  /** Indices bound to this one slot. */ readonly range: SurfaceRange;
  /** Owner reached through the prepared slot. */ readonly part: string;
  /** Appearance actually referenced by these triangles. */ readonly appearance: string;
}

/** @param recipe - Stable construction bindings. @param built - SDK-validated geometry. @returns All material ranges with their semantic owners. */
export function draws(recipe: PreparedAsset, built: BuiltAsset): Draw[] {
  const slots = new Map(recipe.construction.slots.map((slot) => [slot.id, slot]));
  return built.geometry.flatMap((mesh) =>
    mesh.surfaces.map((range) => {
      const slot = slots.get(range.slot);
      if (!slot) throw Error("Unbound material range " + range.slot);
      return { mesh, range, part: slot.part, appearance: slot.appearance };
    }),
  );
}

/** @param surfaces - Selected indexed ranges. @param axis - Asset axis X, Y or Z. @returns Measured minimum and maximum reached by referenced vertices. */
export function extents(surfaces: readonly Draw[], axis: 0 | 1 | 2): [number, number] {
  let low = Infinity,
    high = -Infinity;
  for (const { mesh, range } of surfaces) {
    for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i++) {
      const coordinate = mesh.positions[3 * (mesh.indices[i] ?? NaN) + axis] ?? NaN;
      low = Math.min(low, coordinate);
      high = Math.max(high, coordinate);
    }
  }
  if (!Number.isFinite(low + high)) throw Error("Missing or nonfinite indexed geometry");
  return [low, high];
}

/** Minimum optical evidence for an indexed ray. A native Models draw
 * need not invent a worker batch ID, slot or coordinate mapping to share
 * the same independent intersection test as a durable construction. */
type RayDraw = Pick<Draw, "part" | "appearance"> & {
  readonly mesh: Pick<GeometryBatch, "positions" | "indices">;
  readonly range: Pick<SurfaceRange, "firstIndex" | "indexCount">;
};

/** @param surfaces - Selected triangle ranges. @param visit - Receives positions, coordinate offsets and the owning draw. */
function visitTriangles(
  surfaces: readonly RayDraw[],
  visit: (p: Float32Array, a: number, b: number, c: number, draw: RayDraw) => void,
) {
  for (const draw of surfaces) {
    const { mesh, range } = draw;
    for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i += 3)
      visit(
        mesh.positions,
        3 * (mesh.indices[i] ?? NaN),
        3 * (mesh.indices[i + 1] ?? NaN),
        3 * (mesh.indices[i + 2] ?? NaN),
        draw,
      );
  }
}

/** Intersect each indexed triangle with a transverse plane, then merge its projected X intervals.
 * Distinct silhouette islands (drive bells, bow prongs, open covers) survive changes in tessellation.
 * @param surfaces - Selected solid surfaces. @param z - Section station in metres from the asset origin.
 * @returns Ordered disjoint X intervals, including the interior of each projected triangle slice. */
export function section(surfaces: readonly Draw[], z: number): [number, number][] {
  const slices: [number, number][] = [];
  visitTriangles(surfaces, (p, a, b, c) => {
    const crossings: number[] = [];
    for (const [u, v] of [
      [a, b],
      [b, c],
      [c, a],
    ] as const) {
      const x = p[u] ?? NaN,
        otherX = p[v] ?? NaN;
      const dz = (p[u + 2] ?? NaN) - z,
        otherDz = (p[v + 2] ?? NaN) - z;
      // Include endpoints on the plane. Otherwise only opposite sides intersect the open edge.
      if (dz === 0) crossings.push(x);
      else if (dz * otherDz < 0) crossings.push(x + ((otherX - x) * dz) / (dz - otherDz));
    }
    if (crossings.length) slices.push([Math.min(...crossings), Math.max(...crossings)]);
  });
  const merged: [number, number][] = [];
  for (const span of slices.sort((a, b) => a[0] - b[0])) {
    const previous = merged.at(-1);
    if (previous && span[0] <= previous[1] + 0.0001) previous[1] = Math.max(previous[1], span[1]);
    else merged.push(span);
  }
  return merged;
}

/** @param surfaces - All emitted surfaces, including possible obstructions above the opening.
 * @param x - Lateral ray coordinate. @param z - Longitudinal station.
 * @returns First surface under a ray from above the craft, or undefined in open space. */
export function dorsalHit(surfaces: readonly Draw[], x: number, z: number) {
  return axisHit(surfaces, x, z, 1, 1);
}

/** @param surfaces - Actual material ranges of the ship. @param x - First transverse coordinate.
 * @param z - Second transverse coordinate. @param axis - Ray axis (YZ for 0, XZ for 1, XY for 2).
 * @param side - Direction toward the ray origin, positive or negative.
 * @param origin - Optional start coordinate on the ray axis for an interior probe.
 * @returns Nearest intersection along the chosen ray, including occupied interiors.
 */
export function axisHit(
  surfaces: readonly RayDraw[],
  x: number,
  z: number,
  axis: 0 | 1 | 2,
  side: 1 | -1,
  origin?: number,
) {
  const horizontal = axis === 0 ? 1 : 0,
    vertical = axis === 2 ? 1 : 2;
  let hit: { height: number; part: string; appearance: string } | undefined;
  visitTriangles(surfaces, (p, a, b, c, draw) => {
    const ax = p[a + horizontal] ?? NaN,
      az = p[a + vertical] ?? NaN,
      ay = p[a + axis] ?? NaN;
    const bx = (p[b + horizontal] ?? NaN) - ax,
      bz = (p[b + vertical] ?? NaN) - az;
    const cx = (p[c + horizontal] ?? NaN) - ax,
      cz = (p[c + vertical] ?? NaN) - az;
    const det = bx * cz - bz * cx;
    if (Math.abs(det) < 1e-10) return;
    const u = ((x - ax) * cz - (z - az) * cx) / det,
      v = (bx * (z - az) - bz * (x - ax)) / det;
    if (u < 0 || v < 0 || u + v > 1) return;
    const height = ay + u * ((p[b + axis] ?? NaN) - ay) + v * ((p[c + axis] ?? NaN) - ay);
    if (origin !== undefined && (height - origin) * side > 0) return;
    if (!hit || height * side > hit.height * side)
      hit = { height, part: draw.part, appearance: draw.appearance };
  });
  return hit;
}

/** @param built - Actual worker output. @returns Byte-sensitive geometry fingerprint independent of recipe IDs and appearance substitutions. */
export function geometryDigest(built: BuiltAsset): string {
  const hash = createHash("sha256");
  for (const mesh of built.geometry) {
    hash.update(canonicalJson([mesh.id, mesh.surfaces, mesh.mapping.kind]));
    hash.update(mesh.positions).update(mesh.normals).update(mesh.indices);
    if (mesh.mapping.kind === "uv0") hash.update(mesh.mapping.uv);
    else hash.update(String(mesh.mapping.metresPerUnit));
  }
  return hash.digest("hex");
}

/** @param built - Actual indexed geometry. @returns Triangle count across all draw batches. */
export function triangleCount(built: BuiltAsset): number {
  return built.geometry.reduce((sum, mesh) => sum + mesh.indices.length / 3, 0);
}
