import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { ReplacementSettings } from "./contract";

type FaceRange = NonNullable<GalleryMesh["surfaces"]>[number];
type Partition = {
  sourceVertex: number[];
  lookup: Map<number, number>;
  indices: number[];
  surfaces: FaceRange[];
};

/** A polished main deck and sunken pit floors share alloy stock but only the former
 * lies on y=0. Partition by real indexed triangles, not by a whole object's bounds.
 * Compact vertex stores avoid submitting a second full copy of the input draw.
 * @param src - Real opaque deck batch from TowerStock, with no skin or per-vertex colours.
 * @param strength - Fraction of camera-dependent live planar radiance; zero disables it.
 * @returns Each input triangle and pick slot exactly once; only upward y=0 floor receives a mirror. */
function isolateReceiver(src: GalleryMesh, strength: number): GalleryMesh[] {
  if (!src.surfaces || !src.normals || strength <= 0) return [src];
  const plain: Partition = { sourceVertex: [], lookup: new Map(), indices: [], surfaces: [] };
  const polished: Partition = { sourceVertex: [], lookup: new Map(), indices: [], surfaces: [] };
  const normal = src.normals,
    positions = src.positions,
    uv = src.surfaceMap?.uv;
  for (const range of src.surfaces) {
    const starts = [plain.indices.length, polished.indices.length];
    const walking =
      range.part.startsWith("bridge.decks.") && !range.part.startsWith("bridge.decks.overhead");
    for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i += 3) {
      const corners = [
        Number(src.indices[i]),
        Number(src.indices[i + 1]),
        Number(src.indices[i + 2]),
      ];
      const receiver =
        walking &&
        corners.every(
          (v) =>
            Number(normal[3 * v + 1]) > 0.999 && Math.abs(Number(positions[3 * v + 1])) < 0.0007,
        );
      const group = receiver ? polished : plain;
      for (const v of corners) {
        let local = group.lookup.get(v);
        if (local === undefined) {
          local = group.sourceVertex.length;
          group.sourceVertex.push(v);
          group.lookup.set(v, local);
        }
        group.indices.push(local);
      }
    }
    for (const [k, p] of [plain, polished].entries()) {
      const firstIndex = Number(starts[k]),
        indexCount = p.indices.length - firstIndex;
      if (indexCount) p.surfaces.push({ ...range, firstIndex, indexCount });
    }
  }
  if (!polished.indices.length) return [src];
  const copy = (a: Float32Array, vertices: readonly number[], stride: number) => {
    const packed = new Float32Array(vertices.length * stride);
    vertices.forEach((v, i) => {
      for (let j = 0; j < stride; j++) packed[i * stride + j] = Number(a[v * stride + j]);
    });
    return packed;
  };
  return [plain, polished]
    .filter((p) => p.indices.length)
    .map((p) => ({
      ...src,
      positions: copy(positions, p.sourceVertex, 3),
      normals: copy(normal, p.sourceVertex, 3),
      ...(src.surfaceMap && uv
        ? { surfaceMap: { ...src.surfaceMap, uv: copy(uv, p.sourceVertex, 2) } }
        : {}),
      indices:
        p.sourceVertex.length < 65536 ? Uint16Array.from(p.indices) : Uint32Array.from(p.indices),
      surfaces: p.surfaces,
      ...(p === polished ? { planarReflection: { y: 0, strength }, clearFinish: 0 } : {}),
    }));
}

/** Master roughness/wear controls vary each manufacturing treatment independently from
 * the construction. Camera/light positions never enter the pigment/grain maps.
 * @param meshes - Authored room geometry, with physically named material batches.
 * @param c - Gallery palette, rolling roughness and polish. @returns Only material
 * and coplanar receiver partitions change; positions, semantic faces and contact do not. */
export function finishReplacementBridge(
  meshes: readonly GalleryMesh[],
  c: ReplacementSettings,
): GalleryMesh[] {
  return meshes.flatMap<GalleryMesh>((m) => {
    const f = m.material.slice(m.material.lastIndexOf(".") + 1);
    const r = c.roughness,
      p = c.polish,
      w = c.wear;
    if (f === "deck") {
      // Deep enamel panels are not silver slabs. The polished dielectric coating is
      // almost black head-on and picks up luminous surfaces more strongly at grazing angles.
      const deck = {
        ...m,
        roughness: 0.13 + 0.29 * r - 0.11 * p,
        metallic: 0.16,
        clearFinish: 0.1 * p,
        weathering: 0.08 * w,
      };
      return c.lod === 2 ? [deck] : isolateReceiver(deck, c.deckReflection);
    }
    if (f === "shell")
      return [
        {
          ...m,
          roughness: 0.37 + 0.31 * r,
          metallic: 0.26,
          clearFinish: 0.034 * p,
          weathering: 0.18 * w,
        },
      ];
    if (f === "rib")
      return [
        {
          ...m,
          roughness: 0.28 + 0.33 * r,
          metallic: 0.43,
          clearFinish: 0.065 * p,
          weathering: 0.2 * w,
        },
      ];
    if (f === "panel")
      return [
        {
          ...m,
          roughness: 0.32 + 0.32 * r,
          metallic: 0.23,
          clearFinish: 0.045 * p,
          weathering: 0.14 * w,
        },
      ];
    if (f === "bevel")
      return [
        {
          ...m,
          roughness: 0.17 + 0.26 * r,
          metallic: 0.68,
          clearFinish: 0.1 * p,
          weathering: 0.07 * w,
        },
      ];
    if (f === "matte")
      return [
        { ...m, roughness: 0.72 + 0.18 * r, metallic: 0.06, clearFinish: 0, weathering: 0.06 * w },
      ];
    return [m]; // Emissive legends, white status slits and transmissive glazing remain independent optics.
  });
}
