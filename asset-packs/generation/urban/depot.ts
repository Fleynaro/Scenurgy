import type { PageInput, Surface, XZ } from "../contracts";
import { boundsOf, dice, inBounds } from "../core";
import { touches } from "../core/spatial";
import { roadY, type Run, type SurveyInput } from "./district";
import {
  address,
  corners,
  crosses,
  distance,
  heading,
  hits,
  occupies,
  offset,
  sweep,
  within,
} from "./metric";
import { station, turn } from "./strokes";

export interface Depot {
  readonly id: string;
  readonly line: string;
  readonly at: XZ;
  readonly yaw: number;
  readonly siding: Run;
  readonly entry: boolean;
  /** Optional independently zoned maintenance stock and surveyed motor gate. */
  readonly campus?: DepotCampus;
}

export interface DepotCampus {
  /** Signed local X flank of the tram shed. */
  readonly serviceSide: -1 | 1;
  /** Metres beyond the original hall exterior. */
  readonly serviceSpan: number;
  /** Local longitudinal coordinate of the motor opening, in metres. */
  readonly gateStation: number;
  /** Exclusive private spur linked to an ordinary through motor road. */
  readonly motor: Run;
  /** Whole occupied oriented plot, including the original shed. */
  readonly plot: readonly XZ[];
  /** Full transition box for the new native T, including both through shoulders. */
  readonly junction: readonly XZ[];
}
export const depotWidth = 26, depotDepth = 34;
const width = depotWidth,
  depth = depotDepth,
  minBearing = 4.96,
  maxBearing = 5.04;

/** @param input - Complete service catchment and protected reservations.
 * @param surface - Shared terrain. @param roads - Untrimmed active approaches.
 * @param line - Route identity. @param end - Operating street at the terminus.
 * @param p - Terminal junction. @param entry - Start rather than end of service.
 * @returns A genuine turnout and plot on an unused street bearing. If the
 * fan is full, prefer no depot to a garage planted across a city block. */
export function depotSite(
  input: SurveyInput,
  surface: Surface,
  roads: readonly Run[],
  line: string,
  end: Run,
  p: XZ,
  entry: boolean,
): Depot | undefined {
  const d = end.district;
  if (!d) return;
  const key = station(p);
  const junction = roads.flatMap((r) =>
    station(r.a) === key ? [heading(p, r.b)] : station(r.b) === key ? [heading(p, r.a)] : [],
  );
  const ahead = heading(station(end.a) === key ? end.b : end.a, p);
  // All railways use the same 1.435 m gauge. The longitudinal datum is
  // the centre of the twin doors, exactly 17 m ahead of the shed pivot.
  for (const angle of [0, Math.PI / 2, -Math.PI / 2]) {
    const yaw = ahead + angle;
    if (junction.some((a) => turn(a, yaw) < 1.29)) continue;
    const gate = offset(p, yaw, 0, 31),
      at = offset(gate, yaw, 0, depth / 2);
    const yard = corners(at, yaw, width + 2, depth + 2),
      box = boundsOf(yard);
    if (!yard.every((q) => inBounds(input.bounds, q))) continue;
    if (
      !d.fringe.plot(yard, box) ||
      !yard.every((q, i) => within(d.zone.points, q, yard[(i + 1) % 4] ?? q, 1))
    )
      continue;
    const spur = sweep(p, gate, 5.3);
    if (
      !d.fringe.street(spur) ||
      input.reservations.some((r) => touches(r.bounds, box) || hits(r.bounds, spur))
    )
      continue;
    if (
      roads.some(
        (r) =>
          occupies(yard, r) ||
          (distance(p, r.a) > 0.001 && distance(p, r.b) > 0.001 && crosses(spur, r)),
      )
    )
      continue;
    if (
      [...yard, p, gate, at].some(
        (q) =>
          surface.wetDistance(q) < 32 ||
          (surface.seaDistance?.(q) ?? Infinity) < 50 ||
          Math.abs(surface.groundAt(q) - 5) > 0.03,
      )
    )
      continue;
    if (surface.bearing) {
      const land = surface.bearing(yard);
      if (!land || land.min < minBearing || land.max > maxBearing) continue;
    }
    if (d.crossing && distance(at, d.center) < d.pitch * 3.55) continue;
    const id = address(line, "depot");
    return {
      id,
      line,
      entry,
      at,
      yaw,
      siding: {
        ...spur,
        width: 10.6,
        id: address(line, "depot-lead"),
        source: d.zone.id,
        socket: true,
      },
    };
  }
  return undefined;
}

/** @param site - Validated site within the shared route plan.
 * @returns A conservative swept reserve, covering the whole rectangular
 * shed in the same index as the terminal lead and public streets. */
export function depotFootprint(site: Depot) {
  const campus = site.campus;
  const extra = campus?.serviceSpan ?? 0;
  const edge = (z: number) => offset(site.at, site.yaw, (campus?.serviceSide ?? 1) * extra / 2, z);
  const run = sweep(edge(-depth / 2), edge(depth / 2), (width + extra) / 2 + 0.5);
  return { id: site.id, run: campus ? { ...run, bounds: boundsOf(campus.plot) } : run };
}

/** @param input - Native instance owner and fixture registry.
 * @param site - Door-aligned terminal. @returns A packet or a typed issue.
 * City planning does not know how to mesh a building or generate a roof. */
export async function depotAsset(input: PageInput, site: Depot) {
  const { at, id, yaw, line, siding } = site;
  const context = input.contextAt(at);
  const response = await input.resolve({
    id,
    classId: "tram-depot",
    // The rail datum is above prepared ground. Extend the slab below
    // the lowest accepted bearing by 10 mm, leaving its top and both
    // wire/rail datums unchanged, even on a slight cross slope.
    params: { width, depth, foundation: Math.round((roadY - minBearing + 0.01) * 100) / 100,
      ...(site.campus && { campus: true, serviceSide: site.campus.serviceSide,
        serviceSpan: site.campus.serviceSpan, gateStation: site.campus.gateStation,
        // Repair districts more often retain heavy precast enclosure sections;
        // lighter service yards more often use folded sheet. Neither is mandatory.
        fenceStock: dice(input.map.seed, id + ":perimeter-stock") < (context.landUse === "industrial" ? 0.78 : 0.38) ? "precast" : "steel",
        // A service-only yard need not stock the same rail lengths as a busy repair depot.
        laydownFill: Math.round(100 * (context.industry ?? 0.65) * (0.64 + 0.36 * dice(input.map.seed, id + ":outdoor-stock"))) / 100 }),
    },
    lod: input.lod,
    context,
    seed: input.map.seed,
    ...(input.signal && { signal: input.signal }),
  });
  if (response.issue) return { issue: response.issue };
  const { providerId, meshes, params, contact } = response.asset;
  return {
    instance: {
      id,
      classId: "tram-depot",
      source: siding.source,
      at: { ...at, y: roadY },
      yaw,
      providerId,
      meshes,
      context,
      params: { ...params, tramCorridor: line, lead: siding.id,
        ...(site.campus && { motorGate: site.campus.motor.id }) },
      ...(contact ? { contact } : {}),
    },
  };
}
