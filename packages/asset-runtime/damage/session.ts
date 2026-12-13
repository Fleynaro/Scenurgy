import { finiteTriple } from "./geometry";
import type { FractureComponent, GalleryMesh, GalleryModel } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { profilesFor, admitDraws } from "./admission";
import { Ejecta, expose } from "./debris";
import { at } from "./geometry";
import { project, SectionStock } from "./projection";
import { carve, stampAt, type Cut, type Stamp } from "./section";
import { envelope, Release } from "./support";
import { nearest, overlaps, survey } from "./survey";
import type { FractureDelta, FractureHit, GalleryDamageSession } from "./types";

/** @param model - Immutable opt-in Gallery build. @returns One worker-owned
 * damage instance, independent of its source and every other instance.
 * No pre-tessellation, renderer references or World mutations. */
export function createGalleryDamageSession(model: GalleryModel): GalleryDamageSession {
  if (!model.fracture) throw new RangeError("No fracture recipe for this model");
  const { scale } = model.fracture;
  const { profiles, dependents } = profilesFor(model.fracture);
  let meshes = [...model.meshes];
  const stockCount = meshes.length;
  admitDraws(meshes);
  let pages = meshes.map((m) => (m.background ? [] : survey(m, profiles)));
  let parts = envelope(pages, stockCount);
  if (parts.size !== profiles.size || !parts.size)
    throw new RangeError("Unbound fracture component");
  let revision = 0;
  const response = (part: string): FractureComponent => {
    const profile = profiles.get(part);
    if (!profile) throw new RangeError("Unknown fracture component");
    return profile;
  };
  function pick(origin: Vec3, direction: Vec3, maxDistance = Infinity) {
    const hit = nearest(meshes, pages, origin, direction, maxDistance);
    return hit ? { ...hit, revision } : undefined;
  }
  function impact(hit: FractureHit, intensity: number, radiusScale = 1): FractureDelta {
    if (
      hit.revision !== revision ||
      !finiteTriple(hit.point) ||
      !(Math.abs(Math.hypot(...hit.normal) - 1) < 1e-5) ||
      !finiteTriple(hit.normal) ||
      !(intensity >= 0 && intensity <= 1) ||
      !(radiusScale >= 0.25 && radiusScale <= 2) ||
      !at(pages, hit.mesh).some(
        (p) => p.range.part === hit.part && overlaps(p, hit.point, scale * 1e-6),
      )
    )
      throw new RangeError("Invalid or outdated fracture contact");
    if (intensity === 0) return { debris: [], changed: [], radius: 0, removed: 0 };
    const radius = scale * (0.008 + 0.067 * intensity) * radiusScale;
    const stamps = new Map<string, Stamp>();
    const drafts = new Map<number, Map<number, Cut>>();
    const release = new Release(parts, intensity);
    let cutCount = 0,
      corners = 0;
    // Local search always uses the latest surviving geometry.
    for (const [index, list] of pages.entries()) {
      const mesh = at(meshes, index);
      for (const page of list) {
        if (!overlaps(page, hit.point, 1.85 * radius)) continue;
        const c = response(page.range.part);
        let stamp = stamps.get(c.part);
        if (!stamp) {
          stamp = stampAt(hit, c, radius, intensity, revision + 1);
          stamps.set(c.part, stamp);
        }
        for (let i = page.first; i < page.end; i += 3) {
          const cut = carve(mesh, i, stamp);
          if (!cut) continue;
          // A giant coincident stack may split into many strips per face.
          // Bound scratch space during clipping, not only final GPU vertices.
          corners += cut.inside.length;
          for (const poly of cut.retained) corners += poly.length;
          if (++cutCount > 100000 || corners > 450000)
            throw new RangeError("Fracture edit budget exceeded");
          let byFace = drafts.get(index);
          if (!byFace) {
            byFace = new Map();
            drafts.set(index, byFace);
          }
          byFace.set(i, cut);
          if (index < stockCount) release.record(c, cut);
        }
      }
    }
    release.propagate(profiles, dependents);
    const stock = new SectionStock(),
      ejecta = new Ejecta(revision + 1, hit, radius, intensity);
    const next = [...meshes],
      updated = [...pages];
    let removed = 0;
    for (const [index, list] of pages.entries()) {
      const mesh = at(meshes, index);
      const edits = drafts.get(index);
      if (!edits && !list.some((page) => release.dropped.has(page.range.part))) continue;
      for (const page of list) {
        const detached = release.dropped.has(page.range.part);
        if (detached) removed += (page.end - page.first) / 3;
        if (!edits) continue;
        const c = response(page.range.part);
        for (let i = page.first; i < page.end; i += 3) {
          const cut = edits.get(i);
          if (!cut) continue;
          if (!detached) removed++;
          // Removing an older lining must never regrow it beneath a hole.
          if (index < stockCount && !detached) expose(stock, cut, c);
          if (stock.positions.length > 450000)
            throw new RangeError("Fracture lining budget exceeded");
          ejecta.sample(mesh, cut);
        }
      }
      next[index] = project(mesh, list, edits ?? new Map<number, Cut>(), release.dropped);
    }
    if (stock.positions.length) next[stockCount] = stock.finish(next[stockCount]);
    const changed: { index: number; mesh: GalleryMesh }[] = [];
    let faces = 0,
      vertices = 0;
    for (const [index, mesh] of next.entries()) {
      faces += mesh.indices.length / 3;
      vertices += mesh.positions.length / 3;
      if (faces > 450000 || vertices > 1500000)
        throw new RangeError("Fracture session geometry budget exceeded");
      if (mesh === meshes[index]) continue;
      updated[index] = survey(mesh, profiles);
      changed.push({ index, mesh });
    }
    // Atomic publication: refusal leaves the previous revision usable.
    const debris = ejecta.emit();
    parts = envelope(updated, stockCount);
    meshes = next;
    pages = updated;
    revision++;
    return { changed, debris, radius, removed };
  }
  return {
    scale,
    pick,
    impact,
    get meshes() {
      return meshes;
    },
  };
}
