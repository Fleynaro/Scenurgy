import type { Draft, V } from "../../houses/draft";
import { edges } from "../../apartments/massing";
import type { Commercial } from "../parameters";
import type { Frame } from "./frame";

/** @param d - Requested roof representation.
 * @param p - Architectural controls.
 * @param parent - Roof with two pediment ends.
 * @param f - Aligned hall frame.
 * @param rise - Height above slab, metres.
 * Seat a shallow sunburst and a pair of raking cornices on the actual
 * triangular tympanum. The whole design fits below the untruncated slopes,
 * so inserting a lantern cannot cut through the relief. */
export function pediment(d: Draft, p: Commercial, parent: string, f: Frame, rise: number) {
  if (d.level === 2 || !p.ornament) return;
  const [w, b] = f.span;
  // Place the medallion just above mid-height. Keep its rim below the
  // slope by taking a fifth of the smaller of half span and height.
  const r = Math.min(w, rise) * (0.12 + 0.1 * p.ornament);
  const centre = f.y + 0.49 * rise;
  for (const end of [-1, 1]) {
    const face = parent + (end < 0 ? ".back" : ".front");
    const id = face + ".sun";
    const normal: V = [end * Math.sin(f.yaw), 0, end * Math.cos(f.yaw)];
    /** @param i - Index of a spoke around a sixteen-sided roundel.
     * @param fraction - Radial fraction.
     * @returns Position on the metal face, 14 mm proud of the stone. */
    const at = (i: number, fraction: number): V => {
      const a = (Math.PI * i) / 8;
      return f.point(
        r * fraction * Math.cos(a),
        centre + r * fraction * Math.sin(a),
        end * (b + 0.014),
      );
    };
    d.face(
      id,
      "PedimentRelief",
      "accent",
      normal,
      Array.from({ length: 16 }, (_, j) => at(j, 1)),
      { parent: face },
    );
    // The central square boss pins the raised disk through the tympanum
    // even when the finer radial spokes disappear in the middle distance.
    d.box(
      id + ".boss",
      "PedimentRelief",
      "trim",
      f.point(0, centre, end * b),
      [0.32 * r, 0.32 * r, 0.16],
      { parent: id, rotateY: f.yaw, rotateZ: Math.PI / 4 },
    );
    // The inset course repeats the triangle at 62% span. A deeper edge
    // than the 14 mm medallion projection keeps all the stock embedded.
    const outer = 0.62 * w;
    const edge = Math.min(0.18, r * 0.22);
    for (const side of [-1, 1]) {
      const corner = f.point(side * outer, f.y + 0.24 * rise, end * b);
      d.beam(
        face + ".rake",
        "Cornice",
        "trim",
        corner,
        f.point(0, f.y + 0.86 * rise, end * b),
        edge,
        0.28,
        { parent: face },
      );
      d.beam(
        face + ".rake",
        "Cornice",
        "trim",
        corner,
        f.point(0, f.y + 0.24 * rise, end * b),
        edge,
        0.28,
        { parent: face },
      );
    }
    if (!d.level)
      for (let i = 0; i < 16; i++) {
        d.beam(id + ".rim", "RoofSeam", "trim", at(i, 1), at(i + 1, 1), 0.6 * edge, 0.1, {
          parent: id,
        });
        d.beam(
          id + ".rays",
          "PedimentRelief",
          "trim",
          at(i, 0.25),
          at(i, i % 2 ? 0.62 : 0.92),
          0.45 * edge,
          0.075,
          { parent: id },
        );
      }
  }
}

/** @param d - Requested level.
 * @param p - Frame density and ornament.
 * @param parent - Existing roof owner.
 * @param f - Base polygon.
 * @param rise - Height of the tier in metres.
 * @param tip - Retained summit fraction of a pyramid, or absent for a mansard.
 * Choose stations by physical width with a shared maximum of 32 glazing
 * divisions or 14 vent hoods. Increasing the facet count alone must never
 * create a ring of tiny vents at every short corner of a curved wall. */
export function relief(
  d: Draft,
  p: Commercial,
  parent: string,
  f: Frame,
  rise: number,
  tip?: number,
) {
  const glass = tip !== undefined;
  if (d.level === 2 || (!glass && (!p.ornament || rise < 0.8))) return;
  const runs = edges(f.polygon);
  const metre = runs.reduce((sum, [[x, z], [u, v]]) => sum + Math.hypot(u - x, v - z), 0);
  const pitch = glass
    ? Math.max(3.4 - 1.8 * p.roofRibs, metre / 32)
    : Math.max(6 - 2 * p.ornament, metre / 14);
  for (const [j, [[x, z], [u, v]]] of runs.entries()) {
    const dx = u - x,
      dz = v - z,
      len = Math.hypot(dx, dz);
    const count = Math.floor(len / pitch);
    if (!count) continue;
    const id = parent + ".bay" + String(j);
    /** @param s - Fraction along the full base edge.
     * @param t - Vertical station in this tier.
     * @returns Projection on the ruled roof. A mansard's upper edge
     * retains 82% width. The pyramid converges at its notional tip. */
    const point = (s: number, t: number): V => {
      const scale = 1 - (glass ? 1 - tip : 0.18) * t;
      return [
        f.centre[0] + scale * (x + dx * s - f.centre[0]),
        f.y + t * rise,
        f.centre[1] + scale * (z + dz * s - f.centre[1]),
      ];
    };
    for (let i = 0; i < count; i++) {
      const key = id + "i" + String(i);
      if (tip !== undefined) {
        // Lines parallel to the hips form a diamond lattice. Where a mast
        // truncates a line before it reaches the opposite hip, intersect it
        // with the actual top edge by preserving the barycentric coordinate.
        const t = (i + 1) / (count + 1);
        if (d.level === 1 && i % 2) continue;
        const right = Math.min(t / (1 - tip), 1),
          left = Math.min((1 - t) / (1 - tip), 1);
        const start = point(t, 0);
        d.beam(
          key + ".l",
          "RoofRib",
          "trim",
          start,
          point(t <= 1 - tip ? 0 : (t + tip - 1) / tip, right),
          0.075,
          0.09,
          { parent },
        );
        d.beam(
          key + ".r",
          "RoofRib",
          "trim",
          start,
          point(1 - t <= 1 - tip ? 1 : t / tip, left),
          0.075,
          0.09,
          { parent },
        );
        continue;
      }
      // A ventilation hood rises vertically from the steep roof. Connect
      // its four sides to the exact two stations of the underlying slope.
      // No glazing or fictitious attic opening is assigned to a metal grille.
      const center = (i + 0.5) / count;
      const half = Math.min(0.86, (0.23 * len) / count) / len;
      const top = 0.24 + Math.min(0.5, 1.4 / rise);
      const a = point(center - half, 0.24),
        b = point(center + half, 0.24);
      const c = point(center - half, top),
        e = point(center + half, top);
      const l: V = [a[0], c[1], a[2]],
        r: V = [b[0], e[1], b[2]];
      d.face(key, "RoofVent", "dark", [-dz, 0, dx], [a, b, r, l], { parent });
      d.face(key, "RoofVent", "panel", [-dx, 0, -dz], [a, l, c], { parent });
      d.face(key, "RoofVent", "panel", [dx, 0, dz], [b, r, e], { parent });
      d.face(key + ".cap", "RoofRidge", "trim", [0, 1, 0], [l, r, e, c], { parent: key });
      d.beam(key + ".cap", "RoofRidge", "trim", l, r, 0.14, 0.22, { parent: key });
      if (!d.level)
        for (let k = 1; k <= 3; k++) {
          const y = a[1] + (k * (c[1] - a[1])) / 4;
          d.beam(
            key + ".fin" + String(k),
            "RoofLouvre",
            "metal",
            [a[0], y, a[2]],
            [b[0], y, b[2]],
            0.055,
            0.095,
            { parent: key },
          );
        }
    }
  }
}
