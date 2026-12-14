import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import {
  siteSurfaceBehavior,
  type SiteGeometry,
  type SiteMaterial,
  type SitePartRange,
} from "@scenurgy/settlement-pack";
import { packetHash } from "../../../compute/site/packet";
import type { SiteContactSource } from "../physical-surfaces";

/** Only these ownerless construction classes supply the local survey.
 * A bridge, structure, wheel track or tinted patch can never supply soil. */
export type RoadPart = "ground" | "path";
/** Real indexed stream pair in one unchanged owner frame, in metres. */
export interface Sheet {
  readonly geometry: RouteMesh;
  readonly collision: RouteMesh;
}

/** Reindex only the selected triangles, without coalescing coincident vertices.
 * Render indices restart per material. The native owner instead has one address
 * space across all materials, so the two remaps must be independent. */
class Excerpt {
  private readonly xyz: number[] = [];
  private readonly indices: number[] = [];
  private readonly keys = new Map<number, number>();
  /** Clear source-local keys between draws, never between parts in the same draw. */
  nextDraw() {
    this.keys.clear();
  }
  /** @param mesh - Actual owner or draw. @param index - Its original vertex.
   * Invalid indices were rejected by the host contact reader. Preserve winding,
   * exact Float32 values and coincident unwelded edges when copying a corner. */
  add(mesh: RouteMesh, index: number) {
    let next = this.keys.get(index);
    if (next === undefined) {
      next = this.xyz.length / 3;
      this.keys.set(index, next);
      const p = mesh.positions,
        start = index * 3;
      this.xyz.push(Number(p[start]), Number(p[start + 1]), Number(p[start + 2]));
    }
    this.indices.push(next);
  }
  /** @returns Whole owned buffers, never views into retained or worker stock. */
  mesh(): RouteMesh {
    return { positions: Float32Array.from(this.xyz), indices: Uint32Array.from(this.indices) };
  }
}

/** @returns Distinct remappers even where both streams currently happen to match. */
const pair = () => ({ geometry: new Excerpt(), collision: new Excerpt() });
/** @param page - Complete near realization. @param physical - Its measured
 * ownerless solid, in the exact same frame. @returns The requested classes,
 * which may be empty. Advance the complete native ordinal over every solid,
 * even when this query does not need that part. */
function splitSheets(
  page: SiteGeometry,
  physical: SiteContactSource,
  pavement: boolean | ReadonlySet<SitePartRange>,
) {
  if (physical.owner !== null || page.nextSurface !== undefined) return;
  const out = { ground: pair(), path: pair() };
  let cursor = 0;
  for (const batch of page.batches) {
    out.ground.geometry.nextDraw();
    out.path.geometry.nextDraw();
    for (const part of batch.parts) {
      if (part.owner !== null || !siteSurfaceBehavior(batch.material, part.part).solid) continue;
      const n = part.faceCount * 3;
      if (cursor + n > physical.indices.length) return;
      const selected =
        typeof pavement === "boolean" ? pavement && part.part === "path" : pavement.has(part);
      if (part.part === "ground" || selected) {
        const excerpt = part.part === "ground" ? out.ground : out.path;
        for (let k = 0; k < n; k++) {
          const v = batch.indices[3 * part.firstFace + k],
            p = physical.indices[cursor + k];
          if (v === undefined || p === undefined) return;
          for (let axis = 0; axis < 3; axis++) {
            const a = batch.positions[3 * v + axis],
              b = physical.positions[3 * p + axis];
            if (a === undefined || a !== b || !Number.isFinite(a)) return;
          }
          excerpt.geometry.add(batch, v);
          excerpt.collision.add(physical, p);
        }
      }
      cursor += n;
    }
  }
  if (cursor !== physical.indices.length) return;
  const finish = (p: ReturnType<typeof pair>): Sheet => ({
    geometry: p.geometry.mesh(),
    collision: p.collision.mesh(),
  });
  const ground = finish(out.ground),
    path = finish(out.path);
  return { ground, path };
}

/** Match actual render and native corners without assuming their indices or
 * allocations match. This existing road read requires both actual classes. */
export function splitRoadSheets(page: SiteGeometry, physical: SiteContactSource) {
  const sheets = splitSheets(page, physical, true);
  return sheets?.ground.geometry.indices.length && sheets.path.geometry.indices.length
    ? sheets
    : undefined;
}

/** Select one verified motor station in its original unmodified buffers.
 * The same range identities must later be excluded from the blocker read.
 * No matching based just on material, colour, Y or a repeated owner ID.
 * @param page - Signed result after actual arms and indexed panels were checked.
 * @param physical - Retained original contact. @param key - Exact station X,Z. */
export function splitCollectorSheets(
  page: SiteGeometry,
  physical: SiteContactSource,
  key: readonly [number, number],
) {
  const prefix = ["street", "collector", ...key, ""].join(".");
  const selected = new Set(
    page.batches.flatMap((batch) =>
      batch.parts.filter((p) => p.owner === null && p.part.startsWith(prefix)),
    ),
  );
  if (!selected.size) return;
  const sheets = splitSheets(page, physical, selected);
  return sheets?.ground.geometry.indices.length && sheets.path.geometry.indices.length
    ? { selected, sheets }
    : undefined;
}

/** Before a new road exists, retained ground can still be independently
 * measured in its signed page. This does not prove dryness, completeness in
 * a given footprint, occupancy permission, or the existence of a pavement. */
export function splitGroundSheet(page: SiteGeometry, physical: SiteContactSource) {
  const ground = splitSheets(page, physical, false)?.ground;
  return ground?.geometry.indices.length ? ground : undefined;
}

/** @param sheet - One real surface pair. @returns Content identity in explicit
 * render-position, render-index, native-position, native-index order. Inputs are
 * private fresh Float32 and Uint32 buffers, never padded transferable views. */
export function sheetHashes(sheet: Sheet) {
  const { geometry, collision } = sheet;
  return Promise.all(
    [geometry.positions, geometry.indices, collision.positions, collision.indices].map((a) => {
      if (!(a.buffer instanceof ArrayBuffer) || a.byteLength !== a.buffer.byteLength)
        throw Error("Expected owned road stream");
      return packetHash(a.buffer);
    }),
  );
}
/** @param sheet - Private pair. @returns Exact cumulative transfer charge. */
export function sheetBytes(sheet: Sheet) {
  const bytes = (m: RouteMesh) => m.positions.byteLength + m.indices.byteLength;
  return bytes(sheet.geometry) + bytes(sheet.collision);
}
/** @param source - Private host data. @returns Disposable caller copies only.
 * Detaching or mutating either stream cannot change the next lookup. */
export function copySheet(source: Sheet): Sheet {
  const copy = (m: RouteMesh): RouteMesh => ({
    positions: m.positions.slice(),
    indices: m.indices.slice(),
  });
  return { geometry: copy(source.geometry), collision: copy(source.collision) };
}

const courseWater = new Set(["water", "shallows", "cascade"]);
export const isWetCourseSurface = (material: SiteMaterial, part: string) =>
  material === "water" && courseWater.has(part);

/** Classify actual wet surfaces, not visually lifted ripple overlays. Bank
 * triangles remain independent native soil; even a perfect fluid sheet cannot
 * become a supporting contact or be inferred from a tile label alone. */
export function splitWetCourse(
  page: SiteGeometry,
  physical: SiteContactSource,
  signal: AbortSignal,
) {
  if (physical.owner !== null || page.nextSurface !== undefined) return;
  const banks = pair(),
    water = new Excerpt();
  let cursor = 0;
  for (const batch of page.batches) {
    signal.throwIfAborted();
    banks.geometry.nextDraw();
    water.nextDraw();
    for (const part of batch.parts) {
      if (part.owner !== null) continue;
      const n = part.faceCount * 3;
      const first = part.firstFace * 3;
      const solid = siteSurfaceBehavior(batch.material, part.part).solid;
      if (solid && cursor + n > physical.indices.length) return;
      if (part.part === "ground" || part.part === "bank") {
        if (!solid) return;
        for (let k = 0; k < n; k++) {
          const v = batch.indices[first + k],
            i = physical.indices[cursor + k];
          if (v === undefined || i === undefined) return;
          for (const axis of [0, 1, 2] as const) {
            const a = batch.positions[3 * v + axis];
            if (a === undefined || !Number.isFinite(a) || a !== physical.positions[3 * i + axis])
              return;
          }
          banks.geometry.add(batch, v);
          banks.collision.add(physical, i);
        }
      } else if (isWetCourseSurface(batch.material, part.part)) {
        if (solid) return;
        for (let k = 0; k < n; k++) {
          const i = batch.indices[first + k];
          if (i === undefined) return;
          water.add(batch, i);
        }
      }
      if (solid) cursor += n;
    }
  }
  if (cursor !== physical.indices.length) return;
  const fluid = water.mesh(),
    ground = { geometry: banks.geometry.mesh(), collision: banks.collision.mesh() };
  if (!fluid.indices.length || !ground.geometry.indices.length) return;
  return { fluid, ground };
}
