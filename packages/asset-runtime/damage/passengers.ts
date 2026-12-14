import type { Vec3 } from "@scenurgy/contracts";
import type { FractureComponent } from "@scenurgy/asset-sdk";
import { bearing, face, touches, type Facet } from "./contact";
import { at } from "./geometry";
import { MAX_CARRIER_FACETS, type SeparationInput, type split } from "./islands";
import { boundsTree, label, overlap } from "./joins";
import { followMounts } from "./mounts";
import type { Page } from "./survey";

type Carriers = NonNullable<ReturnType<typeof split>["carriers"]>;
type Tags = Map<number, Int32Array>;
interface Layer {
  readonly current: Facet[];
  readonly history: Facet[];
}
function layer(): Layer {
  return { current: [], history: [] };
}

/** @param profiles - Builder responses for the active model.
 * @returns Only secondary stock with no declared mount. No inferred
 * load path exists at all for local-only recipes without a root. */
export function unmounted(profiles: SeparationInput["profiles"]) {
  const candidates = new Map<string, FractureComponent>();
  let root = false;
  for (const p of profiles.values()) {
    if (p.structure === "root") root = true;
    else if (p.structure !== "carrier" && !p.supports?.length) candidates.set(p.part, p);
  }
  if (!root) candidates.clear();
  return candidates;
}

/** @param input - Exact unpublished revision and the faces it replaced.
 * @param tags - Prior structural and mechanical releases; read only as
 * witnesses. Passengers cannot join those bodies or change their decisions.
 * @param carriers - Rooted structural survey from this cut.
 * @param candidates - Unmarked fittings, and explicit trim as leaves.
 * @returns Nothing. A new tag removes stock from subsequent picks and
 * shares the same motion as its surviving mount, if there still is one. */
export function releasePassengers(
  input: SeparationInput,
  tags: Tags,
  carriers: Carriers,
  candidates: ReadonlyMap<string, FractureComponent>,
) {
  const { next, stockCount, pages, current, original, drafts, dropped, scale } = input;
  const gap = scale * 0.00001;
  const stock = layer(),
    trim = layer(),
    edges = layer();
  const select = (part: string) => (candidates.get(part)?.structure === "trim" ? trim : stock);
  const queue = new Set<number>(),
    boxes: (Page & { center: Vec3; draw: number })[] = [];
  // A page touches at most 32 triangles. Start at the actual edit or
  // moving support and flood candidate page bounds, not every face in the
  // model nor just a radius (a long, thin passenger can extend far away).
  for (let draw = 0; draw < stockCount; draw++)
    for (const page of at(current, draw))
      if (candidates.has(page.range.part)) {
        const { lo, hi } = page;
        boxes.push({
          ...page,
          draw,
          center: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2],
        });
      }
  if (!boxes.length) return;
  const index = boundsTree(boxes, Int32Array.from(boxes.keys()));
  const enqueue = (i: number) => queue.add(i);
  let remaining = MAX_CARRIER_FACETS;
  function collect(draw: number, page: Page, old: boolean) {
    const part = page.range.part,
      edits = drafts.get(draw),
      lost = dropped.has(part);
    const group = draw === stockCount ? edges : select(part);
    for (let k = page.first; k < page.end; k += 3) {
      if (old && !lost && !edits?.has(k)) continue;
      const f = face(at(old ? original : next, draw), draw, k, part);
      if (!f) continue;
      if (--remaining < 0) throw new RangeError("Fracture passenger budget exceeded");
      if (old) index.visit(f, gap, enqueue);
      (old ? group.history : group.current).push(f);
    }
  }
  for (let draw = 0; draw < stockCount; draw++)
    for (const page of at(pages, draw))
      if (candidates.has(page.range.part) && (drafts.has(draw) || dropped.has(page.range.part)))
        collect(draw, page, true);
  const supports: Facet[] = [],
    status: number[] = [];
  // Each entry is either an old witness (-1), fixed (0) or moving (>0).
  // The geometric solver has already settled load-bearing connectivity.
  for (const [i, f] of carriers.facets.entries()) {
    if (!carriers.anchored.has(at(carriers.before, i))) continue;
    const group = i >= carriers.live ? -1 : Math.max(0, tags.get(f.draw)?.[f.offset / 3] ?? 0);
    if (group) index.visit(f, gap, enqueue);
    supports.push(f);
    status.push(group);
  }
  if (!queue.size || !supports.length) return;
  for (const i of queue) index.visit(at(boxes, i), gap, enqueue);
  for (const i of queue) {
    const page = at(boxes, i);
    collect(page.draw, page, false);
  }

  let serial = MAX_CARRIER_FACETS + input.profiles.size + 1;
  const moved = new Map<string, number>();
  function assign(group: Layer, leaf: boolean, lining = false) {
    const faces = group.current,
      live = faces.length;
    if (!live && !group.history.length) return;
    for (const f of group.history) faces.push(f);
    // Only an unclassified extension can carry another unclassified part.
    // Decorative coverings may follow it but may never reattach it.
    const { box, before, after } = label(faces, live, gap, (a, b) => {
      if (a.part === b.part) return touches(a, b, scale * 0.00000035);
      return !leaf && bearing(a, b, gap);
    });
    // Restrict each triangle BVH to this reachable region. Hundreds of
    // thousands of remote anchored triangles need no second tree.
    const nearby = Int32Array.from(supports.keys()).filter((i) =>
      overlap(at(supports, i), box, gap),
    );
    const bounds = boundsTree(supports, nearby);
    const mounted = new Set<number>(),
      route = new Map<number, number>();
    for (const [i, f] of faces.entries()) {
      const parent = at(before, i),
        id = i < live ? at(after, i) : -1;
      if (id >= 0 ? route.get(id) === 0 : mounted.has(parent)) continue;
      bounds.visit(f, gap, (j) => {
        const support = at(supports, j);
        if (lining && support.part !== f.part) return;
        if (!bearing(f, support, gap)) return;
        mounted.add(parent);
        const tag = at(status, j);
        if (id >= 0 && tag >= 0) route.set(id, Math.min(tag, route.get(id) ?? Infinity));
      });
    }
    for (const [i, f] of faces.entries()) {
      if (!mounted.has(at(before, i))) continue;
      let tag = -1;
      if (i < live) {
        const id = at(after, i);
        tag = route.get(id) ?? serial++;
        route.set(id, tag);
        if (tag > 0) {
          if (!lining) moved.set(f.part, tag);
          const map = tags.get(f.draw) ?? new Int32Array(at(next, f.draw).indices.length / 3);
          map[f.offset / 3] = tag;
          tags.set(f.draw, map);
        }
      }
      if (!lining) {
        supports.push(f);
        status.push(tag);
      }
    }
  }
  assign(stock, false);
  assign(trim, true);
  // Section walls are passive passengers of their own surviving rim, never
  // a new bridge across the opening. Keep their entire connected patch.
  if (moved.size) {
    for (const page of current[stockCount] ?? [])
      if (moved.has(page.range.part)) collect(stockCount, page, false);
    assign(edges, true, true);
    // A whole inferred mount can carry named detail (even a light with a
    // deliberate air gap). A remote surviving patch or another release
    // group with the same name vetoes this owner-wide shortcut.
    for (let draw = 0; draw < stockCount; draw++) {
      const map = tags.get(draw);
      for (const page of at(current, draw)) {
        const id = page.range.part,
          tag = moved.get(id);
        if (
          tag &&
          (!input.dependents.has(id) ||
            !map ||
            map.subarray(page.first / 3, page.end / 3).some((g) => g !== tag))
        )
          moved.delete(id);
      }
    }
    followMounts(input, tags, moved);
  }
}
