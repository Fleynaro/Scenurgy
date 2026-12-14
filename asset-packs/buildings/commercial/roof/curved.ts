import type { Draft, V } from "../../houses/draft";
import type { Point } from "../../apartments/massing";
import type { Commercial } from "../parameters";
import { cap } from "./shell";
import { rim, type Frame } from "./frame";

/** @param t - Progress from springing line to horizontal seat, in [0,1].
 * @param end - Radius remaining at the seat as a fraction of half span.
 * @returns Horizontal fraction and vertical fraction on one quarter ellipse.
 * Stop the ellipse at acos(end) and renormalize its height so the truncation
 * never moves the specified summit. Set endpoints exactly for the common apex. */
function arch(t: number, end: number): Point {
  if (t === 0) return [1, 0];
  if (t === 1) return [end, 1];
  const arc = Math.acos(end);
  return [Math.cos(t * arc), Math.sin(t * arc) / Math.sin(arc)];
}

/** @param d - Requested representation.
 * @param p - Physical controls and rib count.
 * @param parent - Existing roof assembly.
 * @param f - Fitted ellipse in wing coordinates.
 * @param rise - Total height above the slab in metres.
 * @param seat - Radius of the top bearing, zero if the gores meet in a point.
 * @returns Absolute height of the crown. Each radial gore owns all its arc
 * samples. Changing the number of segments cannot rename a pane or its rib. */
export function dome(
  d: Draft,
  p: Commercial,
  parent: string,
  f: Frame,
  rise: number,
  seat: number,
) {
  const [w, b] = f.span,
    tip = seat / Math.min(w, b);
  // Eight percent of the overall rise is a quiet drum on light structures.
  // Increase it to a tall springing course for formal masonry and onion domes.
  const spring =
    f.y + rise * (0.08 + 0.18 * Math.max(p.renaissance, p.roman, p.baroque, p.oriental));
  const summit = f.y + rise;
  // Eight to twenty structural sectors preserve the four cardinal seams.
  // Near doubles azimuth sampling without creating extra semantic panels.
  const gores = 8 + 4 * Math.round(p.roofRibs * 3),
    segments = d.level === 0 ? 2 : 1;
  const n = gores * segments,
    bands = d.level === 0 ? 8 : d.level === 1 ? 5 : 3;
  /** @param index - Angular station, with the terminal ray wrapping to zero.
   * @param scale - Ellipse contraction.
   * @param y - Elevation in metres.
   * @returns A point on an ellipse wound clockwise in the XZ plane. */
  function at(index: number, scale: number, y: number) {
    const angle = ((index % n) * 2 * Math.PI) / n;
    return f.point(w * scale * Math.sin(angle), y, b * scale * Math.cos(angle));
  }
  /** @param scale - Ellipse contraction. @returns A horizontal path for a trim or a bearing. */
  function path(scale: number): Point[] {
    return Array.from({ length: n }, (_, i) => {
      const [x, , z] = at(i, scale, 0);
      return [x, z];
    });
  }
  const base = path(1);
  rim(d, parent + ".drum", "Cornice", "trim", base, spring, 0.17, 0.21);
  if (p.lighting > 0 && d.level < 2)
    rim(d, parent + ".drum", "CrownLight", "light", base, spring - 0.07, 0.05, 0.23);
  // Quantise in diametrically opposed pairs to preserve symmetry. Curved
  // translucent sheets and opaque gores are never superimposed.
  const pairs = gores / 2,
    clear = Math.round(pairs * p.roofGlazing);
  for (let j = 0; j < gores; j++) {
    const root = parent + ".g" + String(j);
    const glass = Math.floor(((j + 1) * clear) / pairs) > Math.floor((j * clear) / pairs);
    for (let s = 0; s < segments; s++) {
      const i = j * segments + s;
      const point = at(i, 1, f.y),
        next = at(i + 1, 1, f.y);
      const direction: V = [point[2] - next[2], 0, next[0] - point[0]];
      d.face(
        parent + ".drum",
        "CupolaDrum",
        "wall",
        direction,
        [point, next, at(i + 1, 1, spring), at(i, 1, spring)],
        { parent },
      );
      if (!s && !d.level)
        d.beam(root + ".post", "DrumPilaster", "trim", point, at(i, 1, spring), 0.14, 0.15, {
          parent: parent + ".drum",
        });
      let a = at(i, 1, spring),
        b0 = at(i + 1, 1, spring);
      for (let k = 1; k <= bands; k++) {
        const [radius, h] = arch(k / bands, tip);
        const y = spring + (summit - spring) * h;
        const top = at(i, radius, y),
          other = at(i + 1, radius, y);
        d.face(
          root,
          "DomeGore",
          glass ? "glass" : "roof",
          direction,
          radius ? [a, b0, other, top] : [a, b0, top],
          { parent },
        );
        if (!s && d.level < 2)
          d.beam(root + ".rib", "RoofRib", p.luxury > 0.5 ? "accent" : "trim", a, top, 0.11, 0.12, {
            parent: root,
          });
        a = top;
        b0 = other;
      }
    }
  }
  if (!d.level) {
    // Two metal hoops tie the ribs at exact tessellation stations.
    for (const k of [2, 5]) {
      const [radius, h] = arch(k / bands, tip);
      rim(
        d,
        parent,
        "RoofSeam",
        "metal",
        path(radius),
        spring + (summit - spring) * h,
        0.055,
        0.07,
        false,
        "hoop" + String(k),
      );
    }
  }
  if (tip) cap(d, parent, path(tip), summit);
  return summit;
}

/** @param d - Requested representation.
 * @param p - Validated controls.
 * @param parent - Existing roof assembly.
 * @param f - Fitted rectangle, +Z facing its entrance.
 * @param rise - Ridge height in metres above the slab.
 * @param seat - Minimum half-width of the upper ridge, zero for a point.
 * @param curved - A half ellipse for a vault or two slopes for a pediment.
 * @returns The supported ridge elevation. Extrude the same cross-section
 * through the length of the hall. The two triangular fans close only the
 * ends, leaving the central volume clear of artificial transverse walls. */
export function barrel(
  d: Draft,
  p: Commercial,
  parent: string,
  f: Frame,
  rise: number,
  seat: number,
  curved: boolean,
) {
  const [w, b] = f.span;
  const n = curved ? (d.level === 0 ? 10 : d.level === 1 ? 6 : 3) : 1;
  const bays = 3 + Math.round(7 * p.roofRibs);
  const apex = f.y + rise;
  const along: V = [Math.sin(f.yaw), 0, Math.cos(f.yaw)];
  // Each half starts at its own springing line. The final pair shares one
  // point unless the central strip has been reserved for a lantern or mast.
  for (const sign of [-1, 1]) {
    const key = parent + (sign < 0 ? ".west" : ".east");
    let x = sign * w,
      y = f.y;
    for (let i = 1; i <= n; i++) {
      const [scale, t] = arch(i / n, seat / w);
      const u = sign * w * scale,
        high = f.y + rise * t;
      for (const end of [-1, 1]) {
        const id = parent + (end < 0 ? ".back" : ".front");
        const a = f.point(x, y, end * b),
          c = f.point(u, high, end * b);
        const face: V = [end * along[0], 0, end * along[2]];
        d.face(
          id,
          curved ? "VaultEnd" : "Pediment",
          curved && p.roofGlazing > 0.25 ? "glass" : "wall",
          face,
          [f.point(0, f.y, end * b), a, c],
          { parent },
        );
        if (d.level < 2) d.beam(id + ".rim", "RoofRidge", "trim", a, c, 0.18, 0.2, { parent: id });
        if (curved && !d.level && i % 2 === 0 && (sign < 0 || u !== 0))
          d.beam(
            id + ".fan" + String(i) + String(sign),
            "FanlightBar",
            "metal",
            f.point(0, f.y, end * b),
            c,
            0.07,
            0.09,
            { parent: id },
          );
      }
      if (!d.level && curved && i < n)
        d.beam(
          key + ".rail" + String(i),
          "RoofSeam",
          "metal",
          f.point(u, high, -b),
          f.point(u, high, b),
          0.06,
          0.065,
          { parent: key },
        );
      const count = curved ? bays : 1;
      for (let j = 0; j < count; j++) {
        const z = b * ((2 * j) / count - 1),
          z1 = b * ((2 * (j + 1)) / count - 1);
        const panel = curved ? key + ".bay" + String(j) : key;
        // Keep the central bands transparent first. Outer roof runs can
        // remain metallic to shelter the end bays at low glazing fractions.
        const glass = curved && Math.abs(2 * j + 1 - count) < p.roofGlazing * count;
        d.face(
          panel,
          curved ? "VaultPanel" : "RoofPlane",
          glass ? "glass" : "roof",
          [0, 1, 0],
          [f.point(x, y, z), f.point(x, y, z1), f.point(u, high, z1), f.point(u, high, z)],
          { parent: curved ? key : parent },
        );
      }
      if (d.level < 2)
        for (let j = 1; j < bays; j++) {
          const z = b * ((2 * j) / bays - 1);
          if (curved || !d.level)
            d.beam(
              key + ".rib" + String(j),
              "RoofRib",
              curved ? "trim" : "metal",
              f.point(x, y, z),
              f.point(u, high, z),
              curved ? 0.13 : 0.06,
              curved ? 0.11 : 0.055,
              { parent: key },
            );
        }
      x = u;
      y = high;
    }
    if (curved) d.group(key, "BarrelVault", f.point((sign * w) / 2, f.y, 0), parent);
  }
  if (seat) {
    const capPoints: Point[] = [];
    for (const [x, z] of [
      [-seat, b],
      [seat, b],
      [seat, -b],
      [-seat, -b],
    ] as const) {
      const [u, , v] = f.point(x, apex, z);
      capPoints.push([u, v]);
    }
    cap(d, parent, capPoints, apex);
    for (const end of [-1, 1])
      d.face(
        parent + (end < 0 ? ".back" : ".front"),
        curved ? "VaultEnd" : "Pediment",
        curved && p.roofGlazing > 0.25 ? "glass" : "wall",
        [end * along[0], 0, end * along[2]],
        [f.point(0, f.y, end * b), f.point(-seat, apex, end * b), f.point(seat, apex, end * b)],
        { parent },
      );
  }
  for (const x of seat ? [-seat, seat] : [0])
    d.beam(
      parent + ".ridge",
      "RoofRidge",
      "accent",
      f.point(x, apex, -b),
      f.point(x, apex, b),
      0.12,
      0.15,
      { parent },
    );
  return apex;
}
