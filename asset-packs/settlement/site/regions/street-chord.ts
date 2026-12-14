import { promenadeNormal } from "./promenade";
import { fitsRim } from "./urban-rim";
import { permitsFootway } from "./street-profile";
import { frontierLane } from "../frontier";
import { directions } from "../lattice";
import type { Cell } from "../model";
import { installedStreetFronts } from "./connection-identity";
import {
  containsStation,
  type FrontageZone,
  type RegionContext,
  type StreetPlot,
} from "./contracts";

/** @param context - Reopened authorized terrain before parcel grading.
 * @param zones - All requests, including the first obligation of a mixed district. @param plot - Existing landing and pad.
 * @returns The building's candidate +Z vector. An integral, not normalized,
 * vector makes the chord lossless on both sides of a transfer.
 *
 * A station turn belongs to the earthworks, not an instruction to obliquely
 * rotate the house. Look across a plot-width span of the actual public
 * artery. Average the two sides of each double-width raster turn. In pad
 * coordinates the chord is (+run,+rise), hence the forward direction is
 * (-rise,+run). No guessed roads across water, empty cells, unlicensed land
 * or a nearby parallel collector. A straight datum needs no new receipt.
 */
export function streetChord(
  context: RegionContext,
  zones: readonly FrontageZone[],
  plot: StreetPlot,
): Cell | undefined {
  const { field, kit, grant } = context;
  const { item, front } = plot;
  if (
    !field.plan.blockStreets ||
    item.facing !== undefined ||
    item.pin ||
    !installedStreetFronts(kit, grant.catalog)
  )
    return;
  const zone = zones.find((z) => z.id === plot.zone);
  if (!zone || !permitsFootway(field, ...front)) return;
  // A shared volume may be issued under a different service's ID. Another
  // district far along the same arterial cannot authorize this rotation.
  if (
    !field.plan.blockStreets.some(
      (g) =>
        g.port === plot.port && zones.some((z) => z.id === g.zone && containsStation(z, ...front)),
    )
  )
    return;
  if (zone.promenade)
    return promenadeNormal(zone.promenade, front, item, field.plan.cellSize, zone.walkWidth);
  const port = field.ports.find((p) => p.id === plot.port && p.kind === "road");
  if (!port?.swing) return;
  const [dx, dz] = directions[item.turn];
  const axis = port.out[0] === 0 ? 1 : 0,
    cross = axis === 0 ? 1 : 0;
  if ((axis === 0 ? dx : dz) !== 0) return;
  const sign = axis === 0 ? dz : -dx;
  const radius = (item.width + 3) / 2;
  if (radius < 2 || radius > 4 || !Number.isInteger(radius)) return;
  let rise = 0;
  for (let i = -radius; i <= radius; ++i) {
    const u = front[axis] + i * sign;
    const depth = (u - port.at[axis]) * port.out[axis];
    if (depth < 2) return;
    const [lo, hi] = frontierLane(port, depth, field.plan.seed);
    if (i === 0 && (front[cross] < lo || front[cross] > hi)) return;
    for (let v = lo; v <= hi; v++) {
      const x = axis === 0 ? u : v,
        z = axis === 0 ? v : u;
      if (
        !containsStation(zone, x, z) ||
        !fitsRim(zone.outline, x, z) ||
        !containsStation(grant, x, z) ||
        grant.excluded.some((b) => containsStation(b, x, z))
      )
        return;
      const t = field.sample(x, z);
      if (!t.road || t.port !== port.id || t.bridge || t.water || t.excluded || t.y !== item.y)
        return;
    }
    if (Math.abs(i) === radius) rise += Math.sign(i) * (lo + hi);
  }
  rise *= axis === 0 ? dz : dx;
  const run = 4 * radius;
  if (!rise || Math.abs(rise) * 2 > run) return;
  return [dx * run - dz * rise, dz * run + dx * rise];
}
