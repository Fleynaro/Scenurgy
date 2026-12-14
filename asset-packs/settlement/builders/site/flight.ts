import type { SitePoint } from "./stream";

/** Geometry, not a controller command. The ground receiver still owes a
 * full attributed forward/backward rehearsal in its actual physics lease. */
export interface SiteFlight {
  readonly owner: string;
  readonly axis: "x" | "z";
  readonly direction: -1 | 1;
  readonly first: SitePoint;
  readonly count: number;
  readonly going: number;
  readonly rise: number;
  readonly width: number;
}
export interface SiteStepBody {
  readonly flight: SiteFlight;
  readonly lower: boolean;
}
export interface Span {
  readonly points: SitePoint[];
  readonly limit: number;
  readonly upstairs: boolean;
  body?: SiteStepBody;
}
function extent(points: readonly SitePoint[], i: 0 | 1 | 2) {
  const a = points.map((p) => p[i]);
  const min = Math.min(...a),
    max = Math.max(...a);
  return { min, max, width: max - min, centre: (min + max) / 2 };
}
const tolerance = 0.00003;

/** @param owner - Exact stock provider instance. @param count - Pinned riser count.
 * @param flight - Consecutive plate pair. @param slots - Non-overlapping parts.
 * @param inset - A retained plate has two exact triangles, not a room fan.
 * @returns Reconstructed placement. All dimensions come from the actual first
 * tread, lower riser edge and final riser. No client-supplied elevation. */
export function trace(
  owner: string,
  count: number,
  flight: number,
  slots: Map<string, Span>,
  inset?: number,
) {
  const prefix = "stride." + String(flight) + ".";
  const suffix = inset === undefined ? "" : ".floor";
  const limit = inset === undefined ? 12 : 6;
  function section(i: number, kind: string) {
    const part: Span = {
      points: [],
      limit: i === count ? limit : 6,
      upstairs: kind === "riser" || i > 0,
    };
    slots.set(prefix + kind + "." + String(i) + (i === count ? suffix : ""), part);
    return part;
  }
  const origin: Span = { points: [], limit, upstairs: false };
  slots.set(prefix + "origin" + suffix, origin);
  const treads = Array.from({ length: count + 1 }, (_, i) => section(i, "tread"));
  const rises = Array.from({ length: count }, (_, i) => section(i, "riser"));
  return () => {
    const a = rises[0],
      b = rises[count - 1],
      lower = treads[0];
    if (!a || !b || !lower) throw Error("No complete flight");
    const u = extent(a.points, 0).width < tolerance ? 0 : 2,
      v = u === 0 ? 2 : 0;
    const start = extent(a.points, u).centre,
      x = extent(a.points, v),
      y = extent(a.points, 1).min;
    const end = extent(b.points, u).centre;
    const direction = end > start ? (1 as const) : (-1 as const);
    const going = Math.abs(end - start) / (count - 1);
    const rise = (extent(b.points, 1).max - y) / count;
    const width = x.width;
    if (
      !(rise >= 0.05 && rise <= 0.2 && going >= 0.2 && going <= 0.4 && width > 0.6 && width <= 16)
    )
      throw Error("Invalid measured step");
    const spec: SiteFlight = Object.freeze({
      owner,
      first: Object.freeze(u === 0 ? [start, y, x.centre] : [x.centre, y, start]) as SitePoint,
      axis: u === 0 ? "x" : "z",
      direction,
      rise,
      going,
      count,
      width,
    });
    const base = Object.freeze({ flight: spec, lower: true }),
      upper = Object.freeze({ flight: spec, lower: false });
    if (inset !== undefined) {
      const feet = extent(origin.points, v);
      const receiving = treads[count];
      if (
        !receiving ||
        Math.abs(feet.centre - x.centre) > tolerance ||
        Math.abs(feet.width - width - 2 * inset) > tolerance ||
        Math.abs(extent(receiving.points, v).width - feet.width) > tolerance
      )
        throw Error("Unseated stair panel");
    }
    const approach = extent(origin.points, u),
      edge = direction > 0 ? approach.max : approach.min;
    if (
      Math.abs(edge - start + direction * going) > tolerance ||
      origin.points.some((p) => Math.abs(p[1] - y) > tolerance)
    )
      throw Error("Broken lower bearing");
    origin.body = base;
    for (const [i, p] of [...treads, ...rises].entries()) {
      const riser = i > count,
        j = riser ? i - count - 1 : i,
        landing = j === count;
      const distance = extent(p.points, u),
        across = extent(p.points, v),
        height = extent(p.points, 1);
      const near = direction > 0 ? distance.min : distance.max;
      const along = direction * (near - start),
        level = y + rise * j;
      if (
        p.points.length !== p.limit ||
        Math.abs(along - going * (riser ? j : j - 1)) > tolerance ||
        Math.abs(height.min - level) > tolerance ||
        Math.abs(height.max - level - (riser ? rise : 0)) > tolerance ||
        Math.abs(across.centre - x.centre) > tolerance ||
        (landing
          ? across.width < width - tolerance || distance.width < going - tolerance
          : Math.abs(across.width - width) > tolerance ||
            Math.abs(distance.width - (riser ? 0 : going)) > tolerance)
      )
        throw Error("Discontinuous flight");
      p.body = p.upstairs ? upper : base;
    }
    return spec;
  };
}

/** @param slots - The complete bounded mechanical alphabet from trace().
 * @returns A one-to-one join onto an owner's semantic parts. A worker
 * supplies neither this map nor the role of any triangle. The role is
 * local to the trusted recipe and the inspected detail. A lookalike
 * part, a split address, or a second name for one role cannot opt in. */
export function namedSurfaces(slots: ReadonlyMap<string, Span>) {
  const parts = new Map<string, Span>();
  const assigned = new Set<Span>();
  return {
    parts,
    match(part: string, role: string) {
      const span = slots.get(role);
      if (!span || part.length > 96 || !part || part.startsWith("stride."))
        throw Error("Unknown named flight role");
      if (parts.has(part)) {
        if (parts.get(part) !== span) throw Error("Conflicting named flight role");
      } else {
        if (assigned.has(span)) throw Error("Renamed flight surface");
        parts.set(part, span);
        assigned.add(span);
      }
      return span;
    },
  };
}

/** @param count - Pinned risers per storey. @param floors - Deck count.
 * @param named - Reserve up to 96 UTF-16 code units and lookup storage
 * per semantic alias. @returns Shared foreground and local proof debit. */
export function flightBytes(count: number, floors: number, named: boolean) {
  return (floors - 1) * (count * 720 + 832 + (named ? (count + 1) * 2 * 256 : 0));
}

/** @param owner - Exact installed host. @param count - Steps per adjacent pair.
 * @param floors - Authored occupied floors. @returns A bounded local proof
 * before accepting a placement. Transfer validation repeats the same proof
 * in the rotated world frame and also binds every individual index. */
export function localFlight(owner: string, count: number, floors: number) {
  if (!Number.isSafeInteger(floors) || floors < 2 || floors > 9 || (floors - 1) * count > 64)
    return;
  const slots = new Map<string, Span>();
  const probes = Array.from({ length: floors - 1 }, (_, i) => trace(owner, count, i, slots));
  const names = namedSurfaces(slots);
  return {
    bytes: flightBytes(count, floors, true),
    record(part: string, role: string, points: readonly SitePoint[]) {
      const span = names.match(part, role);
      if (points.length !== 3 || span.points.length + points.length > span.limit)
        throw Error("Too many stair corners");
      for (const [x, y, z] of points)
        span.points.push([Math.fround(x), Math.fround(y), Math.fround(z)]);
    },
    verify() {
      for (const span of slots.values())
        if (span.points.length !== span.limit) throw Error("Missing local stair contact");
      for (const probe of probes) probe();
    },
  };
}
