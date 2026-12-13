import type { SitePlan } from "../../site/model";
import type { SiteStockRegistry } from "../../builders/site/stock";
import type { SiteGeometry, SitePoint, SitePartRange } from "../../builders/site/stream";
import type { Delivered } from "../../builders/site/attribution";
import { placedStockFrame } from "../../builders/site";

import {
  trace,
  namedSurfaces,
  flightBytes,
  type Span,
  type SiteFlight,
  type SiteStepBody,
} from "../../builders/site/flight";
export type { SiteFlight, SiteStepBody } from "../../builders/site/flight";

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
  const hosts = new Map<
    string,
    {
      slots: Map<string, Span>;
      names?: ReturnType<typeof namedSurfaces>;
      point: (p: SitePoint) => SitePoint;
    }
  >();
  const probes: (() => SiteFlight)[] = [];
  let steps = 0,
    bytes = 0;
  for (const item of plan.placed) {
    const recipe = stock.form(item.form),
      count = recipe?.stepsPerStorey;
    if (count === undefined || (recipe?.stepSlots && item.floors === 1)) continue;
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
    // Two keys per tread/riser pair, plus the landing fan pair. An
    // owner with one deck has no named circulation state to allocate.
    bytes += flightBytes(count, item.floors, recipe?.stepSlots !== undefined);
    hosts.set(item.id, {
      slots,
      ...(recipe?.stepSlots && { names: namedSurfaces(slots) }),
      point: (p) => frame.point(p),
    });
    for (let i = 0; i < item.floors - 1; i++)
      probes.push(trace(item.id, count, i, slots, recipe?.stepPanelInsetM));
  }
  if (!probes.length) return;
  return {
    // Charge the short cold coordinate witness, keys and physical-group
    // bookkeeping against the same allowance as ordinal and optical joins.
    bytes,
    record(owner: string, part: string, points: readonly SitePoint[], flightRole?: string) {
      const host = hosts.get(owner);
      if (!host) return;
      const slot = host.names
        ? flightRole === undefined
          ? undefined
          : host.names.match(part, flightRole)
        : host.slots.get(part);
      if (!slot && !part.startsWith("stride.")) return;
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
            if (!part.owner) continue;
            const host = hosts.get(part.owner);
            if (!host) continue;
            const slot = (host.names?.parts ?? host.slots).get(part.part);
            if (!slot && !part.part.startsWith("stride.")) continue;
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
