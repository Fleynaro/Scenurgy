import type { SitePlan } from "../../site/model";
import type { SiteStockRegistry } from "../../builders/site/stock";
import type { SiteGeometry, SitePoint, SitePartRange } from "../../builders/site/stream";
import type { Delivered } from "../../builders/site/attribution";
import { placedStockFrame } from "../../builders/site";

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
interface Binding {
  readonly flights: readonly SiteFlight[];
  /** Which physical subgroup owns this exact range, if any. The bottom
   * platform stays with the shell; every higher step and the upper
   * landing have a separate measured contact identity. */
  readonly member: (part: SitePartRange) => SiteStepBody | undefined;
}
interface Ticket {
  readonly plan: SitePlan;
  readonly read: (joined: Delivered) => Binding;
}
const issued = new WeakMap<Delivered, Ticket>();

/** @param geometry - Exact joined optical + physical receipt, never a
 * copied mesh, an archive field or a raw provider draw.
 * @param plan - Independently checked placement list.
 * @returns Optional measured stair groups. Recheck coordinates at use,
 * since transferable typed arrays remain mutable even in a frozen object. */
export function siteFlights(
  geometry: SiteGeometry,
  plan: Pick<SitePlan, "placed" | "size" | "cellSize">,
) {
  const ticket = issued.get(geometry);
  if (!ticket) return;
  if (ticket.plan !== plan) throw Error("Wrong flight frame");
  return ticket.read(geometry);
}

interface Span {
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
function trace(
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

/** @param plan - Closed, retained local plan. @param stock - Installed
 * providers under the verified catalog. @param detail - Exact view.
 * @returns A bounded receiver. Retain only exact per-flight projected
 * coordinates, with at most 64 risers over the entire survey. No data or new quota for historic installs.
 * Matching ordinal and optical labels alone would permit a moved tread. */
export function collectFlights(
  plan: SitePlan,
  stock: SiteStockRegistry,
  detail: SiteGeometry["detail"],
) {
  if (!stock.rows.some((row) => row.stepsPerStorey !== undefined)) return;
  const hosts = new Map<string, { slots: Map<string, Span>; point: (p: SitePoint) => SitePoint }>();
  const probes: (() => SiteFlight)[] = [];
  let steps = 0;
  for (const item of plan.placed) {
    const recipe = stock.form(item.form),
      count = recipe?.stepsPerStorey;
    if (count === undefined) continue;
    if (
      !Number.isSafeInteger(item.floors) ||
      item.floors < 2 ||
      probes.length + item.floors - 1 > 8 ||
      (steps += (item.floors - 1) * count) > 64
    )
      throw Error("Too many active steps");
    const slots = new Map<string, Span>();
    const frame = placedStockFrame(plan, item, {
      detail,
      face() {
        throw Error("Flight projection only");
      },
    });
    hosts.set(item.id, { slots, point: (p) => frame.point(p) });
    for (let i = 0; i < item.floors - 1; i++)
      probes.push(trace(item.id, count, i, slots, recipe?.stepPanelInsetM));
  }
  if (!probes.length) return;
  return {
    // Charge the short cold coordinate witness, keys and physical-group
    // bookkeeping against the same allowance as ordinal and optical joins.
    bytes: steps * 720 + probes.length * 832,
    record(owner: string, part: string, points: readonly SitePoint[]) {
      const host = hosts.get(owner);
      if (!host || !part.startsWith("stride.")) return;
      const slot = host.slots.get(part);
      if (!slot || points.length !== 3 || slot.points.length + 3 > slot.limit)
        throw Error("Unknown step surface");
      for (const point of points) {
        const [x, y, z] = host.point(point);
        slot.points.push([Math.fround(x), Math.fround(y), Math.fround(z)]);
      }
    },
    seal() {
      for (const { slots } of hosts.values())
        for (const span of slots.values())
          if (span.points.length !== span.limit) throw Error("Missing stair face");
      const flights = Object.freeze(probes.map((probe) => probe()));
      const read = (joined: Delivered) => {
        const cursors = new Map<Span, number>();
        const membership = new WeakMap<SitePartRange, SiteStepBody>();
        for (const batch of joined.batches)
          for (const part of batch.parts) {
            if (!part.owner || !part.part.startsWith("stride.")) continue;
            const host = hosts.get(part.owner);
            if (!host) continue;
            const slot = host.slots.get(part.part);
            if (!slot) throw Error("Unissued flight surface");
            const { positions } = batch as { readonly positions?: Float32Array };
            if (!(positions instanceof Float32Array))
              throw Error("Missing physical flight coordinates");
            let n = cursors.get(slot) ?? 0;
            for (let i = 3 * part.firstFace; i < 3 * (part.firstFace + part.faceCount); i++) {
              const k = batch.indices[i],
                p = slot.points[n++];
              if (
                k === undefined ||
                !p ||
                positions[k * 3] !== p[0] ||
                positions[k * 3 + 1] !== p[1] ||
                positions[k * 3 + 2] !== p[2]
              )
                throw Error("Displaced stair contact");
            }
            cursors.set(slot, n);
            if (slot.body) membership.set(part, slot.body);
          }
        for (const { slots } of hosts.values())
          for (const span of slots.values())
            if (cursors.get(span) !== span.limit) throw Error("Incomplete stair bearing");
        return Object.freeze({ flights, member: (part: SitePartRange) => membership.get(part) });
      };
      return (joined: Delivered) => {
        if (issued.has(joined) || joined.detail !== detail)
          throw Error("Reused stair authorization");
        read(joined);
        // Stage before the optical receipt is granted. Neither receipt
        // escapes if the transfer fails its other membership check.
        return () => {
          issued.set(joined, { plan, read });
        };
      };
    },
  };
}
