import { gradedGallery } from "@scenurgy/nature-pack/landscape";
import type { Area, Bounds, Issue, Line, Pin, Reservation, VectorMap, XZ } from "../contracts";
import { boundsOf, dice, LIMITS, owner, pageBounds, pointInPolygon } from "../core/index";
import { compareId, featureWidth } from "../core/spatial";
import { skirtHeight, stitch } from "./skirt";
import { cuts, fade, Landscape, type LandSurface, noise, outside, PITCH } from "./fields";

type CaveSource = Area | Pin;

function meets(box: Bounds, form: Area | Line, padding: number): boolean {
  let a = form.kind === "area" ? form.points.at(-1) : undefined;
  for (const b of form.points) {
    if (a && cuts(a, b, box, padding)) return true;
    a = b;
  }
  return form.kind === "area" && pointInPolygon(box.min, form.points);
}

/** Exact world-space mouth, not a station snapped to a convenient cell.
 * The outer rectangle is a geometric stitching boundary, not the cave's
 * physical entrance. Only this rectangle follows the terrain lattice. */
export class Portal {
  readonly seed: number;
  readonly y: number;
  readonly collar: Bounds;
  readonly bounds: Bounds;
  readonly centre: XZ;
  readonly crossing: readonly XZ[];
  private gallery?: ReturnType<typeof gradedGallery>;
  private cap?: ReturnType<typeof stitch>;
  skirt(surface: LandSurface) {
    return (this.cap ??= stitch(this, surface));
  }
  // A broken ridge rather than a perfectly straight horizontal cut.
  // Preserve both native shoulder endpoints exactly and add relief only
  // ABOVE the walkable arch; headroom is never spent on cosmetic erosion.
  private outcrop(u: number) {
    const crest =
      3.5 + 1.4 * noise(this.seed, u, 4, 3.1) + 1.15 * noise(this.seed ^ 375, u, 3, 1.3);
    return (1 - (u / 8) ** 2) * crest;
  }
  /** Build only when the cut is visible or a grade probe enters its ramp.
   * The canonical rock data stays local; only fresh clipped buffers transfer. */
  geometry() {
    return (this.gallery ??= gradedGallery(this.seed, 32, (u) => this.outcrop(u), {
      drop: 4.7,
      descent: 1.1,
    }));
  }
  /** The caller walks on the open approach, not the original hidden pad.
   * Beyond the lintel groundAt describes the surface OVER the buried gallery. */
  floor(p: XZ, surface: LandSurface): number | undefined {
    const { x, z } = this.local(p);
    if (Math.abs(x) > 8 || z < 0 || z >= 16) {
      if (outside(p, this.collar) > 0) return;
      return skirtHeight(this.skirt(surface), p);
    }
    const { positions: v, indices: ix, surfaces } = this.geometry();
    const approach = surfaces[0];
    if (!approach) throw Error("Missing cave approach");
    for (let i = approach.firstIndex; i < approach.firstIndex + approach.indexCount; i += 3) {
      const a = 3 * Number(ix[i]),
        b = 3 * Number(ix[i + 1]),
        c = 3 * Number(ix[i + 2]);
      const px = Number(v[a]),
        pz = Number(v[a + 2]);
      const ux = Number(v[b]) - px,
        uz = Number(v[b + 2]) - pz;
      const vx = Number(v[c]) - px,
        vz = Number(v[c + 2]) - pz;
      const d = ux * vz - uz * vx;
      if (Math.abs(d) < 1e-12) continue;
      const u = ((x - px) * vz - (z - pz) * vx) / d,
        w = ((z - pz) * ux - (x - px) * uz) / d;
      if (u >= -1e-8 && w >= -1e-8 && u + w <= 1 + 1e-8)
        return (
          this.y + (1 - u - w) * Number(v[a + 1]) + u * Number(v[b + 1]) + w * Number(v[c + 1])
        );
    }
    return;
  }
  private readonly dx: number;
  private readonly dz: number;
  constructor(
    readonly source: CaveSource,
    readonly at: XZ,
    readonly yaw: number,
    land: Landscape,
  ) {
    this.dx = Math.sin(yaw);
    this.dz = Math.cos(yaw);
    this.seed = Math.floor(dice(land.seed, JSON.stringify(["cave", source.id])) * 0x100000000);
    this.centre = this.world(0, 8);
    // The minimum exterior radius satisfies R*cos(45°+2*atan(2/R))>8.
    // That inequality keeps every angular zipper triangle facing up, even
    // for an oblique inner ring and the widest outer angular gap.
    const low = (n: number) => Math.floor((n - 16) / PITCH) * PITCH;
    const high = (n: number) => Math.ceil((n + 16) / PITCH) * PITCH;
    const { x, z } = this.centre;
    this.collar = { min: { x: low(x), z: low(z) }, max: { x: high(x), z: high(z) } };
    this.crossing = [this.world(-8, 0), this.world(8, 0), this.world(-8, 40), this.world(8, 40)];
    // Keep the last 24m covered. The native arch rises <4m above the
    // lowered floor. Include a complete interpolation cell around the vault.
    this.bounds = boundsOf([
      this.collar.min,
      this.collar.max,
      this.world(-12, 10),
      this.world(12, 10),
      this.world(-12, 46),
      this.world(12, 46),
    ]);
    this.y = Math.max(7, Math.round(land.elevation(at, land.survey(at)) * 16) / 16);
  }
  /** @param u - Canonical transverse metres. @param v - Station into the hill. */
  world(u: number, v: number): XZ {
    return { x: this.at.x + u * this.dz + v * this.dx, z: this.at.z - u * this.dx + v * this.dz };
  }
  local(p: XZ): XZ {
    const dx = p.x - this.at.x,
      dz = p.z - this.at.z;
    return { x: dx * this.dz - dz * this.dx, z: dx * this.dx + dz * this.dz };
  }
  /** Keep the whole authored physical volume inside its cave polygon. */
  fits(source: Area): boolean {
    if (!this.crossing.every((p) => pointInPolygon(p, source.points))) return false;
    const ring = source.points.map((p) => this.local(p));
    let prev = ring.at(-1);
    const footprint = { min: { x: -8, z: 0 }, max: { x: 8, z: 40 } };
    for (const p of ring) {
      if (prev && cuts(prev, p, footprint, -1e-7)) return false;
      prev = p;
    }
    return true;
  }
  /** Follow the actual axis, not the broad-phase rectangle. Only soften
   * the approach; keep a minimum cover under a weathered raised lobe over
   * the buried chamber. A higher natural mountainside is not cut down to
   * this minimum. Both falloffs vanish within the reserved terrain halo. */
  grade(p: XZ, y: number): number {
    const { x, z } = this.local(p);
    const irregular = noise(this.seed ^ 53, x, z, 7);
    const ramp = Math.hypot(x, Math.max(0, -z, z - 16));
    const blend = fade(ramp - 8 + 1.7 * irregular, 20);
    const surface = y + (this.y - y) * blend;
    // Cover includes the widest native profile plus one complete physical
    // sample diagonal. The added ridge begins *inside* the upper approach.
    const gallery = Math.hypot(x, Math.max(0, 16 - z, z - 40));
    const cover = fade(gallery - 12, 17);
    const ridge = (1 - fade(z - 8, 13)) * (3.2 + irregular * 1.6);
    return Math.max(surface, (this.y + ridge) * cover);
  }
}

function overlap(cave: Portal, others: readonly Portal[]): string | undefined {
  for (const other of others) {
    const a = cave.bounds,
      b = other.bounds;
    if (
      a.max.x + 24 > b.min.x &&
      a.max.z + 24 > b.min.z &&
      a.min.x - 24 < b.max.x &&
      a.min.z - 24 < b.max.z
    )
      return other.source.id;
  }
  return;
}

function obstacle(
  map: VectorMap,
  cave: Portal,
  others: readonly Portal[],
  land: Landscape,
): string | undefined {
  const occupied = overlap(cave, others);
  if (occupied) return occupied;
  for (const f of map.features) {
    if (f.kind === "point") {
      if (f.role === "object" && outside(f.at, cave.bounds) < 4) return f.id;
    } else if (f.role === "sea") {
      // The entire portal may be inside the sea polygon and still sit
      // on an island. Probe the actual support stencil, not the wet AABB.
      const { min, max } = cave.bounds;
      for (let z = Math.floor(min.z / PITCH) * PITCH; z <= max.z + PITCH; z += PITCH)
        for (let x = Math.floor(min.x / PITCH) * PITCH; x <= max.x + PITCH; x += PITCH)
          if (land.survey({ x, z }).sea < 12) return f.id;
    } else if (f.role === "road" || f.role === "tram" || f.role === "river" || f.role === "lake") {
      // Include width, half-cell diagonal/shoreline stencil and the smooth
      // apron margin. A downstream road cannot drive across a removed face.
      const radius = f.kind === "line" ? featureWidth(f) / 2 : 0;
      if (meets(cave.bounds, f, radius + (f.role === "road" || f.role === "tram" ? 8 : 6)))
        return f.id;
    }
  }
  return;
}

type Site = { map: VectorMap; land: Landscape };
type Lookup = (at: XZ) => Site;

/** Reserve hard points first, then bounded low-discrepancy area candidates.
 * A missing automatic gallery is not a lost authored demand. Exhausting an
 * area search is a budget outcome, not proof the area is impossible. */
export function surveyCaves(
  map: VectorMap,
  land: Landscape,
  lookup?: Lookup,
  occupied: readonly Portal[] = [],
) {
  const portals: Portal[] = [],
    issues: Issue[] = [];
  const sources = map.features.filter((f): f is CaveSource => f.role === "cave");
  const rank = (a: CaveSource) => (a.kind === "point" ? 0 : a.id.startsWith("~auto:") ? 2 : 1);
  sources.sort((a, b) => rank(a) - rank(b) || (a.id < b.id ? -1 : 1));
  // Explicitly bound the expensive placement pass separately from shape
  // validation. No triangle buffers are built for accepted off-page sites.
  if (sources.length > LIMITS.required)
    return {
      portals,
      issues: [
        {
          code: "budget",
          message: "Active cave count exceeds the placement budget.",
        } satisfies Issue,
      ],
    };
  for (const f of sources) {
    if (
      f.kind === "point" &&
      ((f.width !== undefined && f.width !== 16) ||
        (f.depth !== undefined && f.depth !== 40) ||
        f.height !== undefined)
    ) {
      issues.push({
        code: "unsupported",
        source: f.id,
        message: "Terrain galleries have a 16m by 40m cut and a native vaulted height.",
      });
      continue;
    }
    const bounds = f.kind === "area" ? boundsOf(f.points) : { min: f.at, max: f.at };
    const key = JSON.stringify(["passage", f.id]);
    const roll = dice(map.seed, key);
    const limit = f.kind === "point" && f.yaw !== undefined ? 1 : LIMITS.candidates;
    let accepted = false,
      blocker: string | undefined;
    for (let trial = 0; trial < limit; trial++) {
      const yaw =
        f.kind === "point" && f.yaw !== undefined
          ? f.yaw
          : f.kind === "point"
            ? (roll * 2 * Math.PI + trial * 2.3999632297) % (2 * Math.PI)
            : ((trial % 8) * Math.PI) / 4 + (trial < 8 ? 0 : roll * Math.PI * 2);
      const t = Math.floor(trial / 8);
      const middle = (lo: number, hi: number, period: number) =>
        lo + (hi - lo) * ((0.5 + t * period) % 1);
      const mouth =
        f.kind === "point"
          ? f.at
          : {
              x: middle(bounds.min.x, bounds.max.x, 0.754877666) - 20 * Math.sin(yaw),
              z: middle(bounds.min.z, bounds.max.z, 0.569840291) - 20 * Math.cos(yaw),
            };
      const local = lookup?.(mouth);
      const candidate = new Portal(f, mouth, yaw, local?.land ?? land);
      if (f.kind === "area" && !candidate.fits(f)) continue;
      blocker = obstacle(local?.map ?? map, candidate, portals, local?.land ?? land);
      blocker ??= overlap(candidate, occupied);
      if (blocker) continue;
      portals.push(candidate);
      accepted = true;
      break;
    }
    if (!accepted && !f.id.startsWith("~auto:")) {
      const hard = f.kind === "point" && f.yaw !== undefined;
      issues.push({
        code: hard ? "conflict" : "budget",
        source: f.id,
        bounds,
        message:
          (hard
            ? "Cave conflicts with reserved ground"
            : "No supported dry cave placement in the candidate budget") +
          (blocker ? ": " + blocker : ""),
      });
    }
  }
  return { portals, issues };
}

export function reservations(portals: readonly Portal[]): Reservation[] {
  return portals.map((p) => ({ id: JSON.stringify(["portal", p.source.id]), bounds: p.bounds }));
}

/** Compile authored cave grants lazily, once per immutable map. The first
 * candidate of a giant polygon might be hundreds of kilometres from the
 * page containing a later candidate. Inspect its own indexed neighbourhood,
 * never the requesting page's 384m halo or all cells in the polygon.
 *
 * No physical buffers are built here. At most 128 authored grants, 64 trials
 * each and 12 recent neighbourhoods remain live per revision. A bounded
 * automatic area competes only after authored grants are fixed. */
export function prepareExcavations(
  authored: VectorMap,
  featuresFor: (bounds: Bounds) => VectorMap,
) {
  let grants: ReturnType<typeof surveyCaves> | undefined;
  const cache = new Map<string, Site>();
  function lookup(at: XZ): Site {
    const page = owner(at);
    const key = JSON.stringify(page);
    const existing = cache.get(key);
    if (existing) return existing;
    const map = featuresFor(pageBounds(page));
    const site = { map, land: new Landscape(map) };
    const oldest = cache.keys().next().value;
    if (cache.size >= 12 && oldest !== undefined) cache.delete(oldest);
    cache.set(key, site);
    return site;
  }
  return (local: VectorMap, land: Landscape): ReturnType<typeof surveyCaves> => {
    const active = local.features.filter((f) => f.role === "cave");
    if (!active.length) return { portals: [], issues: [] };
    if (!grants) grants = surveyCaves(authored, land, lookup);
    const ids = new Set(active.filter((f) => !f.id.startsWith("~auto:")).map((f) => f.id));
    const natural = active.filter((f) => f.id.startsWith("~auto:")).sort(compareId);
    const ambient = surveyCaves({ ...local, features: natural }, land, lookup, grants.portals);
    return {
      portals: [...grants.portals.filter((p) => ids.has(p.source.id)), ...ambient.portals],
      issues: [
        ...grants.issues.filter((f) => (f.source === undefined ? ids.size > 0 : ids.has(f.source))),
        ...ambient.issues,
      ],
    };
  };
}
