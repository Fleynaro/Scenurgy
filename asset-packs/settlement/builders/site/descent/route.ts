import { noise, type SitePoint } from "../stream";

/** Installation-owned mechanical bounds. The adapter pins the integer
 * specification; a restorer cannot substitute a shorter steep descent. */
export interface DescentDemand {
  /** Floor separation at the true crossing, in millimetres. */
  readonly fallMm: number;
  /** Maximum grade of an interior ramp, in mm of fall per metre of walk. */
  readonly gradePermille: number;
  /** Optional hard bank reservation relative to the installed entrance. */
  readonly bank: "west" | "east" | "either";
  /** Optional maximum horizontal aperture (millimetres), 0.75 m inside
   * the gate, 1.1 m above its centre line. Omission retains the wide rim. */
  readonly throatMm?: number;
  /** Optional maximum number of seated mineral fragments, not a minimum
   * density. The free central aisle and bare rim always take precedence. */
  readonly talus?: number;
  /** Keep the interior neck in metres rather than stretching its bulge
   * into the width of a coarse survey. Omit for the original dry rift. */
  readonly throatFit?: "metric/v1";
  /** Sample all ramps in a single phase clear of tied floor vertices.
   * Absent on all historical offers, including the metric shoulder. */
  readonly floorFit?: "phase/v1";
}

/** A dry single-turn helix tessellated along the actual slope breaks.
 * The start and end overlap in plan, not in 3D. Distances are metres. */
export interface DescentRoute {
  readonly high: number;
  readonly low: number;
  readonly wing: number;
  readonly back: number;
  readonly side: 1 | -1;
  readonly span: number;
  readonly reach: number;
  readonly route: readonly SitePoint[];
}

/** @param request - Immutable physical demand for the interior section.
 * @param seed - Stable owner stream. Used only to break exact bank ties.
 * @returns Smallest compatible turn envelope. Each elbow must retain
 * level footing for 1.5 m on either side. All breakpoints are multiples
 * of 1.5 m and therefore shared exactly at the three admitted spacings. */
export function routeDescent(request: DescentDemand, seed: number): DescentRoute {
  const { fallMm, gradePermille, bank } = request;
  if (
    !Number.isInteger(fallMm) ||
    fallMm < 3900 ||
    fallMm > 5100 ||
    !Number.isInteger(gradePermille) ||
    gradePermille < 160 ||
    gradePermille > 245 ||
    (request.throatMm !== undefined &&
      (!Number.isInteger(request.throatMm) ||
        request.throatMm < 4600 ||
        request.throatMm > 6500)) ||
    (request.talus !== undefined &&
      (request.throatMm === undefined ||
        !Number.isInteger(request.talus) ||
        request.talus < 0 ||
        request.talus > 48)) ||
    (request.throatFit !== undefined &&
      (!Object.is(request.throatFit, "metric/v1") || request.talus === undefined)) ||
    (request.floorFit !== undefined &&
      (!Object.is(request.floorFit, "phase/v1") || request.throatFit !== "metric/v1")) ||
    !["west", "east", "either"].includes(bank) ||
    !Number.isSafeInteger(seed)
  )
    throw RangeError("Outside the dry descent profile");
  // The first/last passage axes intersect at -6. The intermediate legs
  // need room for *two* separate rock walls and a web between them.
  const candidates = [];
  for (let i = 5; i <= 8; i++)
    for (let j = 5; j <= 9; j++) {
      const wing = 1.5 * i,
        run = 1.5 * j;
      const ramp = 2 * (wing + run) - 12;
      if (ramp * gradePermille < fallMm) continue;
      for (const side of [-1, 1] as const) {
        if ((bank === "west" && side > 0) || (bank === "east" && side < 0)) continue;
        candidates.push({ wing, run, ramp, side, tie: noise(seed, side, 631) });
      }
    }
  // Minimise excavation, then the longer unsupported reach, then the
  // footprint. A bank preference never overrides the grade reservation.
  candidates.sort(
    (a, b) =>
      a.ramp - b.ramp ||
      Math.max(a.wing, a.run) - Math.max(b.wing, b.run) ||
      a.wing * (a.run + 6) - b.wing * (b.run + 6) ||
      a.tie - b.tie ||
      a.side - b.side,
  );
  const best = candidates[0];
  if (!best) throw RangeError("Insufficient walkable run");
  const { wing, run, ramp, side } = best,
    back = 6 + run;
  const high = -4.25,
    low = high - fallMm / 1000;
  const route: SitePoint[] = [
    [0, high, -3],
    [0, high, -6],
  ];
  const grade = (high - low) / ramp;
  /** @param x - Unit travel X. @param z - Unit travel Z. @param length -
   * Orthogonal leg length including two opposing turning reservations. */
  const leg = (x: number, z: number, length: number) => {
    const from = route.at(-1);
    if (!from) throw Error("Missing upper shelf");
    for (const t of [1.5, length - 1.5, length]) {
      const drop = t === 1.5 ? 0 : (length - 3) * grade;
      route.push([from[0] + x * t, from[1] - drop, from[2] + z * t]);
    }
  };
  leg(0, -1, run);
  leg(side, 0, wing);
  leg(0, 1, run);
  leg(-side, 0, wing);
  return {
    high,
    low,
    wing,
    back,
    side,
    route,
    // Five transverse or seven longitudinal stations can lose at
    // most one fifth or one seventh to the exterior half cells. Keep the actual rock in its pad.
    span: Math.max(27, Math.ceil((2 * (wing + 3) * 5) / 4)),
    reach: Math.max(39, Math.ceil((2 * (back + 3) * 7) / 6)),
  };
}
