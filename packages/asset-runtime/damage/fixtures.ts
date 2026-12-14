import { footProbes } from "./foot-probes";
import { at } from "./geometry";
import { bearing, face, touches, type Facet } from "./contact";
import { boundsTree, label, overlap } from "./joins";
import type { SeparationInput } from "./islands";

// A mixed room may have hundreds of thousands of triangles, but furniture
// editing is strictly local. Every test below runs in the worker, never in
// the renderer. Charge even failed/degenerate candidate reads.
const siteBudget = 32,
  faceBudget = 32000;
const searchBudget = 48000;

/**
 * @param input - Same private transaction as the ordinary separation pass.
 * @param sites - Occurrences with a REAL intersected face, not every fixture
 * in an overlapping material draw. These keys only constrain the search.
 * @returns Tags for stock that HAD a contact path and has lost the last one.
 * In an anchored room there is no largest surviving half: both sides may
 * stay on different feet or both may leave together after a base disappears.
 */
export function fixtureCuts(input: SeparationInput, sites: ReadonlySet<string>) {
  if (sites.size > siteBudget) throw RangeError("Fixture occurrence budget exceeded");
  const { stockCount, profiles, current, original, pages, next, scale } = input;
  const tags = new Map<number, Int32Array>();
  const floors = new Map<number, number>();
  const facets: Facet[] = [];
  let budget = faceBudget;
  const eps = scale * 0.000001;
  function push(f: Facet) {
    if (--budget < 0) throw RangeError("Fixture contact budget exceeded");
    facets.push(f);
  }

  function collect(prior: boolean) {
    const source = prior ? original : next,
      survey = prior ? pages : current;
    const members = new Map<string, Facet[]>();
    for (let draw = 0; draw < stockCount; draw++) {
      for (const page of at(survey, draw)) {
        const part = page.range.part,
          site = profiles.get(part)?.fixture;
        if (!site || !sites.has(site)) continue;
        const mesh = at(source, draw);
        const member = members.get(part) ?? [];
        members.set(part, member);
        for (let k = page.first; k < page.end; k += 3) {
          const f = face(mesh, draw, k, part);
          if (f) {
            member.push(f);
            push(f);
          }
        }
      }
    }
    footProbes(members, source, eps, push);
  }
  collect(false);
  const live = facets.length;
  if (!live) return { tags, floors };
  collect(true);
  // Only actual area/edge witnesses can join. Shared finish, close centres
  // and a common parent are insufficient; an isolated decorative surface
  // has no load path to lose. Restore the original local stock for "before".
  const { after, before, box } = label(facets, live, eps, (a, b, t) => {
    const left = profiles.get(a.part),
      right = profiles.get(b.part);
    if (left?.fixture !== right?.fixture) return false;
    if (a.part !== b.part && (left?.breakaway || right?.breakaway)) return false;
    if (a.draw < 0 || b.draw < 0) {
      const stock = a.draw < 0 ? b : a;
      if (stock.draw < 0 || (a.part !== b.part && stock.hi[1] - stock.lo[1] > t)) return false;
    }
    return touches(a, b, t);
  });
  const priorFloor = new Map<number, number>(),
    seated = new Set<number>();
  const index = boundsTree(facets, Int32Array.from(facets.keys()));
  let probes = searchBudget;
  // A group's authored "floor" is NOT a world plane. Seek evidence on
  // actual stationary backing under its feet. A shelf above, vertical
  // cladding, glazing, another chair or the new torn edge cannot anchor it.
  // Scan the existing page bounds, not any distant occurrence's vertices.
  for (let draw = 0; draw < stockCount; draw++) {
    for (const page of at(current, draw)) {
      if (!overlap(page, box, eps) || profiles.get(page.range.part)?.recessDepth === undefined)
        continue;
      for (let k = page.first; k < page.end; k += 3) {
        if (--probes < 0) throw RangeError("Fixture bearing budget exceeded");
        const floor = face(at(next, draw), draw, k, page.range.part);
        if (!floor || floor.hi[1] - floor.lo[1] > eps || !overlap(floor, box, eps)) continue;
        const y = floor.lo[1];
        index.visit(floor, eps, (i) => {
          const f = at(facets, i);
          if (
            f.draw < 0 ||
            profiles.get(f.part)?.breakaway ||
            Math.abs(f.lo[1] - y) > eps ||
            !touches(floor, f, eps)
          )
            return;
          const parent = at(before, i);
          priorFloor.set(parent, Math.min(y, priorFloor.get(parent) ?? Infinity));
          if (i < live) seated.add(at(after, i));
        });
      }
    }
  }
  // Pass two, with the structural graph already fixed: a faceplate
  // intentionally drawn a few millimetres proud of its host can follow
  // that host. It can never bridge a split, supply a floor or carry a
  // neighbour. Require a finite projected patch or a real shared edge
  // within this ONE occurrence. No centre/point attachment fallback.
  const mounts = new Map<number, number>(),
    route = new Map<number, number>();
  const clearance = Math.min(0.008, scale * 0.001);
  if (priorFloor.size)
    for (const [i, f] of facets.entries()) {
      const beforeId = at(before, i);
      if (f.draw < 0 || priorFloor.has(beforeId)) continue;
      const parent = i < live ? at(after, i) : -1;
      if (parent >= 0 && route.get(parent) === 0) continue;
      index.visit(f, clearance, (j) => {
        if (i < live !== j < live) return;
        const stock = at(facets, j),
          y = priorFloor.get(at(before, j));
        if (
          stock.draw < 0 ||
          y === undefined ||
          profiles.get(stock.part)?.fixture !== profiles.get(f.part)?.fixture
        )
          return;
        if (!bearing(f, stock, clearance)) return;
        mounts.set(beforeId, Math.min(y, mounts.get(beforeId) ?? Infinity));
        if (parent < 0) return;
        const load = at(after, j);
        route.set(parent, Math.min(route.get(parent) ?? Infinity, seated.has(load) ? 0 : load + 1));
      });
    }
  for (let i = 0; i < live; i++) {
    const remain = at(after, i),
      anchor = at(before, i),
      y = priorFloor.get(anchor) ?? mounts.get(anchor);
    if (y === undefined || seated.has(remain)) continue;
    const f = at(facets, i),
      id = route.get(remain) ?? remain + 1;
    if (f.draw < 0 || id === 0) continue;
    const map = tags.get(f.draw) ?? new Int32Array(at(next, f.draw).indices.length / 3);
    map[f.offset / 3] = id;
    tags.set(f.draw, map);
    floors.set(id, y);
  }
  return { tags, floors };
}
