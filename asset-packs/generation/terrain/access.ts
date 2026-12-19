import type { Area, Bounds, PageInput, Reservation, XZ } from "../contracts";
import { dice } from "../core/index";
import { expand, pointBounds, spatialIndex } from "../core/spatial";
import { distance, type LandSurface } from "./fields";
import { bays, offset, type Bay } from "./shore";

type Landing = {
  depth: number;
  side: number;
  width: number;
  /** Only the plateau at deck datum can receive seating. This is the
   * original walking axis, not the offset centre of a side terrace. */
  spine?: number;
};
export type Kerb = {
  point: XZ;
  nx: number;
  nz: number;
  top: number;
  source: string;
};
export type Run = {
  kerb?: Kerb;
  frame: Bay;
  a: Landing;
  b: Landing;
  bounds: Bounds;
};
export type Approach = { runs: Run[]; used: (p: XZ, r: number) => boolean };
const blank: Approach = { runs: [], used: () => false };

/** @param p - World point; @param edge - Outside half-plane of the pavement.
 * @returns Positive distance on the public, seaward side. */
export function gapToWalk(p: XZ, edge: Kerb) {
  return (p.x - edge.point.x) * edge.nx + (p.z - edge.point.z) * edge.nz;
}

/** Follow an existing shore entrance to a genuine public walk. Never infer a
 * destination from an anonymous blocker (it may be a private garden). Whole
 * widths, not centre points, must end on the same sidewalk between mouths. */
function landing(
  frame: Bay,
  start: Landing,
  target: Reservation,
  input: PageInput,
  field: LandSurface,
  towns: readonly Area[],
  occupied: (b: Bounds) => Reservation[],
) {
  const side = target.sidewalk;
  if (!side || !(side.width >= 0.8 && side.radius > side.width && Number.isFinite(side.y))) return;
  const dx = side.b.x - side.a.x,
    dz = side.b.z - side.a.z;
  const len = Math.hypot(dx, dz);
  if (!(len >= 10)) return;
  const u = dx / len,
    v = dz / len;
  const at = offset(frame, start.side, start.depth);
  const sign = Math.sign((at.x - side.a.x) * v - (at.z - side.a.z) * u);
  if (side.banks) {
    // The outward right normal of the signed axis is (v, -u).
    // Only the bank facing this apron can receive its full contact.
    const width = side.banks[sign < 0 ? 0 : 1];
    if (!sign || !(width >= 0.8 && side.radius > width)) return;
  }
  const nx = v * sign,
    nz = -u * sign;
  const rate = -(frame.nx * nx + frame.nz * nz);
  if (rate < 0.78) return;
  const edge = {
    nx,
    nz,
    top: side.y,
    source: target.id,
    point: { x: side.a.x + nx * side.radius, z: side.a.z + nz * side.radius },
  };
  const gap = gapToWalk(at, edge);
  if (gap < 7) return;
  const depth = start.depth + gap / rate;
  const point = offset(frame, start.side, depth);
  const along = (point.x - side.a.x) * u + (point.z - side.a.z) * v;
  const space = start.width / rate + 3;
  if (Math.min(along, len - along) < space || !Number.isFinite(depth) || depth > 82) return;
  // All stations use the same shoreline face. Overlapping adjacent bays,
  // private claims and estuaries are not pedestrian easements.
  const last = depth + start.width / rate;
  for (let t = start.depth; t <= Math.ceil(last); t++) {
    const p = offset(frame, start.side, t);
    if (occupied(expand(pointBounds(p), start.width + 0.6)).some((r) => r.id !== target.id)) return;
    for (const shift of [-start.width, 0, start.width]) {
      const station = offset(frame, start.side + shift, t);
      const s = field.landscape.survey(station);
      if (
        Math.abs(s.sea - t) > 0.08 ||
        s.fresh < 10 ||
        s.forest <= 1 ||
        !developed(station, input.contextAt(station), towns)
      )
        return;
      if (t > depth - 7 && Math.abs(side.y - field.groundAt(station) - 0.025) > 0.32) return;
    }
  }
  // Clip to the exact skew line when emitting triangles. This station is
  // merely a conservative broad bound, not the painted end of the path.
  return { edge, end: { ...start, depth: last + 0.25 } };
}

/** @param input - A native owner or a larger skyline window.
 * @param field - Signed survey. @returns True when any access can reach
 * this window. Signed polygon distances are 1-Lipschitz, including the
 * min/max reclamation operation. Never scan the open ocean for palms. */
export function nearby(input: PageInput, field: LandSurface) {
  if (!field.landscape.marine) return false;
  const { min, max } = input.bounds;
  return (
    Math.abs(field.seaDistance({ x: (min.x + max.x) / 2, z: (min.z + max.z) / 2 })) <=
    Math.hypot(max.x - min.x, max.z - min.z) / 2 + 102
  );
}

/** @param p - World location. @param context - Effective local override.
 * @param towns - Explicit urban/settlement rings in this page's halo.
 * @returns True for a developed coast. An inferred district, climate, or
 * uninhabited tract cannot by itself introduce seaside infrastructure. */
export function developed(
  p: XZ,
  context: ReturnType<PageInput["contextAt"]>,
  towns: readonly Area[],
) {
  return (
    context.era !== "medieval" && context.density !== 0 && towns.some((f) => distance(p, f) < 48)
  );
}

/** @param input - Accepted features and effective contexts. @returns Source
 * domains, not planning districts or inferred suburban extents. */
export function shoreTowns(input: PageInput) {
  const { map } = input;
  return map.features.filter(
    (f): f is Area =>
      f.kind === "area" &&
      (f.role === "city" || f.role === "settlement") &&
      !f.id.startsWith("~auto:") &&
      (f.context?.density ?? map.context?.density) !== 0,
  );
}

/** @param p - Terrain vertex. @param run - One affine strip span.
 * @returns Sideways distance and easement width at this crust vertex.
 * Linear interpolation on a triangle makes the same boundary usable
 * for paving, planting and shared signed edges. */
export function lateral(p: XZ & { sea: number }, run: Run) {
  const { a, b, frame } = run;
  const t = (p.sea - a.depth) / (b.depth - a.depth);
  return {
    v: (p.x - frame.x) * frame.u + (p.z - frame.z) * frame.v - a.side - t * (b.side - a.side),
    w: a.width + t * (b.width - a.width),
  };
}

/** @param input - Survey. @param field - Canonical unmodified landscape.
 * @returns A bounded set of diagonal climbs, flared lookout landings and
 * (only where the whole course fits) links to a trimmed public sidewalk.
 * These are surface finishes, never claims for roads, grading or car traffic. */
export function approaches(input: PageInput, field: LandSurface): Approach {
  if (!nearby(input, field)) return blank;
  const towns = shoreTowns(input);
  if (!towns.length) return blank;
  const blockers = spatialIndex(input.reservations.map((r) => ({ bounds: r.bounds, value: r })));
  const hasStreet = input.reservations.some((r) => r.sidewalk);
  const runs: Run[] = [];
  const ramp = (frame: Bay, a: Landing, b: Landing, kerb?: Kerb) => {
    const p = offset(frame, a.side, a.depth),
      q = offset(frame, b.side, b.depth);
    const bounds = expand(
      {
        min: { x: Math.min(p.x, q.x), z: Math.min(p.z, q.z) },
        max: { x: Math.max(p.x, q.x), z: Math.max(p.z, q.z) },
      },
      Math.max(a.width, b.width) + 0.8,
    );
    runs.push({ frame, a, b, bounds, ...(kerb && { kerb }) });
  };
  for (const frame of bays(input, field, towns)) {
    // Leave one headland natural between clusters. A long ribbon of
    // identical stairs is no better than a long ribbon of umbrellas.
    if (frame.station % 3 === 1 || frame.pitch < 35) continue;
    const heading = frame.wing * (13 + 6 * dice(input.map.seed, frame.hub + ":slope"));
    const bend = frame.wing * (2.7 + dice(input.map.seed, frame.hub + ":turn"));
    const top = offset(frame, bend, 34);
    const ctx = input.contextAt(top);
    if (
      !developed(top, ctx, towns) ||
      dice(input.map.seed, frame.hub + ":gate") >= (ctx.urbanDetail ?? 1)
    )
      continue;
    const a = { depth: 21.06, side: -heading * 0.67, width: 1.98 };
    const b = { depth: 30.8, side: bend, width: 1.85 };
    // A long waterfront gets different ways to stop and look at the
    // water: one projecting shoulder, broad paired bays, tapered gardens,
    // or a modest lean-to. Never move the two actual walking sockets.
    const type = dice(input.map.seed, frame.hub + ":lookout");
    const wing = type < 0.27 ? 1.32 * frame.wing : type > 0.7 ? -0.61 * frame.wing : 0;
    const width = type < 0.27 ? 4.24 : type < 0.52 ? 5.16 : type < 0.7 ? 3.54 : 3.86;
    const free = Array.from({ length: 6 }, (_, k) => offset(frame, bend + wing, 32 + k)).every(
      (p) =>
        !blockers(expand(pointBounds(p), width + 0.65)).length &&
        field.landscape.survey(p).road > width + 0.8,
    );
    const center = free ? bend + wing : bend;
    const half = free ? width : 3.7;
    const c = { depth: 33.65, side: center, width: half, spine: bend };
    const d = { depth: type < 0.27 ? 37.55 : 36.35, side: center, width: half };
    const e = { depth: 39, side: bend, width: 1.22 };
    let clear = true;
    for (let m = 21; m <= 39; m += 1.5) {
      const t = Math.min(1, Math.max(0, (m - a.depth) / (b.depth - a.depth)));
      const p = offset(frame, a.side + t * (b.side - a.side), m);
      const s = field.landscape.survey(p);
      if (
        Math.abs(s.sea - m) > 0.6 ||
        s.fresh < 42 ||
        s.road < 6 ||
        s.forest <= 2 ||
        !developed(p, input.contextAt(p), towns) ||
        blockers(expand(pointBounds(p), m > 30 ? 4.4 : 2.4)).length
      ) {
        clear = false;
        break;
      }
    }
    if (!clear) continue;
    ramp(frame, a, b);
    if (type > 0.27 && type < 0.7) {
      // Taper using the same signed clipping field as the paving;
      // no detached patches or overlaps at tile boundaries.
      const lip = { depth: 31.9, side: center, width: b.width + 0.76 * (half - b.width) };
      const heel = { depth: 37.55, side: center, width: e.width + 0.76 * (half - e.width) };
      ramp(frame, b, lip);
      ramp(frame, lip, c);
      ramp(frame, c, d);
      ramp(frame, d, heel);
      ramp(frame, heel, e);
    } else {
      ramp(frame, b, c);
      ramp(frame, c, d);
      ramp(frame, d, e);
    }
    // Stop at the public apron: a property, a forest, an estuary or a
    // lateral turn is not an invitation to draw a path through a façade.
    // First ask the existing index whether there is even a public strip
    // in the swept corridor. Natural shores and unsupported roads should
    // pay no per-metre station cost for a claim they can never receive.
    if (!hasStreet) continue;
    const end = offset(frame, bend, 82),
      start = offset(frame, bend, 40);
    const search = expand(
      {
        min: { x: Math.min(start.x, end.x), z: Math.min(start.z, end.z) },
        max: { x: Math.max(start.x, end.x), z: Math.max(start.z, end.z) },
      },
      1.24,
    );
    if (!blockers(search).some((r) => r.sidewalk)) continue;
    for (let m = 40; m <= 82; m++) {
      const p = offset(frame, bend, m),
        s = field.landscape.survey(p);
      if (
        Math.abs(s.sea - m) > 0.76 ||
        s.fresh < 10 ||
        s.forest <= 1 ||
        !developed(p, input.contextAt(p), towns)
      )
        break;
      const demands = blockers(expand(pointBounds(p), 1.24));
      if (!demands.length) continue;
      const claimed = demands[0];
      if (claimed?.sidewalk && demands.every((v) => v.id === claimed.id)) {
        const next = landing(frame, e, claimed, input, field, towns, blockers);
        if (next) ramp(frame, e, next.end, next.edge);
      }
      break;
    }
  }
  if (!runs.length) return blank;
  const candidates = spatialIndex(runs.map((r) => ({ bounds: r.bounds, value: r })));
  return {
    runs,
    used: (p, r) => {
      const list = candidates(expand(pointBounds(p), r));
      if (!list.length) return false;
      const sea = field.seaDistance(p);
      return list.some((run) => {
        if (sea < run.a.depth - r || sea > run.b.depth + r) return false;
        const { v, w } = lateral({ ...p, sea }, run);
        return Math.abs(v) < w + 1.55 * r;
      });
    },
  };
}
