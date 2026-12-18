import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { surfaceAtFace } from "../rendering/preview-surfaces";

type Surface = NonNullable<GalleryMesh["surfaces"]>[number];

/** A picked physical owner, with the clicked finish retained independently of the highlight. */
export interface PartHit {
  /** Exact built part, not its mesh's grouping label. */
  readonly part: string;
  /** Resident draw carrying the particular hit. */
  readonly draw: number;
  /** Builder's physical stock when available, rather than an inferred color family. */
  readonly substance?: string;
}

/** Contiguous CCW triangle indices in the original draw (not vertices or bytes). */
export interface PartRange {
  readonly firstIndex: number;
  readonly indexCount: number;
}

export interface PartDraw {
  /** Source in the installed projection. */
  readonly draw: number;
  /** Adjacent runs belonging to this exact owner are coalesced. */
  readonly ranges: readonly PartRange[];
}

export interface GalleryPart {
  /** Convenient selection route for clicking the inspector row rather than a face. */
  readonly first: PartHit;
  /** Readable type and contextual feature name. The underlying ID remains available. */
  readonly label: string;
  /** Only this part's populated ranges, across all its finishes. */
  readonly draws: readonly PartDraw[];
  readonly materials: readonly string[];
  readonly triangles: number;
}

/** Viewer-local index; no geometry, World authority or interaction state is copied. */
export interface GalleryParts {
  readonly byId: ReadonlyMap<string, GalleryPart>;
  /** Resolve against this resident snapshot rather than the empty streaming bootstrap model. A draw slot may change owners when its old game cell unloads. */
  sourceOf(hit: PartHit): GalleryMesh | undefined;
  /** @param draw - Installed draw index. @param face - Native mesh-global triangle index.
   * @returns The exact visible part and clicked finish, or null for an unbound face. */
  at(draw: number, face: number): PartHit | null;
}

/** @param id - Construction part, type or substance token. @returns Readable words without its namespace. */
export function partWords(id: string): string {
  const name = id
    .substring(id.lastIndexOf(":") + 1)
    .replace(/([a-z\d])([A-Z])/g, "$1 $2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1 $2")
    .replace(/[./_-]+/g, " ")
    .trim();
  return name ? name.charAt(0).toUpperCase() + name.slice(1) : id;
}

/** @param id - Exact stable identity. @param type - Optional verified SDK type.
 * @returns A type label plus occurrence words not already present in the type. */
function label(id: string, type?: string): string {
  const name = partWords(id);
  if (!type) return name;
  const kind = partWords(type);
  const words = new Set(kind.toLowerCase().split(/\s+/));
  const context = name
    .split(/\s+/)
    .filter((word) => !words.has(word.toLowerCase()))
    .join(" ");
  return context ? kind + " · " + context : kind;
}

/** @param mesh - Trusted worker draw, possibly from a legacy single-owner builder.
 * @returns Present ranges in face order, undefined for an explicitly single-owner draw,
 * or null if the draw has no usable attribution. A bad partition is never treated as a meshwide part. */
function rangesOf(mesh: GalleryMesh): readonly Surface[] | undefined | null {
  if (mesh.background || !mesh.indices.length || mesh.indices.length % 3 !== 0) return null;
  if (mesh.surfaces === undefined) return mesh.part.trim() ? undefined : null;
  let end = 0;
  if (!mesh.surfaces.length) return null;
  for (const range of mesh.surfaces) {
    if (
      !range.part.trim() ||
      !Number.isSafeInteger(range.firstIndex) ||
      !Number.isSafeInteger(range.indexCount) ||
      range.firstIndex < end ||
      range.firstIndex % 3 !== 0 ||
      range.indexCount <= 0 ||
      range.indexCount % 3 !== 0
    )
      return null;
    end = range.firstIndex + range.indexCount;
    if (end > mesh.indices.length) return null;
  }
  return mesh.surfaces;
}

/** Never compute a district's 40,000 selection labels just to switch its display mode.
 * The snapshot keeps the same source doubles and face/owner semantics when the inspector is opened. */
export function deferredGalleryParts(meshes:readonly GalleryMesh[]):GalleryParts {
 let indexed:GalleryParts|undefined;const get=()=>indexed??=indexGalleryParts(meshes);
 return {get byId(){return get().byId;},at:(draw,face)=>get().at(draw,face),sourceOf:hit=>get().sourceOf(hit)};
}

/** @param meshes - Immutable worker draw plan, after pose domains have been separated.
 * @returns Exact selectable owners in build order. Index once per model, in O(draws + ranges);
 * a canvas pick only looks up a single face and one owner. */
export function indexGalleryParts(meshes: readonly GalleryMesh[]): GalleryParts {
  const sources = meshes.map(rangesOf);
  const grouped = new Map<
    string,
    {
      first: PartHit;
      type: string|undefined;
      draws: { draw: number; ranges: PartRange[] }[];
      materials: Set<string>;
      triangles: number;
    }
  >();
  for (const [draw, mesh] of meshes.entries()) {
    const attribution = sources[draw];
    if (attribution === null) continue;
    // SDK projections bind precise ranges. Legacy draws without ranges already
    // declare a single part; they cannot inherit an ID from a different draw.
    const ranges = attribution ?? [
      {
        part: mesh.part,
        partType: mesh.partType,
        substance: mesh.substance,
        firstIndex: 0,
        indexCount: mesh.indices.length,
      },
    ];
    for (const { part, partType, substance, firstIndex, indexCount } of ranges) {
      let entry = grouped.get(part);
      if (!entry) {
        entry = {
          first: { part, draw, ...(substance && { substance }) },
          type: partType,
          draws: [],
          materials: new Set(),
          triangles: 0,
        };
        grouped.set(part, entry);
      }
      let binding = entry.draws.at(-1);
      if (binding?.draw !== draw) {
        binding = { draw, ranges: [] };
        entry.draws.push(binding);
      }
      const previous = binding.ranges.at(-1);
      if (previous && previous.firstIndex + previous.indexCount === firstIndex) {
        // Most builders group by material and occurrence. Adjacent slots of
        // a part with the same finish remain one overlay draw.
        binding.ranges[binding.ranges.length - 1] = {
          firstIndex: previous.firstIndex,
          indexCount: previous.indexCount + indexCount,
        };
      } else binding.ranges.push({ firstIndex, indexCount });
      entry.triangles += indexCount / 3;
      entry.materials.add(mesh.material);
    }
  }
  const byId = new Map<string, GalleryPart>(
    Array.from(grouped, ([id, entry]) => {
      let words:string|undefined;return [id,{first:entry.first,draws:entry.draws,triangles:entry.triangles,materials:[...entry.materials],get label(){return words??=label(id,entry.type);}}];
    }),
  );
  return {
    byId,
    sourceOf(hit) {
      const item=byId.get(hit.part);if(!item)return undefined;
      const legal=item.draws.some(binding=>binding.draw===hit.draw)?hit.draw:item.first.draw;
      return meshes[legal];
    },
    at(draw, face) {
      const mesh = meshes[draw];
      if (!mesh || !Number.isSafeInteger(face) || face < 0 || face * 3 >= mesh.indices.length)
        return null;
      const ranges = sources[draw];
      if (ranges === null) return null;
      const surface = ranges === undefined ? mesh : surfaceAtFace(ranges, face);
      return surface
        ? { part: surface.part, draw, ...(surface.substance && { substance: surface.substance }) }
        : null;
    },
  };
}
