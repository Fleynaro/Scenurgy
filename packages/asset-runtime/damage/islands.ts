import type { FractureComponent, GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { face, type Facet } from "./contact";
import { at, vertex } from "./geometry";
import { label, tree } from "./joins";
import type { Cut } from "./section";
import type { Page } from "./survey";

export interface SeparationInput {
  /** Only a fixed display may contain bounded independent fixture domains. */
  readonly localFixtures?: ReadonlySet<string>;
  readonly original: readonly GalleryMesh[];
  readonly pages: readonly Page[][];
  readonly stockCount: number;
  readonly profiles: ReadonlyMap<string, FractureComponent>;
  readonly dependents: ReadonlyMap<string, string[]>;
  readonly dropped: ReadonlySet<string>;
  readonly drafts: ReadonlyMap<number, ReadonlyMap<number, Cut>>;
  readonly next: GalleryMesh[];
  readonly current: Page[][];
  readonly scale: number;
}
export const MAX_CARRIER_FACETS = 160000;

interface Group {
  parent: number;
  area: number;
  root: number;
  fixed: boolean;
}

/** @param input - Live geometry and prior local witnesses.
 * @param query - Keep the rooted carrier evidence for passive stock.
 * @returns Per-draw triangle assignments: zero remains with the original
 * assembly. A previous edge/area connection must cease to exist before
 * any new split can be reported; a hole alone does not imply separation. */
export function split(input: SeparationInput, query: boolean) {
  const {
    original,
    pages,
    stockCount,
    profiles,
    dependents,
    dropped,
    drafts,
    next,
    current,
    scale,
  } = input;
  const facets: Facet[] = [];
  function collect(meshes: readonly GalleryMesh[], lists: readonly Page[][], prior: boolean) {
    for (let i = 0; i < stockCount; i++) {
      const edits = drafts.get(i),
        m = at(meshes, i);
      for (const page of at(lists, i)) {
        const part = page.range.part,
          kind = profiles.get(part)?.structure;
        if (kind !== "carrier" && kind !== "root") continue;
        const released = dropped.has(part);
        if (prior && !edits && !released) continue;
        for (let k = page.first; k < page.end; k += 3) {
          if (prior && !released && !edits?.has(k)) continue;
          const f = face(m, i, k, part);
          if (f) facets.push(f);
          if (facets.length > MAX_CARRIER_FACETS)
            throw new RangeError("Fracture carrier budget exceeded");
        }
      }
    }
  }
  const tags = new Map<number, Int32Array>();
  collect(next, current, false);
  const live = facets.length;
  collect(original, pages, true);
  if (!facets.length || (!query && (!live || facets.length === live)))
    return { tags, carriers: undefined };
  const { after, before } = label(facets, live, scale * 0.00000035);
  const area = new Map<number, Group>(),
    winner = new Map<number, number>(),
    fixedParents = new Set<number>();
  for (let i = 0; i < live; i++) {
    const id = at(after, i),
      f = at(facets, i);
    const g = area.get(id) ?? { parent: at(before, i), area: 0, root: 0, fixed: false };
    g.area += f.area;
    const profile = profiles.get(f.part);
    if (profile?.structure === "root") g.root += f.area;
    if (profile?.fixed) {
      g.fixed = true;
      fixedParents.add(g.parent);
    }
    area.set(id, g);
  }
  // Prefer the largest surviving authored root surface, then largest
  // carrier. Stable face order breaks ties. Distinct intact groups never
  // compete against one another merely because they share an owner ID.
  for (const [id, g] of area) {
    const prior = winner.get(g.parent),
      old = prior === undefined ? undefined : area.get(prior);
    if (!old || g.root > old.root || (g.root === old.root && g.area > old.area))
      winner.set(g.parent, id);
  }
  // Without a route to a declared root *before* this cut, a loose plate
  // is not evidence that the actual assembly broke. In particular, a
  // decorative submesh may carry the same ID as a load-bearing column.
  const anchored = new Set<number>();
  for (const [i, f] of facets.entries())
    if (profiles.get(f.part)?.structure === "root") anchored.add(at(before, i));
  // Hold the existing evidence through the passenger pass only. Do not
  // infer a support from a disconnected patch with a shared carrier ID.
  const result = { tags, carriers: { facets, live, anchored, before } };
  // If a supported assembly had multiple real footings, both sides can
  // retain an independent grounded path after the joint is cut. A
  // single-winner policy would wrongly throw one foundation into space.
  const retained = (id: number, g: Group) =>
    fixedParents.has(g.parent) ? g.fixed : winner.get(g.parent) === id;
  const splitParents = new Set<number>();
  for (const [id, g] of area)
    if (anchored.has(g.parent) && !retained(id, g) && g.area >= scale * scale * 0.000025)
      splitParents.add(g.parent);
  if (!splitParents.size) return result;
  const moving = new Set<string>(),
    affected = new Set<string>(),
    fixed: number[] = [],
    free: number[] = [];
  const group = (i: number) => {
    const id = at(after, i),
      g = area.get(id);
    return g && !retained(id, g) ? id + 1 : 0;
  };
  for (let i = 0; i < live; i++) {
    if (!splitParents.has(at(before, i))) continue;
    (group(i) ? free : fixed).push(i);
    const f = at(facets, i);
    affected.add(f.part);
    if (group(i)) moving.add(f.part);
    const map = tags.get(f.draw) ?? new Int32Array(at(next, f.draw).indices.length / 3);
    // Negative values reserve the still-attached measured component so
    // cosmetic attachment resolution below cannot move a real carrier.
    map[f.offset / 3] = group(i) || -1;
    tags.set(f.draw, map);
  }
  // Only authored dependents and other patches of the affected owner can
  // follow it. Their nearest actual carrier face chooses which side; these
  // secondary surfaces never participate in the union itself.
  for (const part of moving)
    for (const child of dependents.get(part) ?? [])
      if (profiles.get(child)?.supports?.every((id) => moving.has(id) || dropped.has(id))) {
        moving.add(child);
        affected.add(child);
      }
  const loose = tree(facets, Int32Array.from(free)),
    principal = tree(facets, Int32Array.from(fixed));
  for (const [i, list] of current.entries()) {
    if (i === stockCount) continue; // The final lining pass uses actual rim contact.
    const m = at(next, i);
    let map = tags.get(i);
    for (const page of list)
      if (affected.has(page.range.part)) {
        for (let k = page.first; k < page.end; k += 3) {
          if (map?.[k / 3]) continue;
          const a = vertex(m, k),
            b = vertex(m, k + 1),
            c = vertex(m, k + 2);
          const centre: Vec3 = [
            (a[0] + b[0] + c[0]) / 3,
            (a[1] + b[1] + c[1]) / 3,
            (a[2] + b[2] + c[2]) / 3,
          ];
          // A detached feature cannot claim unrelated faces on the far
          // side of the model. Narrow-phase attachment uses point/triangle
          // distances, never just a panel centre or its bounding box.
          const reach = 0.045 * scale;
          const witness = loose.nearest(centre, reach * reach);
          if (witness.closest < 0) continue;
          if (principal.nearest(centre, witness.best + scale * scale * 1e-14).closest < 0) {
            const candidate = group(witness.closest);
            map ??= new Int32Array(m.indices.length / 3);
            map[k / 3] = candidate;
          }
        }
      }
    if (map?.some((value) => value > 0)) tags.set(i, map);
    else tags.delete(i);
  }
  return result;
}
