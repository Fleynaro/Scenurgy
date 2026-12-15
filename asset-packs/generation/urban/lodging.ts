import type { PageInput, XZ } from "../contracts";
import { dice } from "../core";
import { gapToWalk, type Run } from "../terrain/access";
import { offset } from "../terrain/shore";
import { address } from "./metric";

type Landing = { street: string; at: XZ; nx: number; nz: number };
/** Private planning data, never part of the request map, packet or resolver cache. */
export type Waterfront = PageInput & { readonly landings?: readonly Landing[] };

/** @param runs - Already approved shore links, not a second search for water.
 * @returns Exact intersections with the outside edge of the sidewalk. The
 * broad reservation sticks past the kerb to clip mitres at oblique angles,
 * so the last depth is NOT a point where a pedestrian can safely wait. */
export function shoreDoors(runs: readonly Run[]) {
  const entries: Landing[] = [];
  for (const { frame, a, kerb } of runs) {
    if (!kerb) continue;
    const { nx, nz, source } = kerb;
    const p = offset(frame, a.side, a.depth);
    const rate = -(nx * frame.nx + nz * frame.nz);
    if (rate <= 0) continue;
    const at = offset(frame, a.side, a.depth + gapToWalk(p, kerb) / rate);
    entries.push({ street: source, at, nx, nz });
  }
  return entries;
}

/** @param use - Stable ground lease roll shared by the zoning and access passes.
 * @returns The original street programme; a guest house never buys out a shop. */
export const ribbonUse = (use: number) =>
  use < 0.22 ? "hospitality" : use < 0.7 ? "retail" : "private";

/**
 * @param input - Local landings, if a public bank has any.
 * @param site - Uncut lease and native centreline. @returns Whether the
 * existing café can also operate studios above the street. Require the same
 * trimmed pavement on the seaward side; never assume an unmarked crossing.
 * Elect one café within two frontages of the path. Re-evaluate only nearby
 * station rolls, not the current page's accepted neighbours. A competing
 * site disallowed by hard clearance leaves a vacancy rather than moving
 * the election when a neighbour streams in.
 */
export function coastalInn(
  input: Waterfront,
  site: {
    town: string;
    street: string;
    face: number;
    station: XZ;
    start: XZ;
    end: XZ;
    yaw: number;
    spacing: number;
    width: number;
    count: number;
    k: number;
  },
): boolean {
  const { town, street, face, station, start, end, yaw, spacing, width, count, k } = site;
  if (!input.landings?.length) return false;
  const dx = end.x - start.x,
    dz = end.z - start.z;
  const length = Math.hypot(dx, dz);
  const cafe = (i: number) =>
    ribbonUse(dice(input.map.seed, address(town, "ribbon", street, face, i) + ":use")) ===
    "hospitality";
  if (!cafe(k)) return false;
  return input.landings.some(({ street: served, at, nx, nz }) => {
    if (street !== served || nx * Math.sin(yaw) + nz * Math.cos(yaw) > -0.999) return false;
    const along = ((at.x - station.x) * dx + (at.z - station.z) * dz) / length;
    const distance = Math.abs(along);
    if (distance > 2 * width) return false;
    for (let j = Math.max(0, k - 4); j <= Math.min(count - 1, k + 4); j++) {
      if (j === k) continue;
      const other = Math.abs(along - (j - k) * spacing);
      if ((other < distance || (other === distance && j < k)) && cafe(j)) return false;
    }
    return true;
  });
}
