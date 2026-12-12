import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import { siteSurfaceBehavior, type SiteGeometry } from "@scenurgy/settlement-pack";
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
 * ownerless solid, in the exact same frame. @returns Both classes or no proof.
 * The contact reader preserves face order within each owner, not vertex IDs.
 * Match every admitted corner, never assume the visual indices can be used as
 * native triangles. Skip other solid runs only after charging their ordinal. */
export function splitRoadSheets(page: SiteGeometry, physical: SiteContactSource) {
  if (physical.owner !== null) return;
  const out = { ground: pair(), path: pair() };
  let cursor = 0;
  for (const batch of page.batches) {
    out.ground.geometry.nextDraw();
    out.path.geometry.nextDraw();
    for (const part of batch.parts) {
      if (part.owner !== null || !siteSurfaceBehavior(batch.material, part.part).solid) continue;
      const n = part.faceCount * 3;
      if (cursor + n > physical.indices.length) return;
      if (part.part === "ground" || part.part === "path") {
        const excerpt = out[part.part];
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
  if (!ground.geometry.indices.length || !path.geometry.indices.length) return;
  return { ground, path };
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
