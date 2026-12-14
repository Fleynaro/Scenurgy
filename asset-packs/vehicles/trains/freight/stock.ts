import type { Car, Paint, Pen, V } from "../mesh";
import { digits } from "../digits";

/** Signed halves of a symmetric section. +X is right while looking along +Z. */
export const sides = [-1, 1] as const;
/** @param sign - Signed cross-track direction. @returns A persistent side name. */
export const flank = (sign: number) => (sign < 0 ? "left" : "right");
/** @param sign - Signed along-track direction. @returns A persistent end name. */
export const endName = (sign: number) => (sign < 0 ? "rear" : "front");

/** A length of rectangular stock with a semantic datum halfway along its axis.
 * @param t - Work order. @param id - Local path. @param type - Catalog role.
 * @param finish - Metal or timber. @param a - Start of stock in car metres.
 * @param b - End in the same axes. @param width - Horizontal transverse size.
 * @param depth - Remaining perpendicular size. @param last - Coarsest visible level. */
export function beam(
  t: Car,
  id: string,
  type: string,
  finish: Paint,
  a: V,
  b: V,
  width: number,
  depth: number,
  last = 1,
) {
  t.add(
    id,
    type,
    [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
    [finish],
    (m) => {
      m.beam(finish, a, b, width, depth);
    },
    last,
  );
}

/** @param t - Wagon. @param id - End access assembly. @param x - Centreline.
 * @param z - Exterior plane of the wall. @param floor - First contact.
 * @param top - Height of handhold ends, all in car metres. The returns reach
 * back to the wall, allowing the same ladder on short bins and high vans. */
export function endLadder(t: Car, id: string, x: number, z: number, floor: number, top: number) {
  const height = top - floor,
    q = z + Math.sign(z) * 0.126;
  t.add(
    id,
    "Ladder",
    [x, floor + height / 2, q],
    ["gear"],
    (m) => {
      for (const s of sides) {
        const u = x + s * 0.216;
        m.box("gear", [u, floor + height / 2, q], [0.037, height, 0.042]);
        for (const h of [floor + 0.081, top - 0.081])
          m.box("gear", [u, h, (z + q) / 2], [0.041, 0.037, Math.abs(q - z)]);
      }
    },
    1,
  );
  // At most 300 mm pitch. Equal margins avoid a handhold flush with a sill.
  const n = Math.ceil(height / 0.3);
  for (let i = 0; i < n; i++) {
    const y = floor + height * ((i + 0.5) / n);
    t.add(
      id + ".rung" + String(i),
      "Rung",
      [x, y, q],
      ["steel"],
      (m) => {
        if (m.level === 0) m.rod("steel", [x - 0.216, y, q], [x + 0.216, y, q], 0.017, 6, false);
        else m.box("steel", [x, y, q], [0.432, 0.03, 0.03]);
      },
      1,
    );
  }
}

/** @param t - Current wagon. @param id - Parent path of battens.
 * @param half - Half roof width. @param z - Roof centre along +Z.
 * @param span - Eave length. @param y - Height of seating plane.
 * @param rise - Crown above seating plane. @param seams - Transverse battens.
 * Parabolic section with a flat ceiling. The 30 mm fascia keeps a finite
 * end thickness even at the eaves. A batten samples exactly its parent
 * curve so its shadow line never crosses a chord on a coarser roof. */
export function roof(
  t: Car,
  id: string,
  half: number,
  z: number,
  span: number,
  y: number,
  rise: number,
  seams: number,
) {
  /** @param m - Current tessellation. @param q - Strip station.
   * @param width - Strip length along Z. @param batten - Raised flange if true.
   * Battens only need the outside faces. The main roof closes its underside,
   * gable returns and both fascia edges. */
  function sweep(m: Pen, q: number, width: number, batten: boolean) {
    const n = m.level === 0 ? 12 : m.level === 1 ? 6 : 4,
      paint = batten ? "steel" : "roof";
    /** @param i - Chord boundary. @param e - Front or back.
     * @param inside - Lower return. @returns The section corner. */
    function v(i: number, e: number, inside = false): V {
      const u = (2 * i) / n - 1,
        skin = rise - (rise - 0.03) * u * u;
      return [
        u * half,
        y + (inside ? (batten ? skin : 0) : skin + (batten ? 0.024 : 0)),
        q + (e * width) / 2,
      ];
    }
    for (let i = 0; i < n; i++) {
      m.face(paint, [0, 1, 0], v(i, -1), v(i, 1), v(i + 1, 1), v(i + 1, -1));
      for (const e of sides)
        m.face(paint, [0, 0, e], v(i, e, true), v(i, e), v(i + 1, e), v(i + 1, e, true));
    }
    for (const e of sides) {
      const i = e < 0 ? 0 : n;
      m.face(paint, [e, 0, 0], v(i, -1, true), v(i, -1), v(i, 1), v(i, 1, true));
    }
    if (!batten)
      m.face("roof", [0, -1, 0], v(0, -1, true), v(n, -1, true), v(n, 1, true), v(0, 1, true));
  }
  const at: V = [0, y + rise / 2, z];
  t.add(id, "Roof", at, ["roof"], (m) => {
    sweep(m, z, span, false);
  });
  t.proxy(id, at, [half * 2, rise, span]);
  for (let i = 0; i < seams; i++) {
    const q = z + span * ((i + 0.5) / seams - 0.5);
    t.add(
      id + ".seam" + String(i),
      "Rib",
      [0, y + rise, q],
      ["steel"],
      (m) => {
        sweep(m, q, 0.055, true);
      },
      i % 2 === 0 ? 1 : 0,
    );
  }
}

/** @param t - Current stock. @param id - Panel ID below its actual wall.
 * @param s - Side sign. @param x - Unsigned support plane. @param y - Elevation.
 * @param z - Longitudinal station. @param span - Free length between ribs.
 * @param serial - Four-digit wagon or box ID. Repeating the sill stencil
 * higher on a tall body keeps the same occurrence readable above a loading
 * dock. The plate scales down to stay clear of closely spaced stiffeners. */
export function plate(
  t: Car,
  id: string,
  s: -1 | 1,
  x: number,
  y: number,
  z: number,
  span: number,
  serial = t.p.serial,
) {
  if (!t.p.numbering) return;
  const w = Math.min(0.97, span * 0.88),
    h = 0.406 * w;
  t.add(
    id,
    "Marking",
    [s * (x + 0.008), y, z],
    ["gunmetal", "accent", "steel"],
    (m) => {
      // A separate tab along the bottom leaves a full digit cell for each
      // numeral. The enamel board projects 16 mm beyond its bearing plane.
      m.box("gunmetal", [s * (x + 0.008), y, z], [0.016, h, w]);
      m.box(
        "accent",
        [s * (x + 0.018), y - h * 0.371, z + s * w * 0.251],
        [0.007, h * 0.111, w * 0.405],
      );
      m.box(
        "steel",
        [s * (x + 0.018), y - h * 0.371, z - s * w * 0.203],
        [0.007, h * 0.111, w * 0.479],
      );
    },
    1,
  );
  digits(t, id + ".number", [s * (x + 0.023), y + 0.065 * h, z], s, serial, 4, 0.649 * h, "white");
}
