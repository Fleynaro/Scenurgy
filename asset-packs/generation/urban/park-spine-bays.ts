import type { Context, Values, XZ } from "../contracts";

/** Signed integer course indices; the sign selects the park-facing side.
 * Independent half-route ranges keep two bays from growing into one plaza. */
export type SpineBays = Readonly<{ first: number; second: number }>;
type Course = Readonly<{ left: XZ; right: XZ; x: number; z: number; y: number; side: XZ }>;

/** Depth beyond the clear through band, in metres. Reserve roughly 1 m
 * for seats and keep the inside edge wide enough to pass a seated visitor. */
export const bayReach = 2.45;
export const bayKeys = ["restFirst", "restSecond"] as const;

/** @param c - Resolved, potentially narrower park programme.
 * @returns Whether this is an equipped park rather than just a foot connection.
 * Explicit quiet/zero overlays and a cultivated or working site have priority. */
export function parkRestAllowed(c: Context) {
  return c.region === "russia" && (!c.era || c.era === "modern") &&
    (c.parkPaths ?? 0) >= 0.82 && (c.urbanDetail ?? 1) >= 0.65 &&
    c.landUse !== "industrial" && c.landUse !== "service" &&
    (c.industry ?? 0) < 0.45 && (c.cultivation ?? 0) < 0.16;
}

/** @param p - The optional signed settings stored with the original cubic.
 * @returns Fully validated bay choices, including the old plain spine. */
export function readSpineBays(p: Values): SpineBays | undefined {
  const first = p.restFirst ?? 0, second = p.restSecond ?? 0;
  if (typeof first !== "number" || typeof second !== "number" ||
    !Number.isInteger(first) || !Number.isInteger(second) ||
    (first !== 0 && (Math.abs(first) < 7 || Math.abs(first) > 9)) ||
    (second !== 0 && (Math.abs(second) < 15 || Math.abs(second) > 17))) return;
  return { first, second };
}

/** @param bays - Validated station addresses, zero meaning no reservation.
 * @returns Sparse parameters so historical plain-spine recipes stay unchanged. */
export function spineBayParams(bays: SpineBays): Values {
  return { ...(bays.first ? { restFirst: bays.first } : {}),
    ...(bays.second ? { restSecond: bays.second } : {}) };
}

/** @param rows - Original park spine courses, ordered between two public mouths.
 * @param bays - Two independent interior seating recesses.
 * @returns The same connected strip, with a gentle four-course flare per recess.
 * A flat three-course pad supports the benches; the existing outer mouths
 * and nominal clear width are unchanged. The planner rechecks the full deck. */
export function fitSpineBays(rows: readonly Course[], bays: SpineBays): readonly Course[] {
  return rows.map((row,i) => {
    let y = row.y, left = row.left, right = row.right;
    for (const signed of [bays.first,bays.second]) {
      if (!signed) continue;
      const station = Math.abs(signed), d = Math.abs(i-station);
      if (d >= 3) continue;
      const unit = Math.min(1,(3-d)/2);
      const widen = bayReach * unit * unit * (3-2*unit);
      if (d <= 1) y = rows[station]?.y ?? y;
      if (signed < 0) left = {x:left.x-widen*row.side.x,z:left.z-widen*row.side.z};
      else right = {x:right.x+widen*row.side.x,z:right.z+widen*row.side.z};
    }
    return { ...row,left,right,y };
  });
}
