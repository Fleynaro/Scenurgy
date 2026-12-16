import { SolidSection } from "./solid";
import { bindLining } from "./lining";
import { separate } from "./detached";
import { galleryContactRadius } from "@scenurgy/asset-sdk";
import { prepareBend } from "./deform";
import { finiteTriple } from "./geometry";
import type { FractureComponent, GalleryMesh, GalleryModel } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { independentAnchored, profilesFor, revisedFaces, revisedVertices } from "./admission";
import { admitStock } from "./windows";
import { Ejecta, expose } from "./debris";
import { at, dot, offset, sub } from "./geometry";
import { project, SectionStock } from "./projection";
import { carve, recessPerimeter, stampAt, type Cut, type Stamp } from "./section";
import { envelope, Release } from "./support";
import { nearest, overlaps, survey } from "./survey";
import type { FractureDelta, FractureHit, FracturePolicy, GalleryDamageSession } from "./types";

/** The latest chart is reusable only until another operation changes the
 * session revision. Earlier sites keep small pressure hints, never meshes. */
interface PressSite {
  readonly part: string;
  readonly center: Vec3;
  readonly normal: Vec3;
  readonly radius: number;
  readonly compression: number;
}
interface PressPose {
  readonly site: PressSite;
  readonly anchor: FractureHit;
  readonly depth: number;
  readonly warp: NonNullable<ReturnType<typeof prepareBend>>;
}

/** @param model - Immutable opt-in Gallery build. @returns One worker-owned
 * damage instance, independent of its source and every other instance.
 * No pre-tessellation, renderer references or World mutations. */
export function createGalleryDamageSession(model: GalleryModel): GalleryDamageSession {
  if (!model.fracture) throw new RangeError("No fracture recipe for this model");
  const recipe = model.fracture;
  const { scale } = recipe;
  const core = recipe.components.find((c) => c.solid);
  const materialChart = recipe.components.some((c) => c.coreKind !== undefined);
  const assembly = model.fracture.components.some((c) => c.structure === "root" || c.contactMount);
  const { profiles, dependents } = profilesFor(model.fracture);
  let meshes = [...model.meshes];
  const stockCount = meshes.length;
  const windows = admitStock(recipe, meshes);
  // A protected finish has reserved backing, not just a thin floating
  // face. In an anchored room its last exposed triangle may disappear
  // without consuming the substrate. Never apply this to a support graph.
  const anchoredBacking = independentAnchored(recipe);
  let pages = meshes.map((m) => (m.background ? [] : survey(m, profiles)));
  let parts = envelope(pages, stockCount);
  if (parts.size !== profiles.size || !parts.size)
    throw new RangeError("Unbound fracture component");
  let revision = 0;
  const recent: PressSite[] = [];
  let active: PressPose | undefined;
  const response = (part: string): FractureComponent => {
    const profile = profiles.get(part);
    if (!profile) throw new RangeError("Unknown fracture component");
    return profile;
  };
  function pick(origin: Vec3, direction: Vec3, maxDistance = Infinity) {
    const hit = nearest(meshes, pages, origin, direction, maxDistance);
    return hit ? { ...hit, revision } : undefined;
  }
  function validate(hit: FractureHit, intensity: number) {
    if (
      hit.revision !== revision ||
      !finiteTriple(hit.point) ||
      !(Math.abs(Math.hypot(...hit.normal) - 1) < 1e-5) ||
      !finiteTriple(hit.normal) ||
      !(intensity >= 0 && intensity <= 1) ||
      !at(pages, hit.mesh).some(
        (p) => p.range.part === hit.part && overlaps(p, hit.point, scale * 1e-6),
      )
    )
      throw new RangeError("Invalid or outdated fracture contact");
  }
  function deform(hit: FractureHit, intensity: number, areaScale = 1): FractureDelta {
    validate(hit, intensity);
    const radius = galleryContactRadius(scale, areaScale);
    const compliance = response(hit.part).dent ?? 0;
    const noChange = { changed: [], debris: [], radius, removed: 0 };
    if (!intensity) return noChange;
    if (!compliance || response(hit.part).fixed || response(hit.part).recessDepth !== undefined)
      return { ...noChange, reason: "rigid" };
    // Nearby picks on the existing contact's flat centre count as one
    // press. Require the same owner, face direction and contact area;
    // opposite skins and materially different footprints are independent.
    const old = recent.find((site) => {
      if (site.part !== hit.part || site.radius !== radius || dot(site.normal, hit.normal) < 0.9)
        return false;
      const delta = sub(hit.point, site.center);
      return dot(delta, delta) < (radius * 0.18) ** 2;
    });
    const pose = active && active.site === old ? active : undefined;
    const prior = old?.compression ?? 0;
    const reference = galleryContactRadius(scale) * compliance;
    // The axial falloff is monotone up to 0.54 radius. Further same-site
    // pressure holds that limit instead of folding through the back skin.
    const capacity = Math.min(0.54 * radius, 0.5 * reference);
    const more = Math.min(capacity - prior, reference * intensity * 0.27);
    if (more <= capacity * 1e-9) return { ...noChange, reason: "saturated" };
    const anchor = pose?.anchor ?? hit;
    const depth = (pose?.depth ?? 0) + more;
    const warp =
      pose?.warp ??
      prepareBend(
        meshes,
        windows?.select(meshes, pages, anchor.point, 1.6 * radius) ?? pages,
        anchor,
        radius,
        (part) => {
          const owner = response(part);
          return !owner.fixed && owner.recessDepth === undefined;
        },
      );
    if (!warp) return { ...noChange, reason: "rigid" };
    const result = publish(warp(depth), { radius, debris: [], removed: 0 });
    if (result.changed.length) {
      if (old) recent.splice(recent.indexOf(old), 1);
      const site = {
        part: hit.part,
        center: offset(anchor.point, anchor.normal, -depth),
        normal: anchor.normal,
        radius,
        compression: prior + more,
      };
      recent.unshift(site);
      if (recent.length > 64) recent.pop();
      active = { site, anchor, depth, warp };
    }
    return result;
  }
  /** @param hit - Measured current native contact.
   * @param intensity - Abstract visual depth [0,1].
   * @param radiusScale - Relative footprint, not a gameplay quantity.
   * @param policy - Optional local proof required before installing the prepared revision.
   * @returns Only committed draw deltas; a retained assembly is unchanged. */
  function impact(hit: FractureHit, intensity: number, radiusScale = 1, policy?: FracturePolicy): FractureDelta {
    validate(hit, intensity);
    if (!(radiusScale >= 0.25 && radiusScale <= 2)) throw new RangeError("Invalid fracture extent");
    if (intensity === 0) return { debris: [], changed: [], radius: 0, removed: 0 };
    const radius = scale * (0.008 + 0.067 * intensity) * radiusScale;
    const stamps = new Map<string, Stamp>();
    // One geometric stamp for the connected stock, regardless of where
    // different builders split its paint or assign support identities.
    const primary = response(hit.part);
    if (primary.fixed || (primary.recessDepth !== undefined && hit.mesh >= stockCount))
      return { debris: [], changed: [], radius, removed: 0 };
    const bulk = core
      ? new SolidSection(
          stampAt(hit, primary.solid ? primary : core, radius, intensity, revision + 1),
        )
      : undefined;
    const local = windows?.select(meshes, pages, hit.point, 1.85 * radius) ?? pages;
    const drafts = new Map<number, Map<number, Cut>>();
    const fixtures = new Set<string>();
    const release = new Release(parts, intensity);
    let cutCount = 0,
      corners = 0;
    // Local search always uses the latest surviving geometry.
    for (const [index, list] of local.entries()) {
      const mesh = at(meshes, index);
      for (const page of list) {
        if (!overlaps(page, hit.point, 1.85 * radius)) continue;
        const c = response(page.range.part);
        // Closed decorative recesses are local to the selected stock. Old
        // backing does not become a new front from which to drill deeper.
        if (
          c.fixed ||
          (primary.fixture !== undefined && primary.fixture !== c.fixture) ||
          (primary.recessDepth !== undefined && c.part !== primary.part) ||
          (c.recessDepth !== undefined && (c.part !== primary.part || index >= stockCount))
        )
          continue;
        let stamp = stamps.get(c.part);
        if (!stamp) {
          stamp = c.solid && bulk ? bulk.stamp : stampAt(hit, c, radius, intensity, revision + 1);
          stamps.set(c.part, stamp);
        }
        for (let i = page.first; i < page.end; i += 3) {
          const cut = carve(mesh, i, stamp);
          if (!cut) continue;
          // A repeated presentation mark still needs a physical triangle.
          // Prove one original carve and stop before publishing any work.
          if (policy?.contactOnly) return restricted(radius);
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
          if (c.fixture && index < stockCount) fixtures.add(c.fixture);
          if (index < stockCount && !(anchoredBacking && c.recessDepth !== undefined))
            release.record(c, cut);
        }
      }
    }
    release.propagate(profiles, dependents);
    if (policy?.retainAssembly && release.dropped.size) return restricted(radius);
    const perimeter = primary.recessDepth === undefined ? undefined : recessPerimeter(drafts);
    const stock = new SectionStock(recipe.section?.pitch, materialChart),
      ejecta = new Ejecta(revision + 1, hit, radius, intensity);
    const next = [...meshes];
    let removed = 0;
    for (const [index, list] of local.entries()) {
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
          if (!detached) {
            if (bulk && c.solid) bulk.collect(cut, c, index < stockCount);
            else if (index < stockCount) expose(stock, cut, c, false, perimeter);
          }
          if (stock.positions.length > 450000)
            throw new RangeError("Fracture lining budget exceeded");
          ejecta.sample(mesh, cut, c);
        }
      }
      next[index] = project(mesh, list, edits ?? new Map<number, Cut>(), release.dropped);
    }
    bulk?.finish(stock, meshes, pages, profiles, release.dropped, recipe);
    if (stock.positions.length) next[stockCount] = stock.finish(next[stockCount]);
    const result = { radius, debris: ejecta.emit(), removed };
    // A protected cosmetic recess edits one non-releasing owner and
    // always keeps its backing. It cannot change a carrier load path.
    const needsAssembly = (assembly || fixtures.size > 0) && primary.recessDepth === undefined;
    if (!needsAssembly && !next[stockCount]) return publish(next, result, policy);
    const current = next.map((m, i) => (meshes[i] === m ? at(pages, i) : survey(m, profiles)));
    if (!needsAssembly) {
      bindLining({ current, stockCount, profiles, scale, next, anchoredBacking }, new Map());
      return publish(next, result, policy);
    }
    const { detached, releasedFaces } = separate(
      {
        original: meshes,
        pages,
        stockCount,
        profiles,
        dependents,
        dropped: release.dropped,
        drafts,
        next,
        ...(fixtures.size && { localFixtures: fixtures }),
        current,
        scale,
      },
      hit,
      intensity,
      revision + 1,
    );
    // releasedFaces is measured before sorting/discarding small debris,
    // independent of the number of rendered section groups.
    if (policy?.retainAssembly && releasedFaces) return restricted(radius);
    return publish(next, detached.length ? { ...result, detached } : result, policy);
  }
  /** @param radius - Rejected visual footprint. @returns No change to old stock. */
  function restricted(radius: number): FractureDelta {
    return { changed: [], debris: [], radius, removed: 0, reason: "restricted" };
  }
  /** @param next - Complete but unpublished revision.
   * @param result - Drawing-only impact/deform evidence.
   * @param policy - Observer permitted to reject this private revision.
   * @returns The authoritative changed draw stream. */
  function publish(next: GalleryMesh[], result: Omit<FractureDelta, "changed">, policy?: FracturePolicy): FractureDelta {
    const updated = [...pages];
    const changed: { index: number; mesh: GalleryMesh }[] = [];
    let faces = 0,
      vertices = 0;
    for (const [index, mesh] of next.entries()) {
      faces += mesh.indices.length / 3;
      vertices += mesh.positions.length / 3;
      if (!windows && (faces > revisedFaces || vertices > revisedVertices))
        throw new RangeError("Fracture session geometry budget exceeded");
      if (mesh === meshes[index]) continue;
      updated[index] = survey(mesh, profiles);
      changed.push({ index, mesh });
    }
    // Atomic publication: refusal leaves the previous revision usable.
    if (!changed.length) return { ...result, changed };
    if (policy?.admit && !policy.admit({
      radius: result.radius,
      removed: result.removed,
      pick: (origin, direction, distance) => nearest(next, updated, origin, direction, distance ?? Infinity),
    })) return restricted(result.radius);
    const survivor = envelope(updated, stockCount);
    windows?.commit(next, meshes, result.debris, result.detached);
    parts = survivor;
    meshes = next;
    pages = updated;
    active = undefined;
    revision++;
    return { changed, ...result };
  }
  return {
    scale,
    pick,
    impact,
    deform,
    get meshes() {
      return meshes;
    },
  };
}
