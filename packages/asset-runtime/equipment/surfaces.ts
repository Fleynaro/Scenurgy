import { galleryFlowStride } from "@scenurgy/asset-sdk";
import { clearanceFactors, type LayerDepths } from "./clearance";
import type { EquipmentBody, GalleryMesh, VertexMorph } from "@scenurgy/asset-sdk";

type Surface = NonNullable<GalleryMesh["surfaces"]>[number];
/** Exact half-open index interval inside a particular source mesh. */
interface Range {
  readonly mesh: GalleryMesh;
  readonly firstIndex: number;
  readonly indexCount: number;
}

/** Project a stream in source-vertex order. Preserving that order also
 * preserves strict sorting of the sparse expression keys.
 * @param source - Packed tuples. @param width - Scalars per vertex.
 * @param vertices - Increasing source indices. @returns Independent compact tuples. */
function select(source: Float32Array, width: number, vertices: readonly number[]): Float32Array {
  const data = new Float32Array(vertices.length * width);
  let j = 0;
  for (const v of vertices) {
    for (let k = 0; k < width; k++) data[j++] = source[v * width + k] ?? NaN;
  }
  return data;
}

/** @param source - One sparse corrective on the original draw.
 * @param local - Monotone map of the retained vertices.
 * @returns Only rows that can still affect the selected surface. */
function restrict(source: VertexMorph, local: ReadonlyMap<number, number>): VertexMorph[] {
  const vertices: number[] = [],
    rows: number[] = [];
  for (let i = 0; i < source.vertices.length; i++) {
    const v = local.get(source.vertices[i] ?? -1);
    if (v !== undefined) {
      vertices.push(v);
      rows.push(i);
    }
  }
  return rows.length
    ? [{ ...source, vertices: new Uint32Array(vertices), deltas: select(source.deltas, 3, rows) }]
    : [];
}

/** @param owner - Exact part identity, not the common batch ancestor.
 * @param range - Drawing interval in immutable host geometry.
 * @returns Compact mesh: a sleeve must neither copy the entire body's
 * vertex allocation nor deform with another owner's blend shape. */
function cut(owner: string, range: Range) {
  const { mesh, firstIndex, indexCount } = range;
  const { skin, normals } = mesh;
  if (!skin || !normals) throw Error("Missing fitting streams for " + owner);
  const source = mesh.indices.subarray(firstIndex, firstIndex + indexCount);
  const vertices = Array.from(new Set(source)).sort((a, b) => a - b);
  const local = new Map(vertices.map((v, i) => [v, i]));
  const indices =
    vertices.length <= 65536 ? new Uint16Array(indexCount) : new Uint32Array(indexCount);
  for (const [i, v] of source.entries()) {
    const mapped = local.get(v);
    if (mapped === undefined) throw Error("Missing fitting vertex");
    indices[i] = mapped;
  }
  const { surfaces, ...rest } = mesh;
  const label = surfaces?.find((s) => s.firstIndex === firstIndex);
  return {
    vertices,
    draw: {
      ...rest,
      part: owner,
      indices,
      ...(label ? { surfaces: [{ ...label, firstIndex: 0 }] } : {}),
      positions: select(mesh.positions, 3, vertices),
      normals: select(normals, 3, vertices),
      ...(mesh.colors ? { colors: select(mesh.colors, 4, vertices) } : {}),
      ...(mesh.flow ? { flow: select(mesh.flow, galleryFlowStride(mesh.detail), vertices) } : {}),
      skin: {
        indices: select(skin.indices, 4, vertices),
        weights: select(skin.weights, 4, vertices),
        morphs: skin.morphs.flatMap((m) => restrict(m, local)),
      },
    },
  };
}

/** @param body - Verified materialized source body.
 * @returns Fit queries indexed once per job. The source hierarchy may assign
 * several disjoint ranges to one owner or several owners to one region. */
export function indexSurfaces(body: EquipmentBody) {
  const ranges = new Map<string, Range[]>();
  for (const mesh of body.model.meshes) {
    for (const { part, firstIndex, indexCount } of mesh.surfaces ?? [
      { part: mesh.part, firstIndex: 0, indexCount: mesh.indices.length },
    ]) {
      const rows = ranges.get(part) ?? [];
      rows.push({ mesh, firstIndex, indexCount });
      ranges.set(part, rows);
    }
  }
  const cuts = new Map<GalleryMesh, { source: GalleryMesh; vertices: readonly number[] }>();
  const factors = new Map<GalleryMesh, Float32Array | undefined>();
  /** @param draw - Compact owner returned by this job. @param layers - Layer depths.
   * @returns The source factors remapped using the exact same vertex permutation. */
  function scale(draw: GalleryMesh, layers: LayerDepths) {
    const origin = cuts.get(draw);
    if (!origin) throw Error("Foreign fitting surface");
    const { source, vertices } = origin;
    if (!factors.has(source)) factors.set(source, clearanceFactors(source, layers));
    const values = factors.get(source);
    return values ? select(values, 1, vertices) : undefined;
  }
  const regions = new Map(Object.entries(body.regions));
  const visible = new Set(body.target.bodyRegions.filter((r) => r.visible).map((r) => r.id));
  const cache = new Map<string, readonly GalleryMesh[]>();
  let references = 0;
  for (const [id, parts] of regions) {
    references += parts.length;
    if (
      references > 8192 ||
      !visible.has(id) ||
      !parts.length ||
      new Set(parts).size !== parts.length ||
      parts.some((owner) => !ranges.has(owner))
    )
      throw Error("Invalid body region " + id);
  }
  /** @param id - Exact anatomical region. @returns Locally measured owners. */
  function owners(id: string) {
    const parts = regions.get(id);
    if (!parts || body.target.morphology.excludedRegions.includes(id))
      throw Error("Unsupported fitting region " + id);
    return parts;
  }
  /** @param region - Region present on this representation.
   * @returns Borrowed compacted triangles reused by all layers within this job. */
  function meshes(region: string): readonly GalleryMesh[] {
    return owners(region).flatMap((owner) => {
      let rows = cache.get(owner);
      if (!rows) {
        rows = (ranges.get(owner) ?? []).map((range) => {
          const { vertices, draw } = cut(owner, range);
          cuts.set(draw, { source: range.mesh, vertices });
          return draw;
        });
        cache.set(owner, rows);
      }
      return rows;
    });
  }
  return { owners, meshes, scale };
}

/** @param mesh - One body draw, possibly batching unrelated body parts.
 * @param hidden - Exact owner IDs covered by explicit opaque cuts.
 * @returns Original draw, no draw or the surviving interval partition.
 * Bind vertices, weights and sparse deltas are shared, never overwritten. */
export function maskBody(mesh: GalleryMesh, hidden: ReadonlySet<string>): GalleryMesh[] {
  if (!mesh.surfaces) return hidden.has(mesh.part) ? [] : [mesh];
  const keep = mesh.surfaces.filter((s) => !hidden.has(s.part));
  if (!keep.length) return [];
  if (keep.length === mesh.surfaces.length) return [mesh];
  const length = keep.reduce((n, s) => n + s.indexCount, 0);
  const indices =
    mesh.indices instanceof Uint16Array ? new Uint16Array(length) : new Uint32Array(length);
  const surfaces: Surface[] = [];
  let firstIndex = 0;
  for (const s of keep) {
    indices.set(mesh.indices.subarray(s.firstIndex, s.firstIndex + s.indexCount), firstIndex);
    surfaces.push({ ...s, firstIndex });
    firstIndex += s.indexCount;
  }
  return [{ ...mesh, indices, surfaces }];
}
