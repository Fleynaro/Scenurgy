import {
  ContractFault,
  isSurfaceCell,
  parseLocalId,
  parseDurableId,
  surfaceCellMetres,
  surfaceGridVersion,
} from "@scenurgy/contracts";
import type { DurableId, SurfaceCell } from "@scenurgy/contracts";
import type { GeometryBatch } from "@scenurgy/asset-sdk";
import type { OperationObservation } from "@scenurgy/telemetry";

/** Structural port for a pinned reference elevation source. Sources may be noise bands or an
 * authored section, but must expose their actual worst-case per-sample cost in band equivalents.
 * The source is only an input: published measurements must read the emitted reference faces. */
export interface TerrainHeightSource {
  readonly frame: DurableId;
  readonly digest: string;
  readonly bandCount: number;
  heightMm(worldXMetres: number, worldZMetres: number): number;
}

/** All detail levels use the same one-metre edge tessellation and normal footprint. */
export const terrainMeshVersion = "nature:surface-triangles/v1";
const W = surfaceCellMetres;
const sides = ["west", "east", "south", "north"] as const;
export type TerrainSide = (typeof sides)[number];
export type TerrainDetail = 4 | 8 | 16 | 32 | 64;
const meshId = parseLocalId("terrain", "/geometry"),
  slot = parseLocalId("ground", "/surface");

/** Worker-owned transferable CPU mesh. Float32 positions are local to the tile origin. */
export interface TerrainTile {
  readonly version: typeof terrainMeshVersion;
  readonly grid: typeof surfaceGridVersion;
  readonly frame: DurableId;
  readonly cell: SurfaceCell;
  readonly samplerDigest: string;
  readonly detail: TerrainDetail;
  readonly geometry: GeometryBatch;
  /** Increasing along-face sample indices, 65 per face, ordered west/east/south/north. */
  readonly edgeIndices: Uint16Array;
}
export interface TerrainTileOptions {
  /** Exact typed-array output bytes, including the edge index. Does not estimate JS object overhead. */
  readonly maxOutputBytes?: number;
  /** Height evaluations × bands, including coherent normal halos. Each band uses four corner draws. */
  readonly maxBandEvaluations?: number;
  readonly observe?: (phase: "nature.terrain.build") => Pick<OperationObservation, "finish">;
}

/**
 * Build only the requested tile. A reduced interior never drops an edge sample;
 * perimeter quads fan from their centre to subdivided exterior edges. Thus a
 * coarse and fine neighbor share real indexed edges, not an overlapping skirt.
 */
export class TerrainTileBuilder {
  /** @param sampler - Immutable frame-space height source; no global RNG or mutable World. */
  public constructor(private readonly sampler: TerrainHeightSource) {}

  /** @param cell - Signed tile address in the prepared sampler frame.
   * @param detail - Interior subdivisions on each axis. Outer edges always have 64 segments.
   * @param options - Host allocation and sampling budgets, checked before buffers are created.
   * @returns Indexed, upward-facing SDK geometry and a link to every emitted border vertex.
   */
  public build(
    cell: SurfaceCell,
    detail: TerrainDetail,
    options: TerrainTileOptions = {},
  ): TerrainTile {
    let span: Pick<OperationObservation, "finish"> | undefined;
    try {
      span = options.observe?.("nature.terrain.build");
    } catch {
      /* No exporter may disable terrain. */
    }
    let tile: TerrainTile | undefined;
    let classification = "InternalError";
    try {
      if (!isSurfaceCell(cell) || ![4, 8, 16, 32, 64].includes(detail))
        throw new ContractFault(
          "InvalidRequirement",
          "/tile",
          "Unsupported tile address or detail",
        );
      const width = W / detail;
      const extra = 4 * (W - detail);
      const fans = width === 1 ? 0 : 4 * detail - 4;
      const vertices = (detail + 1) ** 2 + extra + fans;
      const indices = 3 * (2 * detail ** 2 + extra + 2 * fans);
      const bytes = vertices * 24 + indices * 2 + 4 * (W + 1) * 2;
      const maxBytes = options.maxOutputBytes ?? 256 * 1024;
      const maxWork = options.maxBandEvaluations ?? 200_000;
      if (
        !Number.isSafeInteger(maxBytes) ||
        maxBytes < 0 ||
        !Number.isSafeInteger(maxWork) ||
        maxWork < 0
      )
        throw new RangeError("Invalid terrain materialization budget");
      // A custom height source is a trusted algorithm, not trusted numeric evidence. Refuse
      // invalid work reports before allocating, and keep the original zero-band flat contract.
      const bands = this.sampler.bandCount;
      if (!Number.isSafeInteger(bands) || bands < 0 || !/^[a-f0-9]{64}$/u.test(this.sampler.digest))
        throw new ContractFault(
          "InvalidRequirement",
          "/tile/source",
          "Invalid pinned height source",
        );
      parseDurableId(this.sampler.frame, "/tile/frame");
      if (bytes > maxBytes || vertices * 5 * bands > maxWork)
        throw new ContractFault(
          "BudgetExceeded",
          "/tile",
          "Terrain output or relief work exceeds host budget",
        );
      tile = emit(this.sampler, cell, detail, vertices, indices);
      return tile;
    } catch (error) {
      if (error instanceof ContractFault) classification = error.code;
      throw error;
    } finally {
      try {
        span?.finish(
          tile ? "ok" : "error",
          tile ? "Built" : classification,
          tile
            ? {
                "scenurgy.terrain.vertices": tile.geometry.positions.length / 3,
                "scenurgy.terrain.triangles": tile.geometry.indices.length / 3,
                "scenurgy.terrain.detail": detail,
              }
            : {},
        );
      } catch {
        /* Keep the result independent of the diagnostics exporter. */
      }
    }
  }
}

/** Filled once per unique local metre vertex. Memory is O(emitted vertices), not O(World extent). */
function emit(
  sampler: TerrainHeightSource,
  cell: SurfaceCell,
  detail: TerrainDetail,
  vertexCount: number,
  indexCount: number,
): TerrainTile {
  const positions = new Float32Array(vertexCount * 3),
    normals = new Float32Array(vertexCount * 3),
    indices = new Uint16Array(indexCount);
  const edgeIndices = new Uint16Array(4 * (W + 1));
  const originX = cell.x * W,
    originZ = cell.z * W,
    step = W / detail;
  const lookup = new Map<number, number>();
  let cursor = 0;
  let flat: number | undefined;
  const read = (x: number, z: number): number => {
    const sample = sampler.heightMm(x, z);
    if (!Number.isSafeInteger(sample) || Math.abs(sample) > 4_000_000)
      throw new ContractFault(
        "InvalidRequirement",
        "/tile/height",
        "Invalid reference millimetres",
      );
    if (sampler.bandCount === 0) {
      flat ??= sample;
      if (sample !== flat)
        throw new ContractFault(
          "InvalidRequirement",
          "/tile/source",
          "Zero-cost source must be flat",
        );
    }
    return sample;
  };
  const vertex = (x: number, z: number): number => {
    const k = z * (W + 1) + x,
      existing = lookup.get(k);
    if (existing !== undefined) return existing;
    const index = lookup.size;
    lookup.set(k, index);
    const wx = originX + x,
      wz = originZ + z;
    const h = read(wx, wz);
    // Central differences in frame space need no neighboring tile to be resident.
    // The same global XYZ sample has the same shading normal at all interior LODs.
    const dx = read(wx + 1, wz) - read(wx - 1, wz);
    const dz = read(wx, wz + 1) - read(wx, wz - 1);
    const length = Math.hypot(dx, 2000, dz);
    const j = 3 * index;
    positions[j] = x;
    positions[j + 1] = h / 1000;
    positions[j + 2] = z;
    normals[j] = -dx / length;
    normals[j + 1] = 2000 / length;
    normals[j + 2] = -dz / length;
    if (x === 0) edgeIndices[z] = index;
    if (x === W) edgeIndices[W + 1 + z] = index;
    if (z === 0) edgeIndices[2 * (W + 1) + x] = index;
    if (z === W) edgeIndices[3 * (W + 1) + x] = index;
    return index;
  };
  const triangle = (a: number, b: number, c: number): void => {
    indices[cursor++] = a;
    indices[cursor++] = b;
    indices[cursor++] = c;
  };
  for (let z = 0; z < W; z += step)
    for (let x = 0; x < W; x += step) {
      if (step === 1 || (x !== 0 && z !== 0 && x + step !== W && z + step !== W)) {
        const a = vertex(x, z),
          b = vertex(x, z + step),
          c = vertex(x + step, z + step),
          d = vertex(x + step, z);
        triangle(a, b, c);
        triangle(a, c, d);
        continue;
      }
      const center = vertex(x + step / 2, z + step / 2);
      // Walk the rectangle clockwise in the XZ drawing plane to make +Y front faces.
      // Interior interfaces retain a single edge; only externally facing strips subdivide.
      const fanSide = (sx: number, sz: number, dx: number, dz: number, exterior: boolean): void => {
        const stride = exterior ? 1 : step;
        let prev = vertex(sx, sz);
        for (let j = stride; j <= step; j += stride) {
          const next = vertex(sx + dx * j, sz + dz * j);
          triangle(center, prev, next);
          prev = next;
        }
      };
      fanSide(x, z, 0, 1, x === 0);
      fanSide(x, z + step, 1, 0, z + step === W);
      fanSide(x + step, z + step, 0, -1, x + step === W);
      fanSide(x + step, z, -1, 0, z === 0);
    }
  if (cursor !== indexCount || lookup.size !== vertexCount)
    throw new Error("Terrain preflight disagrees with emitted mesh");
  return {
    version: terrainMeshVersion,
    grid: surfaceGridVersion,
    frame: sampler.frame,
    samplerDigest: sampler.digest,
    cell: Object.freeze({ x: cell.x || 0, z: cell.z || 0 }),
    detail,
    edgeIndices,
    geometry: {
      id: meshId,
      positions,
      normals,
      indices,
      mapping: { kind: "triplanar", metresPerUnit: 1 },
      surfaces: [{ firstIndex: 0, indexCount, slot }],
    },
  };
}

/**
 * Read the actual emitted boundary; the caller can pin these samples via T06 prepareSurfaceFace.
 * Heights intentionally round-trip from emitted Float32 geometry, not the pre-build noise function.
 * @param tile - Owned build output whose typed buffers have not been detached.
 * @param side - One of the four edges in increasing tangent-axis order.
 */
export function terrainEdgeProfile(
  tile: TerrainTile,
  side: TerrainSide,
): readonly { readonly alongMm: number; readonly heightMm: number }[] {
  const start = sides.indexOf(side) * (W + 1);
  if (start < 0 || tile.edgeIndices.length !== 4 * (W + 1))
    throw new RangeError("Invalid or detached terrain edge");
  return Array.from({ length: W + 1 }, (_, i) => {
    const index = tile.edgeIndices[start + i];
    if (index === undefined) throw new RangeError("Missing terrain edge index");
    const y = tile.geometry.positions[3 * index + 1];
    if (y === undefined) throw new RangeError("Invalid or detached terrain position");
    return { alongMm: i * 1000, heightMm: Math.round(y * 1000) || 0 };
  });
}
