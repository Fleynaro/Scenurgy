import type { Vec3 } from "@scenurgy/contracts";
import { sample } from "../../shared/paint";
import { bays, courses, flank, local, longitude, polar } from "./courses";
import type { Course } from "./courses";
import type { StationMesh } from "./mesh";

/** @param m - Open framework. @param y - Shared elevation.
 * @param before - Previous course cut. @param after - Next course cut.
 * @param direction - Hemisphere sign.
 * Bridge two different chord lengths with a horizontal deck following the
 * removed arc. The middle triangle covers the gap between chord and arc fans.
 */
function terrace(
  m: StationMesh,
  y: number,
  before: number,
  after: number,
  direction: number,
): void {
  if (before === after) return;
  const count = bays(m.level);
  const lo = Math.min(before, after),
    hi = Math.max(before, after);
  const normal: Vec3 = [0, direction * Math.sign(after - before), 0];
  const centre = local(Math.sqrt(1 - y * y) * Math.cos(longitude(lo, count)), y, 0);
  for (const sign of [-1, 1]) {
    for (let i = lo; i < hi; i++) {
      const a = polar(y, longitude(sign * i, count)),
        b = polar(y, longitude(sign * (i + 1), count));
      if (i > 0) m.face("shadow", normal, centre, a, b);
    }
  }
  m.face("shadow", normal, centre, polar(y, longitude(-hi, count)), polar(y, longitude(hi, count)));
}

/** @param m - Open framework. @param variation - Panel seed. @param course - One gap between decks.
 * Build an irregular silhouette in depth as well as in elevation. Each
 * projecting deck starts in the backing wall and stops inside the sphere.
 */
function skeleton(m: StationMesh, { low, high, cut, row }: Course, variation: number): void {
  const angle = longitude(cut, bays(m.level)),
    cos = Math.cos(angle),
    sin = Math.sin(angle);
  const corner = (y: number, side: number) => polar(y, side * angle);
  m.face("shadow", flank, corner(low, -1), corner(low, 1), corner(high, 1), corner(high, -1));
  const tiers = m.level === 0 ? Math.ceil((high - low) * 91) : m.level === 1 ? 3 : 1;
  const ribs = m.level === 0 ? 3 + Math.round(7 * Math.min(1, angle / 1.1)) : m.level === 1 ? 5 : 2;
  const up: Vec3 = [0, 1, 0];
  const side = local(0, 0, 1);
  const bottom = Math.sqrt(1 - low * low),
    top = Math.sqrt(1 - high * high);
  for (let tier = 0; tier < tiers; tier++) {
    const dy = (high - low) / tiers;
    const y = low + (tier + 0.17) * dy;
    const h = Math.min(0.005, dy * 0.46);
    const reach = bottom + ((top - bottom) * (y - low)) / (high - low);
    const root = reach * cos,
      span = reach * sin;
    const base = 600000 + 2048 * row + tier * 128;
    const depth = reach - root;
    const lengthScale = 0.19 + 0.46 * sample(variation, base + 124);
    for (let i = 0; i < ribs; i++) {
      const key = base + i * 10;
      const r = (k: number) => sample(variation, key + k);
      // Stagger the ribs through the depth of the opening. Wide, touching
      // shelves would read as a single smooth staircase when seen from above.
      const spacing = (2 * span) / ribs;
      const a = spacing * (i + 0.06 + r(1) * 0.29) - span;
      const b = a + spacing * (0.08 + r(2) * 0.38);
      const edge = Math.sqrt(Math.max(0, reach * reach - Math.max(a * a, b * b)));
      const length = Math.min((edge - root) * 0.96, depth * lengthScale * (0.14 + 0.86 * r(0)));
      if (length < 0.00015) continue;
      const end = root + length;
      const tint = r(3) < 0.2 ? "ash" : r(3) < 0.49 ? "slate" : "steel";
      m.face(tint, up, local(root, y, a), local(end, y, a), local(end, y, b), local(root, y, b));
      const z = a + b > 0 ? b : a;
      m.face(
        r(4) < 0.3 ? "armour" : tint,
        side,
        local(root, y, z),
        local(end, y, z),
        local(end, y + h, z),
        local(root, y + h, z),
      );
      m.face(
        r(5) < 0.37 ? "pale" : tint,
        flank,
        local(end, y, a),
        local(end, y, b),
        local(end, y + h, b),
        local(end, y + h, a),
      );
      if (m.level === 2) continue;
      if (r(6) < 0.45) {
        const start = root + length * 0.1;
        const stop = root + length * (0.2 + 0.61 * r(7));
        const dh = Math.min(high - y, dy * (1 + r(8) * 4));
        m.face(
          r(9) < 0.2 ? "ash" : "steel",
          flank,
          local(start, y, a),
          local(start, y, b),
          local(stop, y + dh, b),
          local(stop, y + dh, a),
        );
      } else {
        const thick = Math.min(0.008, spacing * 0.08);
        const topY = Math.min(high, y + dy * 3);
        m.face(
          tint,
          flank,
          local(root + 0.0004, y, z),
          local(root + 0.0004, y, z + thick),
          local(root + 0.0004, topY, z + thick),
          local(root + 0.0004, topY, z),
        );
      }
      if (m.level === 0 && r(7) > 0.83) {
        const w = Math.min(0.009, (b - a) * 0.6);
        m.face(
          "light",
          flank,
          local(end + 0.00025, y, a),
          local(end + 0.00025, y, a + w),
          local(end + 0.00025, y + h, a + w),
          local(end + 0.00025, y + h, a),
        );
      }
    }
    // Torn strips continue the spherical skin a short way into the cut.
    // Their taper and separate heights break the otherwise straight saw line.
    for (const sign of [-1, 1]) {
      const k = base + (sign > 0 ? 110 : 115);
      const start = sign * angle;
      const end = start * (1 - (0.025 + 0.17 * sample(variation, k)));
      const tip = polar(y, end, reach);
      const first = polar(y, start, reach);
      const cap = Math.min(high, y + dy * (0.35 + sample(variation, k + 2) * 0.47));
      const tint = sample(variation, k + 3) > 0.5 ? "armour" : "slate";
      // Both horizontal edges are parallel chords. A radial offset on
      // just one corner can fold a narrow ribbon at the coarser poles.
      const capReach = bottom + ((top - bottom) * (cap - low)) / (high - low);
      m.face(tint, first, first, tip, polar(cap, end, capReach), polar(cap, start, capReach));
      if (m.level !== 2)
        m.face("steel", up, first, tip, polar(y, end, reach * 0.95), polar(y, start, reach * 0.95));
    }
  }
}

/** @param m - Work site. Keep the two sides of the equatorial collar intact
 * independently while exposing stepped chord walls and projecting stock.
 * @param variation - Addressable surface and framework seed.
 */
export function framework(m: StationMesh, variation: number): void {
  let previous = 0;
  for (const course of courses(m.level, m.params.incompleteness, variation)) {
    const { low, high, cut } = course;
    const side = low > 0 ? 1 : -1;
    terrace(m, side === 1 ? low : high, previous, cut, side);
    if (cut > 0) skeleton(m, course, variation);
    previous = cut;
  }
}
