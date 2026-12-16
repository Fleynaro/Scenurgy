import type { PageInput } from "../contracts";
import { boundsOf, dice } from "../core/geometry";
import { touches } from "../core/spatial";
import type { Parcel } from "./frontage";
import { courtTrees } from "./garden";
import { corners, offset } from "./metric";
import type { panelTiles } from "./panel";
import type { Slot } from "./pockets";
import { level, type Bench } from "./terrace";

type Course = NonNullable<ReturnType<typeof panelTiles>>[number];

/** The raised bed's top is two straight triangles, NOT a bilinear patch.
 * A zero-radius box in forecourt.ts uses the low/low → high/high diagonal.
 * The independent SurfaceGrid check catches any future change to this cut. */
function seat(b: Bench, bed: Course, apron: number, u: number, v: number) {
  const a = bed.x - bed.width / 2, z = bed.z - bed.depth / 2 + apron / 2;
  const lower = level(b, a, z), upper = level(b, a + bed.width, z + bed.depth);
  const shoulder = u > v ? level(b, a + bed.width, z) : level(b, a, z + bed.depth);
  return (1 - Math.max(u, v)) * lower + Math.min(u, v) * upper + Math.abs(u - v) * shoulder;
}

/** @param lot - The complete admitted apartment parcel on a real urban slope.
 * @param input - Original map exclusions, not the current clipped view.
 * @param bench - Levels used by the signed apartment forecourt.
 * @param beds - Actual disjoint lawn, path, kerb and lane plan.
 * @param apron - Shift from lot centre to the permanent paving anchor.
 * @returns One optional upright nursery tree clear of the driveway and
 * landings. A whole block shares its nursery but not the placement RNG.
 * A narrow, deliberately open, or unfit bed remains open at every LOD. */
export function terraceTree(lot: Parcel, input: PageInput, bench: Bench, beds: readonly Course[], apron: number): Slot | undefined {
  const { seed } = input.map;
  const pick = (key: string) => dice(seed, lot.id + ":verge:" + key);
  const opening = pick("opening");
  const managed = Math.min(lot.context.urbanDetail ?? 1, lot.context.plantCover ?? 1);
  if (opening >= 0.83 * managed || lot.context.parkPaths !== undefined) return;
  const lawns = beds.filter(b => b.use === "grass" && b.width >= 4.4 && b.depth >= 3.5);
  const bed = lawns[Math.floor(pick("bed") * lawns.length)];
  if (!bed) return;
  const width = Math.min(5.4, bed.width - 0.55);
  const depth = Math.min(4.7, bed.depth - 0.49);
  const u = 0.5 + (pick("along") - 0.5) * (bed.width - width - 0.43) / bed.width;
  const v = 0.5 + (pick("inset") - 0.5) * (bed.depth - depth - 0.43) / bed.depth;
  const at = offset(lot.at, lot.yaw, bed.x + bed.width * (u - 0.5), bed.z + apron / 2 + bed.depth * (v - 0.5));
  const lease = corners(at, lot.yaw, width, depth);
  const box = boundsOf(lease);
  if (input.protectedLand?.(lease) || input.reservations.some(r => touches(r.bounds, box))) return;
  for (const point of [at, ...lease]) {
    const c = input.contextAt(point);
    if (c.region !== "russia" || (c.era !== undefined && c.era !== "modern") ||
        c.density === 0 || c.parkPaths !== undefined || (c.industry ?? 0) >= 0.45 ||
        opening >= 0.83 * Math.min(c.urbanDetail ?? 1, c.plantCover ?? 1)) return;
  }
  // Use a single compact portrait per habit: no second nursery attempt
  // behind the Horizon planner. Native resolution measures all three LODs
  // against this same lease, including branch extent in winter.
  const broad = dice(seed, lot.corridor + ":shade") < 0.42;
  const compact = courtTrees(broad, 1.3, true)[1];
  if (!compact) return;
  // The nursery shares a neutral bark grain, not a pigment or outline.
  // Its broad/columnar silhouettes, bark and leaf tints still differ.
  // streetAtlases only interns the resulting maps after a byte comparison.
  const stock = { ...compact, params: { ...compact.params, barkBands: 0.36 } };
  return {
    id: lot.id + ":terrace-tree", at, width, depth, streetside: "square",
    y: seat(bench, bed, apron, u, v), options: [stock],
  };
}
