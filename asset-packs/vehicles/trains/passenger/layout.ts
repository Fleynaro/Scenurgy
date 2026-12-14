import type { Car, Paint, Pen } from "../mesh";

/** @param a - Initial value. @param b - Final value. @param f - Fraction.
 * @returns Linear interpolation in the caller's units. */
export const mix = (a: number, b: number, f: number) => a + (b - a) * f;

/** @param m - Current writer. @param a - Near count. @param b - Mid count.
 * @param c - Far count. @returns Tessellation for this request only. */
export const detail = (m: Pen, a: number, b: number, c: number) =>
  m.level === 0 ? a : m.level === 1 ? b : c;

/** @param t - Resolved vehicle.
 * @returns A geometric family. Only a service default depends on the role.
 * Explicit stylings compose with all driving ends, even a flat express cab. */
export function profile({ d, p }: Car) {
  if (p.unitNose !== "auto") return p.unitNose;
  switch (d.kind) {
    case "express":
      return "bullet";
    case "maglev":
    case "concept":
      return "needle";
    case "metro":
      return "flat";
    case "tram":
    case "monorail":
      return "slanted";
    default:
      return "round";
  }
}

/** Each profile sets its unscaled run in metres, roof reach as a fraction
 * of run, height of the fullest point above the deck as a fraction of the
 * straight wall, and horizontal roundness. These are artistic proportions,
 * chosen to span a tram's bluff face through a slender high-speed bonnet. */
export const shapes = {
  flat: [1.85, 0.81, 0.24, 0.04],
  slanted: [2.48, 0.56, 0.22, 0.12],
  round: [3.3, 0.42, 0.26, 0.24],
  bullet: [5.63, 0.26, 0.235, 0.42],
  needle: [9.6, 0.11, 0.15, 0.64],
} as const;

/** @param t - Vehicle in its own forward-facing frame.
 * @returns Length in metres to leave free of the rectangular chassis top.
 * The floor and bonnet use this exact cut. Retain 54% of even a very short
 * car for a saloon, with 1.58 m minimum length for the driving position. */
export function noseRun(t: Car) {
  if (!t.d.cab) return 0;
  return Math.min(
    0.46 * t.d.length,
    10.5,
    Math.max(1.58, shapes[profile(t)][0] * mix(0.7, 1.32, t.p.unitNoseLength / 100)),
  );
}

/** A closed interval along forward Z in metres. Adjacent intervals meet at
 * one common seam. No wall geometry owns the inside of an entrance. */
export interface Bay {
  /** Aft limit in car-local metres. */ readonly a: number;
  /** Forward limit in car-local metres. */ readonly b: number;
}

/** @param r - Longitudinal interval. @returns Its length in metres. */
export const span = (r: Bay) => r.b - r.a;
/** @param r - Longitudinal interval. @returns Its midpoint in metres. */
export const centre = (r: Bay) => (r.a + r.b) * 0.5;

/** @param t - Validated car. @param space - Body excluding the nose.
 * @returns Complementary lists of boarding intervals and solid-window runs.
 * Reserve at least one usable interval appropriate to the requested service.
 * Additional doors consume a nominal opening and a 430 mm structural post.
 * If a uniform distribution would split the reserved run, transfer length
 * pro rata from the nonessential space in the remaining bays.
 */
function divide({ d, p }: Car, space: Bay) {
  const freight = d.kind === "baggage",
    urban = d.kind === "tram" || d.kind === "metro";
  const demand =
    p.coachDoors || (freight ? 1 : urban ? Math.max(2, Math.round(span(space) / 5.2)) : 2);
  // The flight needs 2.6 m of treads with approach space. Booths and
  // cabins need their entire pitch. Leave two independent 210 mm stiles
  // and at least one window on a short car with an explicitly long nose.
  const reserve =
    d.kind === "doubleDeck"
      ? 3.25
      : d.kind === "sleeper"
        ? p.berthPitch + 0.01
        : d.kind === "diner"
          ? 2.01
          : freight
            ? 1.25
            : Math.max(1.25, p.seatPitch + 0.15);
  const width = p.coachDoorWidth * (freight ? 1.5 : 1);
  const spare = span(space) - 0.42;
  const count = Math.max(
    1,
    Math.min(demand, Math.floor((spare - reserve + 0.43) / (width + 0.43))),
  );
  const room = spare - count * width;
  const ends = count > 1 && (p.doorSpacing === "ends" || (p.doorSpacing === "auto" && !urban));
  const gap = room / (ends ? count - 1 : count);
  const primary = Math.ceil(count / 2);
  const target = Math.min(room, Math.max(count === 1 ? gap / 2 : gap, reserve));
  const free = room - (count === 1 ? gap / 2 : gap);
  const scale = free > 1e-8 ? (room - target) / free : 0;
  const doors: Bay[] = [],
    walls: Bay[] = [];
  let z = space.a;
  for (let i = 0; i < count; i++) {
    const nominal = i === 0 ? (ends ? 0 : gap * 0.5) : gap;
    const a = z + (i === 0 ? 0.21 : 0) + (i === primary ? target : scale * nominal);
    walls.push({ a: z, b: a });
    doors.push({ a, b: a + width });
    z = a + width;
  }
  walls.push({ a: z, b: space.b });
  return { doors, walls };
}

/** @param t - One car with dimensions independent of LOD.
 * @returns Shared envelope, sections and floor plans in unscaled metres.
 * The roof uses elliptical shoulders, keeping at least 50% of the total
 * width flat for the independently installed electrical and AC equipment. */
export function layout(t: Car) {
  const { p, d } = t,
    half = d.width * 0.5,
    base = d.deck,
    top = base + d.height,
    run = noseRun(t);
  const space = { a: -d.length * 0.5, b: d.length * 0.5 - run };
  // The roll consumes less vertical space on a double-decker. Maintaining
  // a usable upper wall takes precedence over a high roof crown there.
  const two = d.kind === "doubleDeck",
    baggage = d.kind === "baggage";
  const rollX = half * mix(0.18, 0.5, p.coachRadius / 100);
  const rollY = Math.min(d.height * (two ? 0.085 : 0.17), mix(0.13, 0.51, p.coachCrown / 100));
  const eave = top - rollY;
  const upper = base + d.height * mix(0.487, 0.534, p.upperDeckHeight / 100);
  const floors = two
    ? [
        { y: base, cap: upper - 0.09 },
        { y: upper, cap: eave },
      ]
    : [{ y: base, cap: eave }];
  const { doors, walls } = divide(t, space);
  const doorLimit = two ? upper - 0.09 : eave;
  const doorTop =
    base + Math.min(doorLimit - base - 0.035, mix(1.86, 2.29, p.coachDoorHeight / 100));
  const urban = d.kind === "metro" || d.kind === "tram";
  const ribbon: Paint =
    p.windowRibbon === "auto"
      ? urban || d.kind === "express" || d.kind === "maglev" || d.kind === "concept"
        ? "black"
        : "body"
      : p.windowRibbon;
  const leaves =
    p.doorLeaves === "auto"
      ? urban || p.coachDoorWidth >= 1.18
        ? 2
        : 1
      : p.doorLeaves === "double"
        ? 2
        : 1;
  const doorFinish: Paint =
    p.doorFinish === "auto" ? (baggage ? "steel" : urban ? "secondary" : "accent") : p.doorFinish;
  // Fit one staircase within the longest vestibule-free interval. Landing
  // and treads stay clear of every side door, even with maximum frequency.
  const long = walls.reduce((best, r) => (span(r) > span(best) ? r : best), {
    a: space.a,
    b: space.a,
  });
  const stair: Bay = { a: long.a + 0.25, b: long.a + Math.min(2.85, 0.88 * span(long)) };
  return {
    half,
    base,
    top,
    eave,
    rollX,
    rollY,
    run,
    space,
    two,
    baggage,
    upper,
    floors,
    doors,
    walls,
    doorTop,
    urban,
    ribbon,
    leaves,
    doorFinish,
    stair,
    long,
  };
}

/** One immutable fabrication plan. All consumers use the same absolute
 * section boundaries. Only the parent applies scale, reversal and yaw. */
export type Layout = ReturnType<typeof layout>;

/** @param t - Assembled coach. @param s - Shared plan.
 * @param base - Local floor height. @param cap - Wall limit.
 * @returns Lower edge and glazed-ribbon height. The 150 mm header leaves
 * a strip for the destination sign above even the largest aperture. */
export function windowBand(t: Car, s: Layout, base: number, cap: number) {
  const clear = cap - base,
    p = t.p;
  const height = (s.baggage ? 0.38 : 1) * clear * mix(0.29, 0.578, p.windowHeight / 100);
  const bottom =
    base + mix(0.45, clear - height - 0.15, s.baggage ? 0.81 : mix(0.14, 0.88, p.windowSill / 100));
  return { bottom, height };
}

/** @param t - Active car. @param s - Shared plan. @param sill - Ribbon sill.
 * @param z - Longitudinal station. @returns Absolute lower stripe edge and
 * its usable width. Preserve room for 25 mm of lower paint and a pinstripe.
 * These same values anchor the tapered cab graphics at the body cut. */
export function belt(t: Car, s: Layout, sill: number, z: number) {
  const { p } = t,
    y = s.base + 0.095;
  const height = Math.min(0.48 * (sill - y), p.stripeWidth * (p.livery === "belt" ? 1.42 : 1));
  const f =
    p.livery === "swoop"
      ? 0.09 + 0.84 * ((z - s.space.a) / span(s.space)) ** 3
      : p.stripeHeight / 100;
  return { height, low: mix(y + 0.025, sill - height - 0.038, f) };
}
