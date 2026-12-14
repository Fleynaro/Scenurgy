import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { type Facet, face, touches } from "./contact";
import { at } from "./geometry";
import { type SeparationInput, MAX_CARRIER_FACETS } from "./islands";
import { boundsTree, label, overlap } from "./joins";
import { project } from "./projection";
import type { Page } from "./survey";

interface BearingPage extends Page {
  readonly draw: number;
  readonly center: Vec3;
  facets?: Facet[];
}

/** Resolve the *whole* surviving lining after all source faces have their
 * final destinations. A lip's inner triangle rarely reaches its rim itself.
 * Conversely a nearby nozzle, a single corner or a remote panel with the
 * same semantic ID is not a rim. Never put lining in the carrier graph.
 * @param input - Unpublished stock, including earlier (possibly cut) lining.
 * @param tags - Final source motion: absent or nonpositive stays fixed.
 * @returns Cross sections travelling with released stock. The remaining
 * lining replaces the fixed draw in-place. Unsupported caps are discarded,
 * not converted into physical debris with a trajectory of their own. */
export function bindLining(
  input: Pick<SeparationInput, "current" | "stockCount" | "profiles" | "scale" | "next"> & {
    readonly anchoredBacking?: boolean;
  },
  tags: ReadonlyMap<number, Int32Array>,
) {
  const { current, stockCount, profiles, scale, next } = input;
  const lining = next[stockCount];
  const released = new Map<number, GalleryMesh>();
  if (!lining?.indices.length) return released;
  if (lining.indices.length / 3 > MAX_CARRIER_FACETS)
    throw new RangeError("Fracture section attachment budget exceeded");
  const walls: Facet[] = [];
  const sheets = at(current, stockCount);
  for (const page of sheets)
    for (let k = page.first; k < page.end; k += 3) {
      const f = face(lining, stockCount, k, page.range.part);
      if (f) walls.push(f);
    }
  // The shared solid has a single cutter across its facing skins. Applied
  // fittings have independent gauges and cut profiles, hence separate rims.
  const same = (a: string, b: string) =>
    a === b || (profiles.get(a)?.solid === true && profiles.get(b)?.solid === true);
  const eps = scale * 0.00000035;
  const { after, box } = label(
    walls,
    walls.length,
    eps,
    (a, b, t) => same(a.part, b.part) && touches(a, b, t),
  );
  const pages: BearingPage[] = [];
  for (let draw = 0; draw < stockCount; draw++)
    for (const page of at(current, draw)) {
      if (!overlap(page, box, eps)) continue;
      const { lo, hi } = page;
      pages.push({
        ...page,
        draw,
        center: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2],
      });
    }
  // Index cheap bounds first. A page covers at most 32 triangles, resolved
  // at most once and only on a candidate seam, never on every render frame.
  const index = boundsTree(pages, Int32Array.from(pages.keys()));
  const support = new Map<number, number>();
  let remaining = MAX_CARRIER_FACETS;
  for (const [i, f] of walls.entries()) {
    const id = at(after, i);
    if (support.get(id) === 0) continue;
    // The provider reserves a real substrate behind these stationary
    // panels. Even if all of the visible paint disappears, its inset
    // surface remains rooted. Glass and unsupported caps still need a rim.
    if (input.anchoredBacking && profiles.get(f.part)?.recessDepth !== undefined) {
      support.set(id, 0);
      continue;
    }
    index.visit(f, eps, (j) => {
      if (support.get(id) === 0) return;
      const p = at(pages, j);
      if (!same(f.part, p.range.part)) return;
      if (!p.facets) {
        p.facets = [];
        for (let k = p.first; k < p.end; k += 3) {
          if (--remaining < 0) throw new RangeError("Fracture lining witness budget exceeded");
          const s = face(at(next, p.draw), p.draw, k, p.range.part);
          if (s) p.facets.push(s);
        }
      }
      for (const s of p.facets) {
        index.charge();
        if (!overlap(f, s, eps) || !touches(f, s, eps)) continue;
        const g = Math.max(0, tags.get(p.draw)?.[s.offset / 3] ?? 0);
        // If one side is stationary, retain its closed wall rather than
        // tearing it open. Stable group order breaks moving-only ties.
        support.set(id, Math.min(g, support.get(id) ?? Infinity));
        if (!g) return;
      }
    });
  }
  if (
    walls.length === lining.indices.length / 3 &&
    walls.every((_, i) => support.get(at(after, i)) === 0)
  )
    return released;
  // Zero is real evidence of a retained rim. Unknown is NOT zero: that
  // distinction removes detached old caps even on a cut with no new split.
  const destinations = new Int32Array(lining.indices.length / 3).fill(-1);
  for (const [i, f] of walls.entries())
    destinations[f.offset / 3] = support.get(at(after, i)) ?? -1;
  const groups = new Map<number, Page[]>();
  for (const page of sheets) {
    let first = page.first;
    while (first < page.end) {
      const id = at(destinations, first / 3);
      let end = first + 3;
      while (end < page.end && at(destinations, end / 3) === id) end += 3;
      if (id >= 0) {
        const list = groups.get(id) ?? [];
        list.push({ ...page, first, end });
        groups.set(id, list);
      }
      first = end;
    }
  }
  const view = (list: Page[]) => project(lining, list, new Map(), new Set());
  next[stockCount] = view(groups.get(0) ?? []);
  for (const [id, list] of groups) if (id) released.set(id, view(list));
  return released;
}
