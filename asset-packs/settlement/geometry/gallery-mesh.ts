import type { GalleryMesh } from "@scenurgy/asset-sdk";

type Indices = Uint16Array | Uint32Array;
interface Stream {
  readonly positions: Float32Array;
  readonly indices: Indices;
  readonly normals?: Float32Array;
  readonly colors?: Float32Array;
}
export interface IndexRange {
  readonly firstIndex: number;
  readonly indexCount: number;
}

/** Compact selected physical part ranges into one independently transferable draw, retaining
 * winding, hard normal seams and linear RGBA. @param source - A native pack mesh.
 * @param ranges - Disjoint runs belonging to one material and construction part. */
export function galleryDraw(
  source: Stream,
  ranges: readonly IndexRange[],
): Pick<GalleryMesh, "positions" | "normals" | "colors" | "indices"> {
  const addresses = new Map<number, number>(),
    vertices: number[] = [];
  const indices = new Uint32Array(ranges.reduce((n, run) => n + run.indexCount, 0));
  let cursor = 0;
  for (const { firstIndex, indexCount } of ranges) {
    for (const old of source.indices.subarray(firstIndex, firstIndex + indexCount)) {
      let local = addresses.get(old);
      if (local === undefined) {
        local = vertices.length;
        addresses.set(old, local);
        vertices.push(old);
      }
      indices[cursor++] = local;
    }
  }
  const gather = (stream: Float32Array, width: number) => {
    const values = new Float32Array(vertices.length * width);
    vertices.forEach((old, i) => {
      values.set(stream.subarray(old * width, (old + 1) * width), i * width);
    });
    return values;
  };
  return {
    positions: gather(source.positions, 3),
    indices: vertices.length <= 65536 ? new Uint16Array(indices) : indices,
    ...(source.normals && { normals: gather(source.normals, 3) }),
    ...(source.colors && { colors: gather(source.colors, 4) }),
  };
}
