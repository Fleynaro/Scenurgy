import type { Vec3 } from "@scenurgy/contracts";
import { up } from "../cruiser/mesh";
import { plate, section, type Frame } from "./loft";
import type { Paint, Skin } from "./skin";

/** @param x - Across one half-hull. @param z - Longitudinal coordinate.
 * @param h - Clearance above the local skin. @returns A point supporting a deck fitting.
 * A patch can straddle the join with the centre deck, which is horizontal across X.
 */
function foot(x: number, z: number, h: number): Vec3 {
  const f = section(z);
  return x <= f[1] ? [x, f[3] + h, z] : plate(f, x, 1, h);
}

/** @param m - Receiving half. @param x - Base centre. @param z - Base station.
 * @param width - Transverse half-span. @param depth - Longitudinal half-span.
 * @param top - Rise above the plating. @param paint - Crown finish. @param clip - Corner truncation.
 * Octagonal equipment plinth with a raked bolting plane and a skirt sunk into
 * the local slope. Each perimeter edge shares its ends with the adjoining cap.
 */
function plinth(
  m: Skin,
  x: number,
  z: number,
  width: number,
  depth: number,
  top: number,
  paint: Paint,
  clip: number,
): void {
  const loop = [
    [-width + clip, -depth],
    [width - clip, -depth],
    [width, -depth + clip],
    [width, depth - clip],
    [width - clip, depth],
    [-width + clip, depth],
    [-width, depth - clip],
    [-width, -depth + clip],
  ] as const;
  const scale = 0.89;
  for (const [i, [a, b]] of loop.entries()) {
    const [u, v] = loop[(i + 1) % loop.length] ?? loop[0];
    const p = foot(x + a * scale, z + b * scale, top),
      q = foot(x + u * scale, z + v * scale, top);
    m.face(
      i % 2 === 0 ? "ash" : "slate",
      [v - b, 0, a - u],
      foot(x + a, z + b, -2),
      foot(x + u, z + v, -2),
      q,
      p,
    );
    m.face(paint, up, foot(x, z, top), p, q);
  }
}

/** @param m - Receiving half. @param z - Axial location of a maintenance recess.
 * The dark inner bed is bounded by pale shoulders, a chamfered rim and grille
 * packs. Fine seams and caps share the material batches of the wing.
 */
function manifold(m: Skin, z: number): void {
  const x = 86,
    deck = 1.52;
  plinth(m, x, z, 20, 21, deck, "slate", 9);
  if (m.level === 2) return;
  plinth(m, x, z, 18.4, 19.2, deck + 0.63, "trench", 8.8);
  const casework = (p: Paint, l: number, r: number, a: number, b: number, h: number) => {
    // Follow the local deck slope. A horizontal crown would rise by a whole
    // storey on the outer edge at the narrow waist of the hull.
    const at = (u: number, v: number, rise: number) => foot(x + u, z + v, deck + rise);
    const la = at(l, a, h),
      ra = at(r, a, h),
      rb = at(r, b, h),
      lb = at(l, b, h);
    const u = at(l, a, 0.25),
      v = at(r, a, 0.25),
      w = at(r, b, 0.25),
      t = at(l, b, 0.25);
    m.face(p, up, la, ra, rb, lb);
    m.face(p, [1, 0, 0], v, w, rb, ra);
    m.face(p, [-1, 0, 0], u, t, lb, la);
    m.face(p, [0, 0, -1], u, v, ra, la);
    m.face(p, [0, 0, 1], t, w, rb, lb);
  };
  for (const s of [-1, 1]) {
    const offset = 12.9 * s;
    casework("shell", -9, 11, offset - 3, offset + 3, 3.1);
    casework("steel", -3, 8, offset - 1.85, offset + 1.85, 3.4);
    casework("ash", -12, -6, s * 7 - 3.1, s * 7 + 3.1, 4.1);
    casework("dusk", 6.4, 13.4, s * 7 - 2.5, s * 7 + 2.5, 2.4);
    if (m.level === 0) {
      for (let i = 0; i < 4; i++) {
        const dx = -2.7 + i * 2.6;
        casework("pale", dx, dx + 1.2, offset - 1.95, offset + 1.95, 4.06);
      }
      casework("window", 10.6, 13, s * 7 - 0.6, s * 7 + 0.6, 2.8);
    }
  }
  casework("stripe", -15, -12, -6, 6, 4.3);
  casework("steel", -11, 5, -8, 8, 4.8);
  casework("ash", -10, 3, -6.7, 6.7, 6.9);
  casework("slate", -8, 2.6, -5.9, 5.9, 7.5);
  casework("dusk", -7, -0.3, -4.8, 4.8, 8.4);
  if (m.level === 1) return;
  for (let j = 0; j < 5; j++) {
    const t = j * 1.8 - 4;
    casework("steel", -8, -1, t, t + 0.77, 8.74);
  }
  for (let j = 0; j < 3; j++) {
    const y = j * 3.2 - 3.2;
    casework(j === 1 ? "gold" : "ash", 4.1, 13, y - 0.91, y + 0.91, 3.5);
    casework("slate", 9, 10.1, y - 1.04, y + 1.04, 3.91);
  }
  casework("carbon", -5, -1, -1.6, 1.6, 9.04);
  casework("signal", -3.7, -2.4, -0.54, 0.54, 9.32);
}

/** @param m - Receiving wing. @param x - Lateral centre. @param z - Longitudinal centre.
 * @param width - Total span. @param depth - Total length.
 * @param dorsal - Optional inspection overlay under the foredeck grille.
 * Break the dark radiator well into alternating bars and low fins following the armour rake.
 */
function grille(
  m: Skin,
  x: number,
  z: number,
  width: number,
  depth: number,
  dorsal?: (f: Frame) => Frame,
): void {
  const patch = (p: Paint, a: number, b: number, c: number, d: number, h: number) => {
    const point = (u: number, v: number) => {
      const X = x + width * (u - 0.5),
        Z = z + depth * (v - 0.5);
      return dorsal ? plate(dorsal(section(Z)), X, 1, h) : foot(X, Z, h);
    };
    m.face(p, up, point(a, c), point(b, c), point(b, d), point(a, d));
  };
  patch("ash", 0, 1, 0, 1, 0.73);
  patch("carbon", 0.022, 0.978, 0.085, 0.915, 1.12);
  if (m.level !== 0) return;
  const n = Math.ceil(width / 3.3);
  for (let i = 0; i < n; i++) {
    const start = 0.024 + (0.95 * i) / n;
    patch(i % 3 ? "slate" : "steel", start, start + 0.64 / n, 0.12, 0.88, 1.47);
    patch("dusk", start, start + 0.24 / n, 0.14, 0.82, 1.75);
  }
  patch("steel", 0.05, 0.91, 0.45, 0.58, 1.92);
}

/** @param m - Mirrored half-hull. The repeated clustered machinery runs down
 * the broad aft shoulder. Small vents and radiators pick out the forward rake.
 * @param dorsal - Match the surface used by the optional shoulder.
 * @param shoulder - The refit owns its rigid decorations above the raised belt.
 */
export function fittings(m: Skin, shoulder?: () => void, dorsal?: (f: Frame) => Frame): void {
  if (shoulder) shoulder();
  else for (const z of [-237, -173, -109, -45]) manifold(m, z);
  grille(m, 98, 29, 60, 13, dorsal);
  if (m.level === 2) return;
  grille(m, 64, 176, 24, 6);
  grille(m, 66, 204, 24, 6);
  grille(m, 70, 265, 4.5, 38);
  grille(m, 36, 337, 14, 6);
  grille(m, 97, -288, 26, 11);
  for (const z of [113, 218, 312, 384]) {
    const x = section(z)[1] + 9;
    plinth(m, x, z, 4.2, 8.1, 2.4, "ash", 1.55);
    if (m.level === 0) grille(m, x + 13, z, 6, 9);
  }
}
