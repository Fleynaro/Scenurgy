import type { PageInput, Surface } from "../contracts";
import { boundsOf, dice } from "../core";
import { expand, touches } from "../core/spatial";
import { roadY } from "./district";
import type { Parcel } from "./frontage";
import { address, corners, distance, heading, occupies, offset } from "./metric";
import type { streets } from "./network";
import type { Slot, Kind } from "./pockets";
import { allocate } from "./projection";
import { station } from "./strokes";
import type { RoadPiece } from "./types";

type Plan = ReturnType<typeof streets>;
export type Embankment = { readonly deck: string; readonly face: number; readonly port: string };

function end(piece: RoadPiece, i: number) {
  const a = piece.route.nodes[i];
  if (!a || Math.abs(piece.at.y + a.y - roadY) > 0.0001) return;
  return offset(piece.at, piece.yaw, a.x, a.z);
}

// Discover a *real* wide sidewalk beyond the bridge rail, not a point
// projected from a line. Approaches shorter than the full connection or
// shared with a stop, ramp or transfer track never qualify.
function straight(piece: RoadPiece) {
  const { links, tram } = piece.route,
    seg = links[0];
  if (links.length !== 1 || !seg || seg.use || seg.bend || tram?.length || seg.width < 8) return;
  const s = allocate(seg);
  if (Math.min(s.walkLeft ?? 0, s.walkRight ?? 0) < 1.15) return;
  return seg;
}

/** @param plots - Accepted private and public reservations.
 * @param plan - Actual projected span endpoints, not hand-drawn strokes.
 * @param input - Fixed city context and higher priority claims.
 * @param surface - The exact support used by the street.
 * @returns Add one or more public quays to a developed river's high bank.
 * No bridge, no dry continuation or nowhere to walk: no reservation. */
export function riverside(
  plots: Parcel[],
  plan: Plan,
  input: PageInput,
  surface: Surface,
): Parcel[] {
  if (!surface.bearing || !input.map.features.some((f) => f.kind === "line" && f.role === "river"))
    return plots;
  const docks: Parcel[] = [];
  const demand = expand(input.bounds, 7);
  for (const bridge of plan.pieces) {
    if (bridge.classId !== "bridge") continue;
    const span = straight(bridge);
    if (!span?.deck) continue;
    for (const endIndex of [span.from, span.to]) {
      const port = end(bridge, endIndex);
      if (!port || !touches(expand({ min: port, max: port }, 42), input.bounds)) continue;
      if (
        surface.wetDistance(port) > 23 ||
        surface.wetDistance(port) < 13 ||
        (surface.seaDistance?.(port) ?? Infinity) < 65
      )
        continue;
      const town = plan.towns.find((t) => t.zone.id === bridge.source);
      if (!town || town.pitch < 60) continue;
      const bank = station(port);
      for (const r of plan.pieces) {
        if (r.classId !== "road" || r.source !== bridge.source) continue;
        const link = straight(r);
        if (!link || link.deck || Math.abs(link.width - span.width) > 0.001) continue;
        const a = end(r, link.from),
          b = end(r, link.to);
        if (!a || !b) continue;
        const far = station(a) === bank ? b : station(b) === bank ? a : undefined;
        if (!far || distance(port, far) < 11) continue;
        const outward = heading(port, far);
        if (Math.cos(heading(port, bridge.at) - outward) > -0.9999) continue;
        const radius = link.width / 2;
        for (const face of [-1, 1]) {
          const id = address("high-bank", bridge.id, bank, face);
          const diceAt = (key: string) => dice(input.map.seed, id + ":" + key);
          const width = Math.min(distance(port, far) - 4, 8 + Math.floor(3 * diceAt("breadth")));
          const verge = offset(port, outward, face * radius, 2.1 + width / 2);
          const yaw = outward - (face * Math.PI) / 2;
          const context = input.contextAt(verge),
            density = context.density ?? town.density;
          const detail = context.urbanDetail ?? 1;
          if (
            density < 0.32 ||
            context.era === "medieval" ||
            detail <= 0 ||
            diceAt("footfall") > Math.min(1, 0.82 + density * 0.24)
          )
            continue;
          // The farthest two corners are <25 m apart. Combined with the
          // demand above this fits the 32 m proved neighbourhood of plots,
          // even when the paving and last seat have different page owners.
          for (const depth of [18 + Math.floor(5 * diceAt("reach")), 14, 11]) {
            const at = offset(verge, yaw, 0, -depth / 2),
              loop = corners(at, yaw, width, depth);
            const bounds = boundsOf(loop);
            if (!touches(bounds, demand)) break;
            if (
              !town.fringe.plot(loop, bounds) ||
              input.reservations.some((v) => touches(v.bounds, bounds))
            )
              continue;
            if (
              plots.some((q) => touches(q.bounds, bounds)) ||
              docks.some((q) => touches(q.bounds, bounds))
            )
              continue;
            if (
              plan.paved.some(
                (p) => p.id !== r.id && touches(p.run.bounds, bounds) && occupies(loop, p.run),
              )
            )
              continue;
            if (loop.some((p) => surface.wetDistance(p) < 12 || input.contextAt(p).density === 0))
              continue;
            const bearing = surface.bearing(loop);
            if (!bearing || bearing.min < 4.999 || bearing.max > 5.001) continue;
            docks.push({
              id,
              source: town.zone.id,
              context,
              at,
              yaw,
              width,
              depth,
              verge: 0,
              roadWidth: link.width,
              station: endIndex,
              count: 2,
              corridor: r.id,
              block: 0,
              bounds,
              pavingWidth: width,
              kerbReach: 0,
              returns: [],
              density,
              centerScore: 0,
              urbanity: surface.urbanityAt?.(at) ?? 1,
              village: false,
              court: true,
              exposed: false,
              bank: { deck: bridge.id, face, port: bank },
            });
            break;
          }
        }
      }
    }
  }
  return docks.length ? plots.concat(docks) : plots;
}

/** @param lot - Admitted plateau, +Z towards the crossing.
 * @param bank - Real direction to the water.
 * @param seed - Independent planting, climate and seating channels.
 * @param rise - Same finished elevation as both sidewalks.
 * @returns A continuous river-facing walk, with shade and overlooks on the
 * inland side only. The last bay is always a public destination. */
export function riverStock(lot: Parcel, bank: Embankment, seed: number, rise: number): Slot[] {
  const { width, depth, id, yaw, at, context } = lot;
  const slots: Slot[] = [];
  const side = -bank.face;
  const through = 3.2,
    service = width - through;
  const pick = (tag: string) => dice(seed, id + ":" + tag);
  const detail = context.urbanDetail ?? 1;
  const add = (
    name: string,
    x: number,
    z: number,
    w: number,
    d: number,
    options: Kind[],
    turn = 0,
  ) => {
    slots.push({
      id: id + ":" + name,
      at: offset(at, yaw, x, z),
      width: w,
      depth: d,
      y: 5 + rise,
      options,
      turn,
      streetside: "square",
    });
  };
  const pave = (name: string, x: number, z: number, w: number, d: number, green = false) => {
    slots.push({
      id: id + ":" + name,
      at: offset(at, yaw, x, z),
      width: w,
      depth: d,
      y: 5,
      options: [
        {
          classId: "public-paving",
          params: { width: w, depth: d, rise, ...(green && { layout: "verge" }) },
        },
      ],
    });
  };
  pave("walk", (side * service) / 2, 0, through, depth);
  const row = (-side * through) / 2;
  const count = Math.max(2, Math.floor(depth / 5));
  const pitch = depth / count;
  for (let j = 0; j < count; j++) {
    const z = (j + 0.5 - count / 2) * pitch;
    const label = String(j);
    const green = j !== 0 && (j % 2 === 1 || pick("green" + label) < 0.32);
    pave("bed" + label, row, z, service, pitch, green);
    if (green) {
      if (pick("shade" + label) >= detail) continue;
      const canopy = (context.warmth ?? 0.5) > 0.45 ? 6.5 : 5.8;
      add("canopy" + label, row, z, service - 0.24, pitch - 0.32, [
        {
          classId: "tree",
          params: {
            height: canopy,
            radius: 1.6,
            depth: 0.86,
            lean: 0,
            windsweep: 0,
            trunkRadius: 0.17,
            crownBase: 0.42,
            rootExposure: 0,
            rootCount: 0,
          },
        },
        { classId: "shrub", params: { height: 0.92, radius: 0.9, depth: 0.8 } },
      ]);
      continue;
    }
    const spare = (pitch - 3) / 2;
    const turn = (side * Math.PI) / 2;
    const table = detail > 0.4 && pick("table" + label) < 0.23;
    if (table)
      add(
        "table" + label,
        row,
        z,
        service - 0.3,
        pitch - 0.3,
        [
          {
            classId: "park-table",
            params: {
              radius: 0.56,
              seats: 3,
              seatGap: 0.38,
              spread: 1.38,
              shade: (context.warmth ?? 0.5) > 0.54,
              paint: pick("fabric") < 0.5 ? 0x327c69 : 0xcc6b40,
            },
          },
          { classId: "bench" },
        ],
        turn,
      );
    else {
      add("seat" + label, row, z, service - 0.25, 3, [{ classId: "bench" }], turn);
      if (detail > 0.2 && spare >= 0.94) {
        add("waste" + label, row, z - (3 + spare) / 2, service - 0.25, spare - 0.1, [
          { classId: "litter-bin" },
        ]);
        add("light" + label, row, z + (3 + spare) / 2, service - 0.25, spare - 0.1, [
          { classId: "street-light" },
          { classId: "litter-bin" },
        ]);
      }
    }
  }
  return slots;
}
