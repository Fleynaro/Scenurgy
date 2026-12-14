import type { FractureRecipe, GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import {
  admitDraws,
  independentAnchored,
  editFaces,
  editVertices,
  revisedFaces,
  revisedVertices,
} from "./admission";
import { overlaps, type Page } from "./survey";
import type { DetachedSection, FractureShard } from "./types";

const mib = 1024 * 1024;
const empty: Page[] = [];

// Typed-array views may share a huge backing allocation or overlap. Count
// each backing store, not the visible subrange. The worker never re-sends
// atlas pixels for a replacement: resident() reuses the original map.
function buffers() {
  const seen = new Set<ArrayBufferLike>();
  let bytes = 0;
  return (m: GalleryMesh, pixels: boolean) => {
    for (const view of [
      m.positions,
      m.indices,
      m.normals,
      m.colors,
      m.flow,
      m.surfaceMap?.uv,
      pixels ? m.surfaceMap?.rgba : undefined,
    ]) {
      if (!view || seen.has(view.buffer)) continue;
      seen.add(view.buffer);
      bytes += view.buffer.byteLength;
    }
    return bytes;
  };
}

/** @param recipe - Explicitly independent anchored display surfaces.
 * @param meshes - Exact indexed stock, not a proxy or a reduced LOD.
 * @returns Nothing for normal-sized models. Oversized displays may retain
 * at most two separately admitted source spans. A span boundary is never
 * a physical boundary; the nearest hit and lining witnesses stay global. */
export function admitStock(recipe: FractureRecipe, meshes: readonly GalleryMesh[]) {
  if (recipe.surfaceWindows === undefined) {
    admitDraws(meshes);
    return;
  }
  if (!Object.is(recipe.surfaceWindows, true) || !independentAnchored(recipe))
    throw RangeError("Local surface windows require independent anchored stock");
  if (!meshes.length || meshes.length > 4096) throw RangeError("Invalid damage draw count");

  // Partition without slicing or reindexing any individual draw. Never admit
  // a third span, split one oversized batch, or double the per-edit limit.
  let split = 0,
    faces = 0,
    vertices = 0;
  for (const [index, m] of meshes.entries()) {
    if (
      faces + m.indices.length / 3 > editFaces ||
      vertices + m.positions.length / 3 > editVertices
    ) {
      if (!index || split)
        throw RangeError("Surface display exceeds the preview budget. Try Mid or Far LOD.");
      split = index;
      admitDraws(meshes.slice(0, index));
      faces = vertices = 0;
    }
    faces += m.indices.length / 3;
    vertices += m.positions.length / 3;
  }
  if (!split) {
    admitDraws(meshes);
    return;
  }
  admitDraws(meshes.slice(split));
  const whole = buffers();
  let ranges = 0;
  for (const m of meshes) {
    ranges += m.surfaces?.length ?? 1;
    if (whole(m, true) > 64 * mib || ranges > 65536)
      throw RangeError("Surface display storage budget exceeded. Try Mid or Far LOD.");
  }
  return new SurfaceWindows(meshes.length, recipe);
}

interface Usage {
  faces: number;
  vertices: number;
  bytes: number;
}

/** The dry model stays installed for exact reset. A changed index can have
 * at most one overlay in the renderer. Empty edits disable an old overlay
 * without freeing its buffers, so keep charging the previous allocation. */
class SurfaceWindows {
  private resident = new Map<number, Usage>();
  private readonly domains = new Map<string, string>();
  constructor(
    private readonly count: number,
    recipe: FractureRecipe,
  ) {
    for (const c of recipe.components) if (c.fixture) this.domains.set(c.part, c.fixture);
  }

  /** @param meshes - Current surviving draws. @param pages - Their survey.
   * @param point - Actual local hit. @param reach - Same conservative AABB
   * radius as the clipping or bending algorithm. @returns An index-preserving
   * view of **whole draws**: omitting the nonintersecting faces of a touched
   * draw would make them vanish on projection. Release may need every other
   * batch of a touched owner. Include prior lining so old scars can be
   * reattached, but do not use its many distant owners as contact seeds. */
  select(meshes: readonly GalleryMesh[], pages: readonly Page[][], point: Vec3, reach: number) {
    // A cut can strand an upper assembly outside the impact sphere. Cost
    // the entire backing draws of that occurrence, never a partial projection.
    const owners = new Set<string>();
    const domains = new Set<string>();
    for (const list of pages)
      for (const page of list)
        if (overlaps(page, point, reach)) {
          const part = page.range.part;
          owners.add(part);
          const key = this.domains.get(part);
          if (key) domains.add(key);
        }
    if (domains.size)
      for (const [part, key] of this.domains) if (domains.has(key)) owners.add(part);
    let faces = 0,
      vertices = 0;
    return pages.map((list, index) => {
      if (index < this.count && !list.some((page) => owners.has(page.range.part))) return empty;
      const mesh = meshes[index];
      if (!mesh) throw RangeError("Missing surface window");
      faces += mesh.indices.length / 3;
      vertices += mesh.positions.length / 3;
      if (faces > editFaces || vertices > editVertices)
        throw RangeError("Local damage window exceeds the preview budget. Try Mid or Far LOD.");
      return list;
    });
  }

  /** @param next - Candidate revision. @param current - Last committed draws.
   * @param debris - Small transient chips sent with the same reply.
   * @param detached - Released local assemblies charged against the same reply.
   * @returns Nothing. Call only after all geometric checks. No change to the
   * old accounting on refusal. Cap whole-scene streams, persistent overlays
   * and per-message payload independently. Metadata uses bounded range counts
   * and a conservative string charge; numeric streams use real backing sizes. */
  commit(
    next: readonly GalleryMesh[],
    current: readonly GalleryMesh[],
    debris: readonly FractureShard[],
    detached?: readonly DetachedSection[],
  ) {
    const staged = new Map(this.resident),
      whole = buffers(),
      payload = buffers();
    let ranges = 0,
      strings = 0;
    const send = (m: GalleryMesh) => {
      strings += 256 + 2 * (m.part.length + m.material.length);
      for (const r of m.surfaces ?? []) strings += 128 + 2 * (r.part.length + r.slot.length);
      if (payload(m, false) + strings > 16 * mib)
        throw RangeError("Damage reply storage budget exceeded");
    };
    for (const [i, m] of next.entries()) {
      ranges += m.surfaces?.length ?? 1;
      if (whole(m, true) > 64 * mib || ranges > 65536)
        throw RangeError("Surface display storage budget exceeded");
      if (m === current[i]) continue;
      send(m);
      if (m.indices.length)
        staged.set(i, {
          faces: m.indices.length / 3,
          vertices: m.positions.length / 3,
          bytes: buffers()(m, false),
        });
    }
    for (const shard of debris) send(shard.mesh);
    if (detached) for (const piece of detached) for (const m of piece.meshes) send(m);
    let faces = 0,
      vertices = 0,
      bytes = 0;
    for (const usage of staged.values()) {
      faces += usage.faces;
      vertices += usage.vertices;
      bytes += usage.bytes;
    }
    if (faces > revisedFaces || vertices > revisedVertices || bytes > 32 * mib)
      throw RangeError("Damage overlay storage budget exceeded");
    this.resident = staged;
  }
}
