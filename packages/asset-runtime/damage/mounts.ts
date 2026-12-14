import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { face, touches, type Facet } from "./contact";
import { at } from "./geometry";
import { MAX_CARRIER_FACETS, type SeparationInput } from "./islands";
import { tree } from "./joins";
import type { Page } from "./survey";

type DrawPage = readonly [number, Page];
type Tags = Map<number, Int32Array>;

/** Authored mechanical fittings can have several disjoint render shells. Treat
 * their actual joint as the witness, not an arbitrary shard of their finish
 * and not the existence of any geometry with the supporting owner's ID. */
export function releaseMounts(input: SeparationInput, tags: Tags): void {
  const { profiles, dropped, drafts, original, pages, next, current, scale } = input;
  const mounts = Array.from(profiles.values()).filter(
    (p) => p.contactMount && !dropped.has(p.part),
  );
  if (!mounts.length) return;
  const watched = new Set<string>();
  for (const mount of mounts) {
    watched.add(mount.part);
    for (const support of mount.supports ?? []) watched.add(support);
  }
  const before = new Map<string, DrawPage[]>(),
    after = new Map<string, DrawPage[]>(),
    touched = new Set<string>();
  function index(lists: readonly Page[][], into: Map<string, DrawPage[]>, old: boolean) {
    for (let draw = 0; draw < input.stockCount; draw++) {
      const edits = old ? drafts.get(draw) : undefined;
      for (const page of at(lists, draw)) {
        const { part } = page.range;
        if (!watched.has(part)) continue;
        const records = into.get(part) ?? [];
        records.push([draw, page]);
        into.set(part, records);
        if (edits && !touched.has(part))
          for (let k = page.first; k < page.end; k += 3)
            if (edits.has(k)) {
              touched.add(part);
              break;
            }
      }
    }
  }
  index(pages, before, true);
  index(current, after, false);
  const epsilon = scale * 0.00000035;
  const assigned = new Map<string, number>();
  let serial = MAX_CARRIER_FACETS + 1; // Disjoint ID space from the geometric islands.
  function facetsFor(meshes: readonly GalleryMesh[], entries: readonly DrawPage[]) {
    const facets: Facet[] = [];
    for (const [draw, page] of entries)
      for (let k = page.first; k < page.end; k += 3) {
        const f = face(at(meshes, draw), draw, k, page.range.part);
        if (f) facets.push(f);
        if (facets.length > 16000) throw new RangeError("Fracture mount facet budget exceeded");
      }
    return facets;
  }
  function contacts(support: Facet[], child: Facet[], live: boolean) {
    const result = { fixed: false, group: 0 };
    if (!support.length || !child.length) return result;
    const bounds = tree(
      support,
      Int32Array.from({ length: support.length }, (_, i) => i),
    );
    for (const f of child) {
      if (result.fixed) break;
      bounds.visit(f, epsilon, (i) => {
        if (result.fixed) return;
        const b = at(support, i);
        if (!touches(f, b, epsilon)) return;
        const g = live ? (assigned.get(b.part) ?? tags.get(b.draw)?.[b.offset / 3] ?? 0) : 0;
        if (g <= 0) result.fixed = true;
        else if (!result.group || g < result.group) result.group = g;
      });
    }
    return result;
  }
  for (const mount of mounts) {
    const supports = mount.supports ?? [];
    if (
      !touched.has(mount.part) &&
      !supports.some(
        (s) =>
          touched.has(s) ||
          dropped.has(s) ||
          after.get(s)?.some(([draw, page]) => {
            const map = tags.get(draw);
            return map?.subarray(page.first / 3, page.end / 3).some((id) => id > 0);
          }),
      )
    )
      continue;
    const child = facetsFor(next, after.get(mount.part) ?? []);
    if (!child.length) continue;
    const liveSupport = supports.flatMap((s) => facetsFor(next, after.get(s) ?? []));
    const live = contacts(liveSupport, child, true);
    if (live.fixed) continue;
    if (live.group) {
      assigned.set(mount.part, live.group);
      continue;
    }
    const previous = contacts(
      supports.flatMap((s) => facetsFor(original, before.get(s) ?? [])),
      facetsFor(original, before.get(mount.part) ?? []),
      false,
    );
    if (previous.fixed) assigned.set(mount.part, serial++);
  }
  followMounts(input, tags, assigned);
}

/** @param input - Published owners, live pages and authored dependency graph.
 * @param tags - Output assignments. @param assigned - Only WHOLE mounts
 * already moving. A partly split owner cannot claim a remote installation.
 * @returns Nothing. Traverse the same DAG for authored and inferred parents. */
export function followMounts(input: SeparationInput, tags: Tags, assigned: Map<string, number>) {
  if (!assigned.size) return;
  const { profiles, dependents, dropped, current, next } = input;
  // Keep glazing, lights and other attached details with the rigid fitting
  // unless another live support is still holding them to the assembly.
  for (const [parent, group] of assigned)
    for (const child of dependents.get(parent) ?? []) {
      if (assigned.has(child) || dropped.has(child)) continue;
      if (profiles.get(child)?.supports?.every((s) => assigned.has(s) || dropped.has(s)))
        assigned.set(child, group);
    }
  for (const [i, list] of current.entries()) {
    if (i === input.stockCount) continue; // Lining follows a measured surviving rim.
    let map = tags.get(i);
    for (const page of list) {
      const group = assigned.get(page.range.part);
      if (!group) continue;
      map ??= new Int32Array(at(next, i).indices.length / 3);
      map.fill(group, page.first / 3, page.end / 3);
    }
    if (map) tags.set(i, map);
  }
}
