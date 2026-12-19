import { finiteTriple } from "./geometry";
import type { GalleryMesh, FractureComponent, SurfaceRange } from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { at, cross, dot, offset, sub, unit, vertex } from "./geometry";
import type { FractureHit } from "./types";

export interface Page {
  readonly range: SurfaceRange & { readonly part: string };
  readonly first: number;
  readonly end: number;
  readonly lo: Vec3;
  readonly hi: Vec3;
}
const fallbackSlot = parseLocalId("surface", "/fracture");
/** @param mesh - Unmodified dry stock or new local revision.
 * @param profiles - Builder-owned exact surface owners, mandatory for edits, omitted for display picks.
 * @returns Pages; malformed ranges must not damage a neighbouring component. */
export function survey(
  mesh: GalleryMesh,
  profiles?: ReadonlyMap<string, FractureComponent>,
): Page[] {
  const pages: Page[] = [],
    p = mesh.positions,
    ids = mesh.indices;
  const ranges = mesh.surfaces ?? [
    { firstIndex: 0, indexCount: ids.length, part: mesh.part, slot: fallbackSlot },
  ];
  let first = 0;
  for (const range of ranges) {
    const count = range.indexCount,
      end = first + count;
    if (
      (profiles && !profiles.has(range.part)) ||
      first !== range.firstIndex ||
      !Number.isInteger(count) ||
      count < 0 ||
      count % 3 !== 0 ||
      end > ids.length
    )
      throw new RangeError("Incomplete fracture coverage");
    // 32 faces/page bounds broad-phase overhead without extra triangle storage.
    for (let i = first; i < end; i += 96) {
      const last = Math.min(i + 96, end);
      let x = Infinity,
        y = x,
        z = x,
        X = -x,
        Y = X,
        Z = X;
      for (let j = i; j < last; j++) {
        const k = at(ids, j) * 3,
          a = at(p, k),
          b = at(p, k + 1),
          c = at(p, k + 2);
        x = Math.min(x, a);
        y = Math.min(y, b);
        z = Math.min(z, c);
        X = Math.max(X, a);
        Y = Math.max(Y, b);
        Z = Math.max(Z, c);
      }
      if (!Number.isFinite(x + y + z + X + Y + Z)) throw new RangeError("Invalid fracture extent");
      pages.push({ range, first: i, end: last, lo: [x, y, z], hi: [X, Y, Z] });
    }
    first = end;
  }
  if (first !== ids.length) throw new RangeError("Unassigned fracture surface");
  return pages;
}

/** @param p - Bounded page. @param c - Damage centre. @param r - Conservative
 * extent. @returns Whether this page could overlap the finite cut tool. */
export function overlaps(p: Page, c: Vec3, r: number) {
  for (const axis of [0, 1, 2] as const)
    if (p.hi[axis] < c[axis] - r || p.lo[axis] > c[axis] + r) return false;
  return true;
}
function visible(page: Page, origin: Vec3, dir: Vec3, reach: number) {
  let near = 0,
    far = reach;
  for (const axis of [0, 1, 2] as const) {
    const d = dir[axis],
      a = page.lo[axis] - origin[axis],
      b = page.hi[axis] - origin[axis];
    if (d === 0) {
      if (a > 0 || b < 0) return false;
      continue;
    }
    const lo = a / d,
      hi = b / d;
    near = Math.max(near, Math.min(lo, hi));
    far = Math.min(far, Math.max(lo, hi));
    if (near > far) return false;
  }
  return true;
}
/** @param meshes - Displayed local buffers. @param pages - Matching
 * revision. @param origin - Local ray origin. @param direction - Any
 * finite nonzero direction. @param reach - Inclusive segment length.
 * @returns Nearest solid triangle, including exposed inner faces. */
export function nearest(
  meshes: readonly GalleryMesh[],
  pages: readonly Page[][],
  origin: Vec3,
  direction: Vec3,
  reach: number,
): FractureHit | undefined {
  if (!(reach >= 0) || !finiteTriple(origin) || !finiteTriple(direction))
    throw new RangeError("Invalid pick segment");
  const d = unit(direction);
  let best: FractureHit | undefined;
  for (const [index, list] of pages.entries()) {
    const m = at(meshes, index);
    for (const page of list) {
      if (!visible(page, origin, d, reach)) continue;
      for (let k = page.first; k < page.end; k += 3) {
        const a = vertex(m, k),
          u = sub(vertex(m, k + 1), a),
          v = sub(vertex(m, k + 2), a);
        const n = cross(u, v),
          denom = dot(d, n);
        if (Math.abs(denom) <= 1e-12 * Math.sqrt(dot(n, n))) continue;
        const t = sub(a, origin),
          distance = dot(t, n) / denom;
        if (distance < 0 || distance > reach || (best && distance === reach)) continue;
        const e = cross(t, d);
        const b = dot(e, v) / denom,
          c = -dot(e, u) / denom;
        if (b < -1e-9 || c < -1e-9 || b + c > 1 + 1e-9) continue;
        reach = distance;
        best = {
          point: offset(origin, d, distance),
          normal: unit(denom < 0 ? n : [-n[0], -n[1], -n[2]]),
          distance,
          mesh: index,
          part: page.range.part,
        };
      }
    }
  }
  return best;
}

/** Read-only twin of the live damage picker. Build incrementally alongside
 * each sliced draw upload, before the owner publishes its whole revision.
 * This retains references, not a second copy of any vertex or index stream. */
export class GallerySurfaceIndex {
  private readonly meshes: GalleryMesh[] = [];
  private readonly pages: Page[][] = [];
  /** @param mesh - A local, immutable draw. No sky, particles or stage meshes. */
  add(mesh: GalleryMesh) {
    if (mesh.background || mesh.nonSolid || !mesh.indices.length) return;
    this.pages.push(survey(mesh));
    this.meshes.push(mesh);
  }
  /** @param from - Local eye. @param direction - Local view axis.
   * @param reach - Remaining sightline. @returns First real triangle or nothing. */
  pick(from: Vec3, direction: Vec3, reach: number) {
    return nearest(this.meshes, this.pages, from, direction, reach);
  }
}
