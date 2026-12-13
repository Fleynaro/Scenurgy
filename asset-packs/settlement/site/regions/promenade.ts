import { directions } from "../lattice";
import type { FrontageZone } from "./contracts";
import type { Cell, SitePlacement } from "../model";
import { roadClearance, roadSection } from "../road-profile";
import { kerbWidth } from "./street-profile";

/** Two directed, signed centre stations. Their order does not select the
 * stock, the pavement side, or the iteration order of the search. */
export type Promenade = readonly [Cell, Cell];

/** Canonical integer chart shared by the survey and shape filters.
 * @param span - Integer length excluding the four transition stations.
 * @param drift - Signed integer lateral displacement.
 * @param bearing - Additional authority for a measured survey bearing.
 * @returns The only permitted denominator for this exact observation. */
export function promenadeRun(span: number, drift: number, bearing: boolean) {
  if (Math.abs(drift) < 6 || 4 * Math.abs(drift) > span || span > 124) return;
  // Keep every prior witness byte-identical. For other ratios use the
  // complete integer interior span. Do not reduce e.g. 42:6 to 7:1:
  // the receiver checks the actual use of this particular span, not just
  // an equivalent direction supplied by an external sender. All station
  // products remain exact (|run| <= 124, |rise| <= 31, ticks <= 248).
  return [8, 12, 16].find((d) => (d * drift) % span === 0) ?? (bearing ? span : undefined);
}

/** @param value - Untrusted request or topology anchors.
 * @param bearing - Locally authorized endpoint ratios, or already admitted internal geometry.
 * @returns A canonical metric frame or no supported continuous bearing.
 * Reserve the first and last connector hubs and two short return headings
 * on either side. Four pitches are therefore not part of the effective
 * diagonal run. Use the existing integral frontage-normal vocabulary
 * exactly; rounding to a nearby supported direction would tilt the door. */
export function promenadeFrame(value: unknown, bearing = false) {
  const valid = (n: unknown) =>
    typeof n === "number" && Number.isSafeInteger(n) && Math.abs(n) <= 2 ** 24;
  const at = (p: unknown): p is Cell =>
    Array.isArray(p) && p.length === 2 && valid(p[0]) && valid(p[1]);
  if (!Array.isArray(value) || value.length !== 2) return;
  const a: unknown = value[0],
    b: unknown = value[1];
  if (!at(a) || !at(b)) return;
  const axis = Math.abs(a[0] - b[0]) > Math.abs(a[1] - b[1]) ? (0 as const) : (1 as const);
  const cross = axis === 0 ? (1 as const) : (0 as const);
  const [from, to] = a[axis] < b[axis] ? [a, b] : [b, a];
  const first = from[axis],
    last = to[axis],
    start = from[cross],
    end = to[cross];
  const span = last - first - 4,
    drift = end - start;
  const run = promenadeRun(span, drift, bearing);
  if (!run) return;
  return { axis, cross, first, last, start, end, run, rise: (run * drift) / span };
}
export type PromenadeFrame = NonNullable<ReturnType<typeof promenadeFrame>>;

/** @param a - First grant. @param b - Optional second grant.
 * @returns True only for identical anchors, including reversed input. */
export function samePromenade(a?: Promenade, b?: Promenade) {
  if (a === undefined || b === undefined) return a === b;
  const x = promenadeFrame(a, true),
    y = promenadeFrame(b, true);
  return !!(
    x &&
    y &&
    x.axis === y.axis &&
    x.first === y.first &&
    x.last === y.last &&
    x.start === y.start &&
    x.end === y.end
  );
}

/** @param pitch - Real survey metres. @param f - Exact admitted path.
 * @returns A reserved walking width at the narrowest possible cut. */
export function promenadeClear(pitch: number, f: PromenadeFrame) {
  const stretch = Math.hypot(f.rise, f.run) / f.run;
  return (
    pitch >= 6 &&
    pitch <= 10 &&
    pitch / 2 - (roadSection(pitch).pathHalf + kerbWidth) * stretch >= 2 * roadClearance
  );
}

/** @param anchors - Hard surveyed line including both returns.
 * @param pitch - Metres per station. @param width - Clear width of either walk.
 * @param bearing - Whether a full signed span is admitted.
 * @returns Whether even the widest transposed signed section can fit without
 * exceeding the dry grant. The 2 cm allowance keeps the verges visibly
 * separate from a coincident neighbour; exterior stations remain reserved. */
export function fitsPromenadeWalk(
  anchors: unknown,
  pitch: number,
  width: unknown,
  bearing = false,
): width is number {
  const f = promenadeFrame(anchors, bearing);
  return !!(
    f &&
    promenadeClear(pitch, f) &&
    typeof width === "number" &&
    width >= Math.max(0.9, 2 * roadClearance) &&
    (roadSection(pitch).pathHalf + kerbWidth + width) * Math.hypot(1, f.rise / f.run) <=
      pitch / 2 - 0.02
  );
}

/** @param zones - Already bounded and either identical or disjoint grants.
 * @param bearing - Locally authorized endpoint ratios.
 * @param pitch - Real spacing, not UI scale. @returns A width is required
 * to authorize paired oblique lots. Separate exact-bounds services can
 * specify the line, its walks and subdivision in any declaration order. */
export function validPromenadeWalks(
  zones: readonly FrontageZone[],
  pitch: number,
  bearing = false,
) {
  for (const z of zones) {
    if (
      z.walkWidth === undefined &&
      !z.subdivide &&
      z.continuity === undefined &&
      z.wallShare === undefined &&
      z.maxWallGap === undefined
    )
      continue;
    const group = zones.filter(
      (q) =>
        q.min[0] === z.min[0] &&
        q.min[1] === z.min[1] &&
        q.end[0] === z.end[0] &&
        q.end[1] === z.end[1],
    );
    const axis = group.find((q) => q.promenade)?.promenade;
    if (!axis) {
      if (
        z.walkWidth !== undefined ||
        z.continuity !== undefined ||
        z.wallShare !== undefined ||
        z.maxWallGap !== undefined
      )
        return false;
      continue;
    }
    // This policy acts on all uses of the street, not on the issuing
    // service alone. A second declaration would count it twice.
    if (
      z.continuity !== undefined &&
      (!Object.is(z.continuity, true) || group.some((q) => q !== z && q.continuity !== undefined))
    )
      return false;
    // A signed issue is measured against the complete commissioned roster.
    // The prefix before discretionary infill cannot attest a hard minimum.
    // Other, disjoint surveys retain their ordinary discretionary ranges.
    if (
      z.wallShare !== undefined &&
      (typeof z.wallShare !== "number" ||
        !(z.wallShare > 0 && z.wallShare <= 1) ||
        group.some(
          (q) =>
            (q !== z && q.wallShare !== undefined) ||
            !Array.isArray(q.count) ||
            q.count[0] !== q.count[1],
        ))
    )
      return false;
    if (
      z.maxWallGap !== undefined &&
      (typeof z.maxWallGap !== "number" ||
        !(z.maxWallGap > 0 && z.maxWallGap <= Number.MAX_SAFE_INTEGER) ||
        group.some(
          (q) =>
            (q !== z && q.maxWallGap !== undefined) ||
            !Array.isArray(q.count) ||
            q.count[0] !== q.count[1],
        ))
    )
      return false;
    const width = group.find((q) => q.walkWidth !== undefined)?.walkWidth;
    if (
      !fitsPromenadeWalk(axis, pitch, width, bearing) ||
      (z.walkWidth !== undefined && z.walkWidth !== width)
    )
      return false;
  }
  return true;
}

/** One cut has an exact rational coordinate relative to the first anchor,
 * never an absolute floating-point metre address. For a turn, use the
 * larger of both adjacent transverse widths: neither strip loses clearance.
 * The central run is exactly perpendicular to the measured building front. */
function cut(f: PromenadeFrame, k: number) {
  const n = f.last - f.first - 1;
  const ticks = k <= 1 ? 0 : k >= n - 1 ? 2 * (n - 3) : 2 * k - 3;
  const distance = Math.min(k, n - k);
  const slope = distance === 0 ? 0 : distance === 1 ? f.rise / (2 * f.run) : f.rise / f.run;
  return { numerator: ticks * f.rise, scale: Math.hypot(1, slope), terminal: distance === 0 };
}

/** @param f - Measured axis. @param i - Signed station along that axis.
 * @param walkWidth - Optional real minimum width of either sidewalk.
 * @returns Complete corridor ownership at this station. At a page cut
 * the two readers call exactly the same cut function with the same k.
 * Rounding is outward for the land reservation, never for the built lane. */
export function promenadeBand(f: PromenadeFrame, i: number, walkWidth?: number) {
  const k = i - f.first - 1;
  if (k < 0 || i >= f.last) return;
  const a = cut(f, k),
    b = cut(f, k + 1);
  return {
    axis: f.axis,
    cross: f.cross,
    start: f.start,
    divisor: 2 * f.run,
    walkWidth,
    a,
    b,
    low: f.start + Math.floor(Math.min(a.numerator, b.numerator) / (2 * f.run)),
    high: f.start + Math.ceil(Math.max(a.numerator, b.numerator) / (2 * f.run)),
  };
}
export type PromenadeBand = NonNullable<ReturnType<typeof promenadeBand>>;

/** @param band - Independently reconstructed ownership.
 * @param c - Transverse station. @param pitch - Actual metres per station.
 * @returns Both physical cuts in station-local coordinates. Relative integer
 * subtraction precedes conversion even for a district a million cells away. */
export function promenadeCuts(band: PromenadeBand, c: number, pitch: number) {
  const half = roadSection(pitch).pathHalf;
  const local = ({ numerator, scale, terminal }: typeof band.a) => {
    const offset = (band.start - c) * band.divisor + numerator;
    return {
      centre: (offset * pitch) / band.divisor,
      half: half * scale,
      edge: (half + kerbWidth) * scale,
      // At the two public ties the walk meets the complete width of the
      // original hub. One short taper leads into the measured interior.
      outer:
        band.walkWidth === undefined
          ? undefined
          : terminal
            ? pitch / 2
            : (half + kerbWidth + band.walkWidth) * scale,
    };
  };
  return [local(band.a), local(band.b)] as const;
}

/** @param anchors - The specified, ordinary station path.
 * @param front - Street-side landing. @param item - Cardinal earthwork pad.
 * @param pitch - Survey spacing in metres.
 * @param walkWidth - Optional restricted sidewalk profile.
 * @returns The unique allowed native face direction, not a suggested yaw.
 * The complete lot frontage belongs to the constant-heading interior. The
 * outermost station alone can expose its rim to a building. Preserve both
 * physical kerbs even at the tightest end of the landing station. */
export function promenadeNormal(
  anchors: Promenade,
  front: Cell,
  item: SitePlacement,
  pitch: number,
  walkWidth?: number,
): Cell | undefined {
  const f = promenadeFrame(anchors, true);
  if (!f || item.pin || item.facing !== undefined) return;
  const i = front[f.axis],
    c = front[f.cross];
  const reach = (item.width - 1) / 2;
  if (i - reach < f.first + 3 || i + reach > f.last - 3) return;
  const direction = directions[item.turn]?.[f.cross];
  const band = promenadeBand(f, i, walkWidth);
  if (!direction || !band || c !== (direction > 0 ? band.low : band.high)) return;
  const h = roadSection(pitch).pathHalf;
  if (
    promenadeCuts(band, c, pitch).some((v) => {
      const nearest = direction * v.centre - v.edge;
      // A smooth inset needs the actual kerb on this landing station.
      // Never let a flare end in thin air on the other side of a page cut.
      return nearest <= -h + 0.01 || (walkWidth !== undefined && nearest >= pitch / 2 - 0.02);
    })
  )
    return;
  return f.axis === 0
    ? [-direction * f.rise, direction * f.run]
    : [direction * f.run, -direction * f.rise];
}

/** @param z - Surveyed usage. @param front - Dry station at the entry.
 * @returns Mean lateral extension of its drop, normalized by pitch.
 * Prefer shorter flares while retaining stable style and seed tie breaks.
 * No later draw or terrain query can change this score. */
export function promenadeSetback(z: FrontageZone, front: Cell) {
  if (z.walkWidth === undefined) return 0;
  const f = promenadeFrame(z.promenade, true),
    band = f && promenadeBand(f, front[f.axis]);
  if (!band) return 0;
  return Math.abs(
    band.start - front[band.cross] + (band.a.numerator + band.b.numerator) / (2 * band.divisor),
  );
}
