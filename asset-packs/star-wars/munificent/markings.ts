import type { Vec3 } from "@scenurgy/contracts";
import { bend, station } from "./profile";
import type { Paint, Skin } from "./skin";

// The insignia is laid out in the developed sheet before bending it around
// the shoulder. Its two axes have different units. At the centre of the badge
// one complete quarter turn covers about 124 units along the local tangent.
type Ink = (angle: number, radius: number) => Vec3;
const outward: Vec3 = [1, 1, 0];

/**
 * @param m - Current leaf.
 * @param at - Converts local polar coordinates into lifted points on its skin.
 * @param count - Number of sides in the polygon.
 * @param from - Radius of the central aperture.
 * @param to - Outer radius at a polygon corner.
 * @param paint - Enamel of this annulus.
 * @param slit - Half of the angular space to leave between adjacent sectors.
 */
function band(
  m: Skin,
  at: Ink,
  count: number,
  from: number,
  to: number,
  paint: Paint,
  slit = 0,
): void {
  for (let i = 0; i < count; i++) {
    const a = (i * 2 * Math.PI) / count + slit,
      b = ((i + 1) * 2 * Math.PI) / count - slit;
    // The longest chord of the crest cuts through the convex skin if drawn
    // as a single straight edge. Bisect the face in the sheet's own plane.
    const middle = (a + b) / 2,
      k = Math.cos((b - a) / 2);
    const l = at(middle, from * k),
      r = at(middle, to * k);
    m.face(paint, outward, at(a, from), at(a, to), r, l);
    m.face(paint, outward, l, r, at(b, to), at(b, from));
  }
}

/** @param m - One already oriented leaf.
 * The motif stays geometry at every distance, so neither image URLs nor a
 * custom material pass are required by the worker or the selection buffer.
 */
export function insignia(m: Skin): void {
  if (!m.params.insignia) return;
  const sun = m.params.livery === "banking";
  // Place the centre just forward of the expansion groove, 56.2% of the
  // way down the arc. A radius of about 32 drawing units gives the emblem
  // a diameter near 6.4% of the profile length. The extra 0.8 at distance
  // covers the change in sagitta when each 5-degree strip becomes 15 degrees.
  const lift = m.level === 2 ? 2.3 : 1.5;
  const at: Ink = (a, r) =>
    bend(station(197 + r * Math.cos(a)), 0.562 + (r * Math.sin(a)) / 124, 1, lift);
  const centre = at(0, 0);
  const count = sun ? 16 : 6;
  for (let i = 0; i < count; i++) {
    const a = (i * 2 * Math.PI) / count,
      b = ((i + 1) * 2 * Math.PI) / count;
    // The central polygon is solid. Its edge meets the first ring exactly,
    // which avoids stacking coplanar coloured discs on the same part.
    m.face(sun ? "trench" : "stripe", outward, centre, at(a, 10), at(b, 10));
    if (sun) m.face("carbon", outward, at(a, 20), at((a + b) / 2, 33), at(b, 20));
  }
  if (sun) {
    band(m, at, count, 10, 13, "steel");
    band(m, at, count, 13, 17, "pale");
    band(m, at, count, 17, 20, "carbon");
    return;
  }
  // Six pointed spokes plus broken white fields. Split each white field near
  // its midpoint in radius, too. A single broad panel would sink into the lip.
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    m.face("stripe", outward, at(a - 0.125, 10), at(a, 31), at(a + 0.125, 10));
  }
  band(m, at, 6, 10, 21, "ceramic", 0.103);
  band(m, at, 6, 21, 32, "ceramic", 0.037);
}
