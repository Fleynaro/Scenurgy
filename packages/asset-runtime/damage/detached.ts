import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { at, jitter, offset, sub, unit } from "./geometry";
import { fixtureCuts } from "./fixtures";
import { bindLining } from "./lining";
import { project } from "./projection";
import { split, type SeparationInput } from "./islands";
import { unmounted, releasePassengers } from "./passengers";
import { releaseMounts } from "./mounts";
import type { DetachedSection, FractureHit } from "./types";
import type { Page } from "./survey";
import type { Cut } from "./section";

interface Piece {
  meshes: GalleryMesh[];
  sources: number[];
  area: number;
  faces: number;
}
const empty = new Map<number, Cut>(),
  none = new Set<string>();

/** @param piece - Already compacted material draws owned solely by the output.
 * @param hit - Current model-local contact. @param scale - Model length.
 * @param force - Unitless display scale. @param random - Stable sampling.
 * @returns One transform for every draw. Preserve UVs, finish, names and
 * normals; do not spawn thousands of independently simulated faces. */
function free(
  piece: Piece,
  hit: FractureHit,
  scale: number,
  force: number,
  random: () => number,
): DetachedSection {
  let x = Infinity,
    y = x,
    z = x,
    X = -x,
    Y = X,
    Z = X;
  for (const m of piece.meshes)
    for (let i = 0; i < m.positions.length; i += 3) {
      const a = at(m.positions, i),
        b = at(m.positions, i + 1),
        c = at(m.positions, i + 2);
      x = Math.min(a, x);
      y = Math.min(b, y);
      z = Math.min(c, z);
      X = Math.max(a, X);
      Y = Math.max(b, Y);
      Z = Math.max(c, Z);
    }
  const position: Vec3 = [(x + X) / 2, (y + Y) / 2, (z + Z) / 2];
  for (const m of piece.meshes)
    for (let i = 0; i < m.positions.length; i++) {
      m.positions[i] = at(m.positions, i) - at(position, i % 3);
    }
  const r = () => random() * 2 - 1;
  const size = Math.hypot(X - x, Y - y, Z - z) / scale;
  const extent = (scale * (0.016 + force * 0.026)) / (1 + 3 * size);
  const bias = offset(sub(position, hit.point), hit.normal, scale * 0.018);
  const direction = unit(offset(bias, [r(), r(), r()], scale * 0.008));
  const rate = (0.14 + force * 0.22) / (1 + 5 * size);
  return {
    meshes: piece.meshes,
    sources: piece.sources,
    position,
    velocity: offset([0, 0, 0], direction, extent),
    spin: [r() * rate, r() * rate, r() * rate],
  };
}
/** @param input - Two phases of a private geometry transaction.
 * @param hit - Query event. @param force - Normalized visual intensity.
 * @param revision - Local serial for deterministic spin.
 * @returns Detached visual groups and the actual separated structural face
 * count before visual filtering. Only the unpublished next draws are changed. */
export function separate(
  input: SeparationInput,
  hit: FractureHit,
  force: number,
  revision: number,
) {
  const { original, pages, next, current, profiles, dropped, drafts, scale } = input;
  const pieces = new Map<string | number, Piece>();
  function structural() {
    const passengers = unmounted(profiles);
    const { tags, carriers } = split(input, passengers.size > 0);
    releaseMounts(input, tags);
    if (carriers && passengers.size) releasePassengers(input, tags, carriers, passengers);
    return tags;
  }
  // Enclosure fixtures never participate in the global carrier survey.
  // The two modes are exclusive at admission, not chosen by an asset ID.
  const sites = input.localFixtures ? fixtureCuts(input, input.localFixtures) : undefined;
  const tags = sites?.tags ?? structural();
  const sections = bindLining(sites ? { ...input, anchoredBacking: true } : input, tags);
  let total = 0;
  function append(id: string | number, draw: number, mesh: GalleryMesh) {
    const n = mesh.indices.length / 3;
    if (!n) return;
    total += n;
    if (total > 120000) throw new RangeError("Detached face budget exceeded");
    const piece = pieces.get(id) ?? { meshes: [], sources: [], area: 0, faces: 0 };
    piece.sources.push(draw);
    piece.meshes.push(mesh);
    piece.faces += n;
    // Visible material area prioritizes broad plates over tiny highly
    // tessellated accessories, without assuming closed manifold volume.
    for (let k = 0; k < mesh.indices.length; k += 3) {
      const a = at(mesh.indices, k) * 3,
        b = at(mesh.indices, k + 1) * 3,
        c = at(mesh.indices, k + 2) * 3,
        p = mesh.positions;
      const x = at(p, b) - at(p, a),
        y = at(p, b + 1) - at(p, a + 1),
        z = at(p, b + 2) - at(p, a + 2);
      const X = at(p, c) - at(p, a),
        Y = at(p, c + 1) - at(p, a + 1),
        Z = at(p, c + 2) - at(p, a + 2);
      piece.area += Math.hypot(y * Z - z * Y, z * X - x * Z, x * Y - y * X) / 2;
    }
    pieces.set(id, piece);
  }
  for (const [draw, map] of tags) {
    const groups = new Map<number, Page[]>();
    for (const page of at(current, draw)) {
      let first = page.first;
      while (first < page.end) {
        const id = Math.max(0, at(map, first / 3));
        let end = first + 3;
        while (end < page.end && id === Math.max(0, at(map, end / 3))) end += 3;
        const list = groups.get(id) ?? [];
        list.push({ ...page, first, end });
        groups.set(id, list);
        first = end;
      }
    }
    const m = at(next, draw);
    next[draw] = project(m, groups.get(0) ?? [], empty, none);
    for (const [id, list] of groups) if (id) append(id, draw, project(m, list, empty, none));
  }
  // Distinguish structural triangles removed by the graph from reassigning
  // an old cosmetic lining. The publication guard runs before the renderer.
  const releasedFaces = total;
  for (const [id, mesh] of sections) append(id, input.stockCount, mesh);
  // Explicit support loss is independent of a cut through connected stock.
  // Reuse the surviving subset of a dropped assembly, excluding the actual
  // missing polygons; collapse its attachment chain into a single group.
  if (!sites && dropped.size) {
    const owner = new Map<string, string>();
    for (const part of dropped) {
      const link = profiles.get(part)?.supports?.find((s) => dropped.has(s));
      owner.set(part, link ? (owner.get(link) ?? link) : part);
    }
    for (const [i, list] of pages.entries()) {
      const groups = new Map<string, Page[]>();
      for (const page of list) {
        const id = owner.get(page.range.part);
        if (!id) continue;
        const out = groups.get(id) ?? [];
        out.push(page);
        groups.set(id, out);
      }
      for (const [id, out] of groups)
        append(id, i, project(at(original, i), out, drafts.get(i) ?? empty, none));
    }
  }
  const random = jitter(revision * 8388593 + 131);
  const selected = Array.from(pieces.values())
    // Tiny detachable fittings already feed the bounded chip stream.
    // A persistent transform is reserved for genuinely broad surfaces,
    // not every tiny mounting tab, lamp or hinge intersected by the cut.
    .filter((p) => p.area >= scale * scale * (sites ? 0.000025 : 0.001))
    .sort((a, b) => b.area - a.area)
    .slice(0, 8);
  if (!sites) return { releasedFaces, detached: selected.map((p) => free(p, hit, scale, force, random)) };
  const levels = new Map<Piece, number>();
  for (const [id, level] of sites.floors) {
    const piece = pieces.get(id);
    if (piece) levels.set(piece, level);
  }
  return { releasedFaces, detached: selected.map((p) => {
    const supportY = levels.get(p);
    return { ...free(p, hit, scale, force, random), ...(supportY !== undefined && { supportY }) };
  }) };
}
