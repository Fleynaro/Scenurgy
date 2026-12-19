import type { Vec3 } from "@scenurgy/contracts";
import { resolveQuarters } from "../../../levels/invisible-hand/generals-quarters/controls";
import { deckFootprint } from "../../../levels/invisible-hand/kit/layout";
import { aft, bow, down, up } from "../cruiser/mesh";
import type { Paint, Skin } from "./skin";
import { handRoomMounts, handSalonFixture, salonJunction } from "./room-mounts";

type Quad = readonly [Vec3, Vec3, Vec3, Vec3];
type Drawing = Pick<Skin, "face" | "level">;

/** Cross-sections are authored in drawing metres. The two halves meet at X=0.
 * The command island seats directly on the curved hull. Its height control stretches
 * only the structure above the 68 m weather deck, including the observation aerials.
 * @param m - Destination picking and material owner. @param side - Reflection in X.
 */
function drawing(m: Skin, side: number): Drawing {
  const scale = m.params.bridgeHeight / 100;
  const point = ([x, y, z]: Vec3): Vec3 => [side * x, y > 68 ? 68 + (y - 68) * scale : y, z];
  return {
    level: m.level,
    face: (paint, axis, a, b, c, d) => {
      m.face(
        paint,
        [side * axis[0], axis[1], axis[2]],
        point(a),
        point(b),
        point(c),
        d && point(d),
      );
    },
  };
}

/** Physical support for plates, mullions and service panels. */
interface Sheet {
  readonly q: Quad;
  readonly normal: Vec3;
}

/** @param q - Four stations around a convex patch. @param exterior - Exterior hemisphere.
 * @returns Support with its unit diagonal-cross normal so even panels on the rounded
 * ends clear the underlying shell by the requested physical distance.
 */
function sheet(q: Quad, exterior: Vec3): Sheet {
  const [a, b, c, d] = q;
  const ax = b[0] - d[0],
    ay = b[1] - d[1],
    az = b[2] - d[2];
  const bx = c[0] - a[0],
    by = c[1] - a[1],
    bz = c[2] - a[2];
  const nx = ay * bz - az * by,
    ny = az * bx - ax * bz,
    nz = ax * by - ay * bx;
  const sign = nx * exterior[0] + ny * exterior[1] + nz * exterior[2] < 0 ? -1 : 1;
  const length = sign * Math.hypot(nx, ny, nz);
  return { q, normal: [nx / length, ny / length, nz / length] };
}

/** @param s - Supporting facet. @param u - Fraction along its first edge.
 * @param v - Fraction along its last edge. @param lift - Displacement in drawing metres.
 * The interpolant uses the mesh writer's actual 0–2 diagonal even for a twisted bay.
 */
function on(s: Sheet, u: number, v: number, lift: number): Vec3 {
  const [a, b, c, d] = s.q,
    mid = u > v ? b : d;
  const l = 1 - Math.max(u, v),
    r = Math.min(u, v),
    k = Math.abs(u - v);
  return [
    l * a[0] + k * mid[0] + r * c[0] + lift * s.normal[0],
    l * a[1] + k * mid[1] + r * c[1] + lift * s.normal[1],
    l * a[2] + k * mid[2] + r * c[2] + lift * s.normal[2],
  ];
}

/** @param s - Parent skin. @param u - First longitudinal edge. @param end - Last longitudinal edge.
 * @param v - Lower edge. @param top - Upper edge. @param lift - Physical surface offset.
 */
function patch(s: Sheet, u: number, end: number, v: number, top: number, lift: number): Quad {
  return [on(s, u, v, lift), on(s, end, v, lift), on(s, end, top, lift), on(s, u, top, lift)];
}

/** @param d - Current half. @param s - Parent skin. @param paint - Finish.
 * @param u - First longitudinal edge. @param end - Last longitudinal edge.
 * @param v - Lower edge. @param top - Upper edge. @param lift - Depth above the skin.
 */
function mark(
  d: Drawing,
  s: Sheet,
  paint: Paint,
  u: number,
  end: number,
  v: number,
  top: number,
  lift = 0.16,
): void {
  d.face(paint, s.normal, ...patch(s, u, end, v, top, lift));
}

/** @param d - Current half. @param s - Parent skin. @param paint - Crown finish.
 * @param u - First longitudinal edge. @param end - Last longitudinal edge.
 * @param v - Lower edge. @param top - Upper edge. @param rise - Height of the beveled stock.
 * @returns Its top surface, suitable for a second inset. The four independent
 * returns cast a visible shadow along the joint even under a grazing light.
 */
function raised(
  d: Drawing,
  s: Sheet,
  paint: Paint,
  u: number,
  end: number,
  v: number,
  top: number,
  rise: number,
): Sheet {
  const base = patch(s, u, end, v, top, 0);
  const du = (end - u) * 0.035,
    dv = (top - v) * 0.055;
  const cap = patch(s, u + du, end - du, v + dv, top - dv, rise);
  const mid = on(s, (u + end) / 2, (v + top) / 2, 0);
  for (const [i, a] of base.entries()) {
    const j = (i + 1) % 4,
      b = base[j],
      c = cap[j],
      e = cap[i];
    if (!b || !c || !e) throw new RangeError("Incomplete command plate");
    d.face(
      i % 2 ? "slate" : "steel",
      [a[0] + b[0] - 2 * mid[0], a[1] + b[1] - 2 * mid[1], a[2] + b[2] - 2 * mid[2]],
      a,
      b,
      c,
      e,
    );
  }
  d.face(paint, s.normal, ...cap);
  return { q: cap, normal: s.normal };
}

/** Some stations describe only curvature. Keep long straight segments intact at fleet scale.
 * @param values - Stations from stern to bow or bottom to top. @param level - Requested LOD.
 * @param coarse - Original station indices needed to hold the distant silhouette.
 * @param middle - Extra curvature stations retained at medium distance.
 */
function stations<T>(
  values: readonly T[],
  level: number,
  coarse: readonly number[],
  middle: readonly number[],
): readonly T[] {
  return level === 0
    ? values
    : values.filter((_, i) => coarse.includes(i) || (level === 1 && middle.includes(i)));
}

/** @param s - A longitudinal bay. @param spacing - Nominal distance between frames.
 * @param limit - Maximum frames in a bay. End caps curve more rapidly and have
 * short bays, so panel spacing is measured on the ship instead of repeated per cut.
 */
function cells(s: Sheet, spacing: number, limit: number): number {
  return Math.min(limit, Math.max(1, Math.round((s.q[1][2] - s.q[0][2]) / spacing)));
}

/** Extrude a half section along Z, close both ends and fit the exposed bays.
 * @param d - Reflected half. @param sections - Aft-to-forward sections from lower centre to roof centre.
 * @param paints - One finish per contour edge. @param fit - Optional fittings, with U along Z.
 */
function loft(
  d: Drawing,
  sections: readonly (readonly Vec3[])[],
  paints: readonly Paint[],
  fit?: (s: Sheet, bay: number, edge: number) => void,
  facingCap = true,
): void {
  for (const [i, section] of sections.entries()) {
    const previous = sections[i - 1];
    const first = section[0],
      last = section.at(-1);
    if (!first || !last) throw new RangeError("Empty island station");
    const center: Vec3 = [0, (first[1] + last[1]) * 0.5, first[2]];
    for (const [edge, paint] of paints.entries()) {
      const b = section[edge],
        c = section[edge + 1];
      if (!b || !c) throw new RangeError("Incomplete island station");
      if (i === 0 || (facingCap && i === sections.length - 1))
        d.face("steel", i === 0 ? aft : bow, center, b, c);
      if (!previous) continue;
      const a = previous[edge],
        e = previous[edge + 1];
      if (!a || !e) throw new RangeError("Unmatched island frames");
      const s = sheet([a, b, c, e], [c[1] - b[1], b[0] - c[0], 0]);
      d.face(paint, s.normal, ...s.q);
      fit?.(s, i - 1, edge);
    }
  }
}

/** The support room stops short of the cantilever at each end. The long side gallery
 * rises out of the hull crown forward and reappears astern of the engine-room shoulder. */
type Frame = readonly [z: number, width: number, floor: number, roof: number];
const rooms: readonly Frame[] = [
  [-372, 6.8, 43, 61.8],
  [-356, 13.3, 45, 64.1],
  [-315, 15.8, 50, 64.6],
  [-265, 14.9, 53, 64.7],
  [-206, 13.1, 56, 65],
  [-150, 12.3, 53, 65],
  [-105, 13.8, 46, 65.2],
  [-77, 14.6, 42, 65.2],
  [-51, 12.7, 36, 64.2],
  [-47, 9.5, 36.1, 63.8],
];

/** @param d - One side of the island. Long black recesses under the overhang have
 * irregular groups of warm portholes. The stepped bulkhead still reads at distance.
 */
function supportRooms(d: Drawing): void {
  const frames = stations(rooms, d.level, [0, 2, 4, 6, 8, 9], [1, 7]);
  if (d.level === 2) {
    const sections = frames.map(([z, w, y, roof]): Vec3[] => [
      [0, y, z],
      [w * 0.91, y, z],
      [w, roof, z],
      [0, roof, z],
    ]);
    loft(d, sections, ["steel", "trench", "steel"]);
    return;
  }
  const sections = frames.map(([z, w, y, roof]): Vec3[] => [
    [0, y, z],
    [w * 0.82, y, z],
    [w * 0.96, y + 1.7, z],
    [w, roof - 2, z],
    [w * 0.86, roof, z],
    [0, roof, z],
  ]);
  loft(d, sections, ["steel", "slate", "trench", "ash", "steel"], (s, bay, edge) => {
    if (edge !== 2) return;
    const count = d.level === 0 ? cells(s, 9, 5) : cells(s, 20, 2);
    for (let j = 0; j < count; j++) {
      const u = j / count,
        phase = (bay * 7 + j * 3) % 8;
      mark(d, s, phase < 3 ? "carbon" : "steel", u + 0.035 / count, u + 0.87 / count, 0.12, 0.92);
      if (d.level === 0) {
        mark(d, s, "slate", u + 0.87 / count, u + 0.97 / count, 0.04, 0.98, 0.36);
        mark(
          d,
          s,
          phase === 2 ? "ash" : "carbon",
          u + 0.1 / count,
          u + 0.7 / count,
          0.28,
          0.35,
          0.35,
        );
      }
      if (phase < 5) {
        mark(d, s, "window", u + 0.11 / count, u + 0.24 / count, 0.61, 0.71, 0.42);
        if (d.level === 0 && phase < 3)
          mark(d, s, "window", u + 0.38 / count, u + 0.49 / count, 0.61, 0.71, 0.42);
      }
    }
  });
}

/** Width and two elevations follow the thin ledge visible against the dorsal hull.
 * Its foremost end is rounded in plan with a shallow domed roof. */
const blade: readonly Frame[] = [
  [-385, 9.3, 62.5, 68],
  [-380, 17.4, 62.5, 68.1],
  [-357, 20, 62.6, 69.2],
  [-322, 20.8, 63.1, 69.45],
  [-278, 20, 63.6, 69.4],
  [-226, 18.4, 64, 69.35],
  [-182, 17.5, 64.3, 69.4],
  [-140, 18.2, 64, 69.55],
  [-101, 18.1, 64, 69.8],
  [-78, 19.2, 63.3, 70.25],
  [-62, 19.1, 62.1, 72],
  [-50, 17.7, 61.4, 71.4],
  [-39, 13.1, 60.7, 69.35],
  [-32.6, 7.2, 60.5, 66.0],
  [-30, 2.3, 60.7, 63.6],
];

/** @param d - Reflected weather deck. @param s - Flat roof between the eave and centreline.
 * @param bay - Longitudinal frame. Alternating access hatches leave space around the island
 * foot and the aerials. Their seals and cooling fins follow the actual roof camber.
 */
function deckPlates(d: Drawing, s: Sheet, bay: number): void {
  const n = d.level === 0 ? cells(s, 10, 3) : cells(s, 22, 2);
  for (let i = 0; i < n; i++) {
    const u = (i + 0.023) / n,
      end = (i + 0.97) / n;
    mark(d, s, i % 3 === bay % 3 ? "ash" : "slate", u, end, 0.015, 0.24);
    if (d.level === 0) {
      mark(d, s, "steel", u, end, 0.276, 0.32);
      mark(d, s, (i + bay) % 4 === 1 ? "ash" : "dusk", u, end, 0.67, 0.975);
    }
  }
  // The center of these bays is occupied by the tower. Hatches belong on the open deck.
  const start = s.q[0][2],
    end = s.q[1][2];
  if ((start >= -357 && end <= -235) || end - start < 14 || (d.level === 1 && bay % 2 !== 0))
    return;
  const hood = raised(d, s, bay % 3 === 2 ? "ash" : "steel", 0.12, 0.76, 0.35, 0.84, 0.75);
  mark(d, hood, "trench", 0.08, 0.89, 0.13, 0.83);
  const bars = d.level === 0 ? 6 : 2;
  for (let i = 0; i < bars; i++) {
    const u = (i + 0.47) / bars;
    mark(d, hood, "slate", u, u + 0.19 / bars, 0.12, 0.86, 0.34);
  }
}

/** @param d - One side of the full-width command platform. The horizontal shadow line
 * and its thin metal lips wrap around the forward overhang before the support begins.
 */
function weatherDeck(d: Drawing): void {
  const frames = stations(blade, d.level, [0, 2, 5, 8, 10, 12, 14], [1, 3, 7, 13]);
  const sections = frames.map(([z, w, y, h]): Vec3[] => {
    const t = h - y;
    return [
      [0, y, z],
      [w * 0.83, y, z],
      [w, y + 0.22 * t, z],
      [w * 0.982, y + 0.54 * t, z],
      [w * 0.995, y + 0.64 * t, z],
      [w * 0.78, y + 0.92 * t, z],
      [0, h, z],
    ];
  });
  if (d.level === 2) {
    loft(
      d,
      sections.map((profile) => profile.filter((_, i) => i !== 3)),
      ["steel", "ash", "trench", "dusk", "slate"],
    );
    return;
  }
  loft(d, sections, ["steel", "ash", "trench", "slate", "dusk", "slate"], (s, bay, edge) => {
    if (edge === 5) deckPlates(d, s, bay);
    if (edge === 4) {
      const pieces = d.level === 0 ? cells(s, 10, 4) : cells(s, 23, 2);
      for (let j = 0; j < pieces; j++) {
        const u = (j + 0.05) / pieces,
          end = (j + 0.96) / pieces;
        mark(d, s, (bay + j) % 5 === 0 ? "shell" : "ash", u, end, 0.1, 0.86);
      }
    }
    if (edge === 2) {
      const panes = d.level === 0 ? cells(s, 6, 5) : cells(s, 15, 2);
      for (let j = 0; j < panes; j++) {
        const u = (j + 0.11) / panes;
        mark(d, s, (bay + j * 3) % 5 === 0 ? "window" : "steel", u, u + 0.42 / panes, 0.3, 0.67);
        if (d.level === 0) mark(d, s, "ash", u + 0.6 / panes, u + 0.68 / panes, 0.04, 0.94);
      }
    }
  });
}

/** Broad, concave forward root gives way to a constant swept-back blade.
 * The upper station is embedded in the underside of the panoramic bridge. */
type Mast = readonly [y: number, width: number, stern: number, fore: number];
const pylon: readonly Mast[] = [
  [67.3, 15.4, -359.8, -219],
  [70.4, 16, -359.3, -244],
  [75.5, 15.7, -358.2, -277],
  [82, 14.35, -357.1, -293.5],
  [93, 11.6, -356, -300.6],
  [108, 10.6, -361.4, -309.5],
  [135, 9.45, -372.9, -328.2],
  [162, 9.15, -384.6, -347.7],
  [182, 9.8, -393.1, -361.3],
  [194.8, 10.6, -399, -369.0],
];

/** @param row - Horizontal pylon cut. @returns The chamfered perimeter from centre stern to centre bow. */
function mastSection([y, w, a, f]: Mast): Vec3[] {
  const span = f - a;
  return [
    [0, y, a],
    [w * 0.62, y, a + span * 0.025],
    [w, y, a + span * 0.12],
    [w * 0.98, y, f - span * 0.14],
    [w * 0.55, y, f - span * 0.03],
    [0, y, f],
  ];
}

/** @param d - Reflected pylon. @param s - Broad face of one structural course.
 * @param course - Original station interval. Twin dark conduits follow the varying rake.
 * Heavier standing seams and warm service chevrons interrupt the light armour.
 */
function mastPlates(d: Drawing, s: Sheet, course: number): void {
  if (course < 2) {
    if (d.level === 2) return;
    mark(d, s, "ash", 0.025, 0.66, 0.12, 0.84);
    mark(d, s, "slate", 0.69, 0.98, 0.32, 0.46);
    return;
  }
  for (const [u, end] of [
    [0.105, 0.255],
    [0.63, 0.795],
  ] as const) {
    mark(d, s, "steel", u, end, 0, 1, 0.26);
    if (d.level === 2) continue;
    mark(d, s, "trench", u + 0.017, end - 0.021, 0.045, 0.97, 0.48);
    if (d.level === 0) {
      const cover = raised(d, s, "dusk", u - 0.047, u - 0.009, 0.008, 0.998, 0.81);
      mark(d, cover, "ash", 0.16, 0.82, 0.19, 0.23);
      for (const v of [0.18, 0.61, 0.8])
        mark(d, s, "slate", u + 0.024, end - 0.026, v, v + 0.027, 0.68);
    }
  }
  if (d.level === 2) return;
  const courses = d.level === 0 ? 4 : 2;
  for (let j = 0; j < courses; j++) {
    const v = (j + 0.023) / courses,
      end = (j + 0.93) / courses;
    mark(d, s, (j + course) % 5 === 0 ? "ash" : "dusk", 0.286, 0.473, v, end);
    mark(d, s, (j + course) % 4 === 0 ? "shell" : "pale", 0.49, 0.606, v + 0.014, end);
    if (d.level === 0) {
      mark(d, s, (j + 2 * course) % 5 === 0 ? "ash" : "pale", 0.835, 0.975, v, end);
      mark(d, s, "slate", 0.035, 0.084, v + 0.025, end - 0.012);
    }
  }
  if (course === 5) {
    mark(d, s, "slate", 0.015, 0.295, 0.33, 0.6, 0.8);
    mark(d, s, "gold", 0.1, 0.165, 0.36, 0.58, 0.96);
    mark(d, s, "gold", 0.18, 0.203, 0.36, 0.58, 0.96);
  }
}

/** @param d - One pylon face set. The apparatus has a broad side and four rolled
 * corners. A handful of projecting inspection ledges breaks the aft outline.
 */
function commandPylon(d: Drawing): void {
  const frames = stations(pylon, d.level, [0, 2, 4, 6, 9], [3, 5, 8]);
  for (const [i, lower] of frames.entries()) {
    const upper = frames[i + 1];
    if (!upper) continue;
    const bottom = mastSection(lower),
      top = mastSection(upper);
    const original = pylon.indexOf(lower);
    for (let j = 0; j < 5; j++) {
      const a = bottom[j],
        b = bottom[j + 1],
        c = top[j + 1],
        e = top[j];
      if (!a || !b || !c || !e) throw new RangeError("Missing pylon corner");
      const exterior: Vec3 = [b[2] - a[2], 0, a[0] - b[0]];
      const s = sheet([a, b, c, e], exterior);
      const paint = j === 2 ? "shell" : j < 2 ? "ash" : "pale";
      d.face(paint, s.normal, ...s.q);
      if (i === 0) d.face("steel", down, a, b, [0, lower[0], (lower[2] + lower[3]) * 0.5]);
      if (i === frames.length - 2)
        d.face("slate", up, e, c, [0, upper[0], (upper[2] + upper[3]) * 0.5]);
      if (j === 2) mastPlates(d, s, original);
      if (d.level === 2 || j === 2 || (d.level === 1 && j !== 1 && j !== 3)) continue;
      mark(d, s, j === 1 ? "slate" : "dusk", 0.16, 0.93, 0.05, 0.9);
      if (d.level === 0) {
        mark(d, s, j === 3 ? "shell" : "ash", 0.21, 0.77, 0.09, 0.44, 0.35);
        mark(d, s, "slate", 0.09, 0.94, 0.91, 0.952, 0.31);
      }
      if (j === 0 && original === 7) raised(d, s, "ash", 0.02, 0.94, 0.91, 0.998, 7);
    }
  }
}

/** Original coarse sections retained only for the aft service body. The forward
 * cap is a different assembly: its boundaries are the Levels' actual window chords. */
type Pod = readonly [z: number, beam: number, depth: number];
const rearPod: readonly Pod[] = [
  [-430, 2.15, 0.37],
  [-427.1, 7.9, 0.58],
  [-422.6, 13.5, 0.79],
  [-413.3, 18.6, 0.98],
  [-399, 20.25, 1.05],
  [-380, 20.55, 1.03],
];

/** Split one convex cap polygon against a drawing coordinate. The hull's
 * portal remains clear without inheriting a rectangular slab across its threshold. */
function keep(poly: readonly Vec3[], axis: 0 | 1, limit: number, sign: -1 | 1): Vec3[] {
  return poly.flatMap((p, i) => {
    const next = poly[(i + 1) % poly.length] ?? p;
    const a = (p[axis] - limit) * sign,
      b = (next[axis] - limit) * sign;
    const inA = a >= 0,
      inB = b >= 0;
    if (inA === inB) return inA ? [p] : [];
    const u = a / (a - b);
    const intersection: Vec3 = [p[0] + (next[0] - p[0]) * u, p[1] + (next[1] - p[1]) * u, p[2]];
    return inA ? [p, intersection] : [intersection];
  });
}

/** The upper bridge keeps the exact Levels window section. Its crown and
 * belly instead carry the silver tower plate forward around that opening.
 * @returns Rings in the ship drawing's metres, sharing the aft transom.
 */
function salonSkin() {
  const c = resolveQuarters(handSalonFixture);
  const outline = deckFootprint(c);
  const { base, scale } = handRoomMounts.dooku;
  const head = c.height - c.cowl;
  const camber = (z: number) => 1 - (z - c.aft) / (c.shoulder + c.bowRadius - c.aft);
  const yAt = (y: number, rise: number, z: number) => base[1] + (y + rise * camber(z)) * scale[1];
  // The aft two vertices meet the adjoining housing exactly. The same
  // rake chart used by Levels prevents a new fairing over the glass belt.
  const ring = (y: number, rake: number, edge: number, rise = 0): Vec3[] =>
    outline.map(([x, , z], i) => {
      const along = Math.max(0, z - c.shoulder);
      const rim = (rake * c.rake) / c.halfWidth;
      return [
        base[0] + x * (1 + rim + edge / c.halfWidth) * scale[0],
        yAt(y, rise, z),
        i < 2 ? salonJunction.z : base[2] + (z + along * (rim + edge / c.bowRadius)) * scale[2],
      ];
    });

  const dripY = head + 0.095;
  const sillY = c.sill - 0.075;
  return {
    base,
    windowHead: ring(dripY, 1 - (dripY - head) / c.cowl, 0),
    drip: ring(dripY, 0.97, 0.36),
    brow: ring(head + 0.64, 0.98, 0.55, 0.28),
    shoulder: ring(c.height + 0.16, 0.64, 0.41, 1.95),
    roof: ring(c.height + 0.46, 0.44, 0.22, 2.85),
    roofCenter: yAt(c.height + 0.46, 2.85, 0),
    sill: ring(sillY, 0, 0),
    lip: ring(sillY, 0, 0.48),
    hip: ring(0.13, 0, 0.62, -0.22),
    heel: ring(-0.49, 0, 0.29, -0.7),
    keel: ring(-1.82, 0, -1.24, -2.12),
    keelCenter: yAt(-1.82, -2.12, 0),
    floor: ring(-0.048, 0, 0),
  };
}
type SalonSkin = ReturnType<typeof salonSkin>;

/** Match the last service-housing section to the same exposed crown and
 * belly edges. This makes a single continuous loft rather than attaching
 * separate pods or allowing opaque plates to run forward into the room. */
function observationServiceHousing(d: Drawing, s: SalonSkin): void {
  const j = salonJunction;
  const rear = stations(rearPod, d.level, [0, 2, 4, 5], [1, 3]);
  const old = rear.map(([z, w, k]): Vec3[] => [
    [0, 196 - 4.8 * k, z],
    [0.7 * w, 196 - 4.4 * k, z],
    [0.85 * w, 196 - 3.4 * k, z],
    [0.98 * w, 196 - 1.2 * k, z],
    [w, 197.7, z],
    [0.92 * w, 203.5, z],
    [0.81 * w, 205.2 + 0.65 * k, z],
    [0.69 * w, 205.2 + 3.1 * k, z],
    [0.56 * w, 205.2 + 4 * k, z],
    [0, 205.4 + 4.9 * k, z],
  ]);
  const aft = (r: Vec3[]) => {
    const p = r[1];
    if (!p) throw new RangeError("Missing observation-cap root");
    return p;
  };
  const full: Vec3[] = [
    [0, aft(s.keel)[1], j.z],
    aft(s.keel),
    aft(s.heel),
    aft(s.hip),
    aft(s.lip),
    aft(s.drip),
    aft(s.brow),
    aft(s.shoulder),
    aft(s.roof),
    [0, aft(s.roof)[1], j.z],
  ];
  // Retain every shoulder on the film-facing draw. At fleet scale only
  // intermediate flourishes collapse; window, roof and keel still meet.
  const reduce = (row: Vec3[]) =>
    row.filter((_, n) => d.level < 2 || [0, 1, 2, 4, 5, 8, 9].includes(n));
  const rim = reduce(full);
  const paint: Paint[] =
    d.level === 2
      ? ["steel", "ash", "shell", "ash", "shell", "shell"]
      : ["steel", "ash", "ash", "shell", "ash", "steel", "ash", "shell", "shell"];
  loft(d, [...old.map(reduce), rim], paint, undefined, false);
  // Close the transom only behind the Levels' aft wall; retain the portal.
  const sides = keep(rim, 0, j.gateHalf, 1);
  const inner = keep(rim, 0, j.gateHalf, -1);
  for (const outside of [sides, keep(inner, 1, j.gateBottom, -1), keep(inner, 1, j.gateTop, 1)]) {
    const p = outside[0];
    if (!p) continue;
    for (let i = 1; i + 1 < outside.length; i++) {
      const q = outside[i],
        r = outside[i + 1];
      if (!q || !r) continue;
      const twiceArea = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
      if (Math.abs(twiceArea) > 1e-8) d.face("steel", bow, p, q, r);
    }
  }
}

/** Seal the actual shared hull lips without crossing the pressure panes.
 * @param m - Host writer that groups armour into distinct pickable surfaces.
 * @param d - Centreline drawing in unscaled hull metres.
 * @param f - Crown and keel rings shared with the aft tower.
 */
function observationCap(m: Skin, d: Drawing, f: SalonSkin): void {
  const band = (lower: Vec3[], upper: Vec3[], paint: Paint, normal?: Vec3, plates = false) => {
    for (const [i, a] of lower.entries()) {
      // The service housing has the only closure at the common transom.
      if (i === 0) continue;
      const j = (i + 1) % lower.length;
      const b = lower[j],
        B = upper[j],
        A = upper[i];
      if (!b || !B || !A) throw new RangeError("Open observation-cap band");
      const s = sheet([a, b, B, A], normal ?? [b[2] - a[2], 0, a[0] - b[0]]);
      if (!plates || d.level === 2) {
        d.face(paint, s.normal, ...s.q);
        continue;
      }
      // Partition the actual metal. A detached trim fin must not remain
      // suspended when the primary visor separates from the tower.
      const joint = d.level === 0 ? 2.6 : 5.2;
      const n = Math.min(7, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / joint));
      let start = 0;
      for (let k = 0; k < n; k++) {
        const seam = (k + 0.045) / n,
          end = (k + 0.955) / n;
        d.face(paint, s.normal, ...patch(s, start, seam, 0, 1, 0));
        d.face((i + k) % 4 === 0 ? "pale" : "shell", s.normal, ...patch(s, seam, end, 0, 1, 0));
        start = end;
      }
      d.face(paint, s.normal, ...patch(s, start, 1, 0, 1, 0));
    }
  };
  const plate = (r: Vec3[], cy: number, axis: Vec3, paint: Paint) => {
    const center: Vec3 = [f.base[0], cy, f.base[2]];
    for (const [i, a] of r.entries()) {
      const b = r[(i + 1) % r.length];
      if (!b) throw new RangeError("Open observation-cap plate");
      d.face(paint, axis, center, a, b);
    }
  };

  m.withOwner("bridge.salon.visor", () => {
    band(f.windowHead, f.drip, "steel", down);
    if (d.level === 2) band(f.drip, f.roof, "shell");
    else {
      band(f.drip, f.brow, "steel");
      band(f.brow, f.shoulder, "ash");
      band(f.shoulder, f.roof, "ash", undefined, true);
    }
    plate(f.roof, f.roofCenter, up, "shell");
  });

  m.withOwner("bridge.salon.chin", () => {
    // All metal above the walking deck stops against its outer wall.
    band(f.sill, f.lip, "steel", up);
    if (d.level === 2) band(f.heel, f.lip, "shell");
    else {
      band(f.hip, f.lip, "ash");
      band(f.heel, f.hip, "shell");
    }
    band(f.keel, f.heel, "ash");
    plate(f.keel, f.keelCenter, down, "steel");
    const floor = f.floor[0];
    if (!floor) throw new RangeError("Missing salon floor pan");
    plate(f.floor, floor[1], up, "steel");
  });
}

/** One yard on the main deck or the observation head. Rake is a displacement toward
 * the stern in metres at the tip. Stations can change radius without turning into
 * zero-area tip quads. The housing embeds into its supporting roof.
 */
type Yard = readonly [
  x: number,
  z: number,
  foot: number,
  tip: number,
  radius: number,
  rake: number,
];
const yards: readonly Yard[] = [
  [0, -402, 210.6, 229, 2.2, 8.1],
  [1.45, -398.8, 210.4, 220.5, 1.07, 4.15],
  [0.6, -351.1, 210.2, 219.6, 1.45, 0.9],
  [-3.4, -368.7, 210.2, 215.4, 0.8, 0.4],
  [1.6, -386.8, 210.3, 216.2, 1.04, 0.7],
  [2.2, -418.5, 207.7, 213.9, 0.94, 0.4],
  [0, -125.9, 69.2, 100, 3.75, 0.9],
  [3.0, -113.8, 69.0, 98.2, 2.12, 4.6],
  [-5.3, -102.5, 68.8, 95, 1.95, 2.65],
  [-3.2, -132, 69.1, 79.2, 1.15, 0.5],
  [-3.8, -167.2, 68.9, 81, 1.48, 0.6],
  [4.8, -92, 69.0, 77.8, 1.37, 1.0],
  [5.5, -144.5, 68.9, 77, 1.04, 0.55],
  [0, -364.2, 68.2, 88.8, 1.89, 0.6],
  [-5.6, -371, 67.7, 78.2, 1.05, 0.5],
  [5.5, -379.5, 67.4, 76.8, 1.05, 0.5],
  [-4.8, -217, 68.4, 73.6, 0.8, 0.6],
  [4.3, -192, 68.4, 73.9, 0.8, 0.5],
];

/** @param d - Unreflected drawing. @param yard - Position, elevation range, housing radius and rake.
 * Paired side yards are explicitly positioned. The mast count therefore stays independent
 * of the two mirrored hull halves, including for centreline aerials.
 */
function aerial(d: Drawing, [x, z, foot, tip, radius, rake]: Yard): void {
  const count = d.level === 0 ? (radius > 1.65 ? 7 : 5) : d.level === 1 ? 5 : 4;
  const ring = (j: number, t: number, r: number): Vec3 => {
    const a = (2 * Math.PI * j) / count;
    return [
      x + radius * r * Math.cos(a),
      foot + t * (tip - foot),
      z - t * rake + radius * r * Math.sin(a),
    ];
  };
  const profile: readonly (readonly [fraction: number, radius: number, paint: Paint])[] =
    d.level === 2
      ? [
          [0, 0.84, "ash"],
          [0.4, 0.53, "shell"],
        ]
      : d.level === 1
        ? [
            [0, 1, "steel"],
            [0.19, 0.81, "ash"],
            [0.39, 0.35, "pale"],
          ]
        : [
            [0, 1, "steel"],
            [0.13, 0.96, "slate"],
            [0.34, 0.69, "dusk"],
            [0.39, 0.32, "shell"],
            [0.68, 0.22, "pale"],
          ];
  for (const [i, [h, r, paint]] of profile.entries()) {
    const next = profile[i + 1];
    for (let j = 0; j < count; j++) {
      const a = ring(j, h, r),
        b = ring(j + 1, h, r);
      const normal: Vec3 = [a[0] - x, 0, a[2] - z + h * rake];
      if (next)
        d.face(paint, normal, a, b, ring(j + 1, next[0], next[1]), ring(j, next[0], next[1]));
      else d.face(paint, normal, a, b, [x, tip, z - rake]);
    }
  }
}

/** @param d - Unreflected roof. The shallow oval radome surrounds the foot of the
 * raked observation aerial but never obscures the split antenna above it.
 */
function radome(d: Drawing): void {
  const count = d.level === 0 ? 14 : 8;
  const point = (i: number, r: number, h: number): Vec3 => {
    const a = (2 * Math.PI * i) / count;
    return [4.8 * r * Math.cos(a), h, -406 + 8.2 * r * Math.sin(a)];
  };
  for (let i = 0; i < count; i++) {
    const foot = point(i, 0.98, 209.8),
      next = point(i + 1, 0.98, 209.8);
    const rim = point(i, 1, 211.8),
      end = point(i + 1, 1, 211.8);
    const shoulder = point(i, 0.67, 213.5),
      adjacent = point(i + 1, 0.67, 213.5);
    const axis: Vec3 = [foot[0], 0, foot[2] + 406];
    d.face("steel", axis, foot, next, end, rim);
    d.face(i % 4 === 0 ? "ash" : "dusk", up, rim, end, adjacent, shoulder);
    d.face("shell", up, shoulder, adjacent, [0, 214.6, -406]);
  }
}

/** Fabricate the entire superstructure as one semantic command assembly. The
 * cantilevered island, swept pylon and overhanging bridge run through all LODs.
 * @param m - Prepared bridge writer, with its selected detail and dimensional controls.
 */
export function bridge(m: Skin): void {
  const salon = salonSkin();
  for (const side of [-1, 1]) {
    const d = drawing(m, side);
    supportRooms(d);
    weatherDeck(d);
    commandPylon(d);
    observationServiceHousing(d, salon);
  }
  const d = drawing(m, 1);
  observationCap(m, d, salon);
  if (d.level < 2) radome(d);
  for (const [i, yard] of yards.entries()) {
    if (d.level === 1 && [3, 5, 11, 12, 14, 16, 17].includes(i)) continue;
    if (d.level === 2 && ![0, 2, 6, 7, 8, 13].includes(i)) continue;
    // The old pod carried two aerials over the forward blister. They no
    // longer have support on the shallow visor, regardless of room dressing.
    if (yard[2] > 200 && yard[1] > -373) continue;
    aerial(d, yard);
  }
}
