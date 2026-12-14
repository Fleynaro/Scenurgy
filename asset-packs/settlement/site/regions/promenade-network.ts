import { frontierLane, type FrontierPort } from "../frontier";
import type { Cell } from "../model";
import { permitted } from "./avenue-reading";
import type { BlockStreets, FrontageZone, RegionContext } from "./contracts";
import { promenadeBand, promenadeFrame } from "./promenade";
import { fitsRim } from "./urban-rim";

/** @param zone - Shared area whose street is specified by two anchors.
 * @param port - Ordinary underlying surveyed dry road.
 * @returns Two transverse ties and one genuine oblique promenade; the
 * column array describes endpoint extrema, NOT two straight collectors. */
export function promenadeGraph(zone: FrontageZone, port: FrontierPort): BlockStreets | undefined {
  const promenade = zone.promenade;
  const f = promenadeFrame(promenade, true);
  if (!promenade || !f || !port.out[f.axis]) return;
  return {
    zone: zone.id,
    port: port.id,
    ...(zone.publicLead && { publicLead: zone.publicLead }),
    ...(zone.crossLink && { crossLink: zone.crossLink }),
    promenade,
    ...(zone.walkWidth !== undefined && { walkWidth: zone.walkWidth }),
    ...(zone.subdivide && { subdivide: true as const }),
    rows: [f.first, f.last],
    columns: [Math.min(f.start, f.end), Math.max(f.start, f.end)],
  };
}

/** @param context - Verified original field before any branch grading.
 * @param zone - Actual enclosing volume. @param port - Existing signed artery.
 * @param put - Shared checker of the entire halo, water, grade and street budget.
 * @returns Whether this branch has two independent accessible dry junctions.
 * There are no synthetic centerline stations through water or a borrowed
 * neighbour. Reserve every cell touched by the full swept surface. */
export function tracePromenade(
  context: RegionContext,
  zone: FrontageZone,
  port: FrontierPort,
  put: (x: number, z: number) => boolean,
): boolean {
  const f = promenadeFrame(zone.promenade, true);
  if (!f || !port.out[f.axis]) return false;
  // A frontage street is on one side of the artery. A crossing through a
  // second roadway needs a different intersection and clearance authority.
  if ((f.start - port.at[f.cross]) * (f.end - port.at[f.cross]) <= 0) return false;
  const pos = (i: number, c: number): Cell => (f.axis === 0 ? [i, c] : [c, i]);
  const { field } = context;
  for (let i = f.first; i <= f.last; i++) {
    const depth = (i - port.at[f.axis]) * port.out[f.axis];
    if (depth < 2) return false;
    const band = promenadeBand(f, i);
    if (band) {
      for (let c = band.low; c <= band.high; c++) if (!put(...pos(i, c))) return false;
      continue;
    }
    const [lo, hi] = frontierLane(port, depth, field.plan.seed);
    const terminal = i === f.first ? f.start : f.end;
    for (let c = lo; c <= hi; c++) {
      const at = pos(i, c);
      if (!permitted(context, zone, ...at) || !fitsRim(zone.outline, ...at)) return false;
      const t = field.sample(...at);
      if (!t.road || t.port !== port.id || t.y !== port.y || t.water || t.bridge || t.excluded)
        return false;
    }
    for (let c = Math.min(terminal, lo); c <= Math.max(terminal, hi); c++)
      if ((c < lo || c > hi) && !put(...pos(i, c))) return false;
  }
  return true;
}
