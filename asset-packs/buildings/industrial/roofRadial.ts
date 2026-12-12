import { edges } from "../apartments/massing";
import type { Point } from "./plan";
import { type RoofFrame, gauge } from "./roofFrame";
import { rise } from "./roofProfile";

/** @param f - Actual hall boundary and selected representation.
 * @param y - Elevation of the outer springing line, in site metres.
 * @param cone - Use a single generator instead of a sampled arch.
 * Similar rings have parallel corresponding edges. Connecting them therefore
 * gives planar trapezoids even above a rectangular or only partly rounded hall.
 * The central aperture always has finite radius and cannot collapse to a tip. */
export function radial(f: RoofFrame, y: number, cone: boolean) {
  const {
    d,
    id,
    inside,
    rim,
    hall: { p },
  } = f;
  const options = { parent: id };
  const h = rise(p, Math.min(p.width, p.depth));
  // A blind roof has a small metal crown plate. With daylight the glazed
  // oculus spans up to 44% of either axis. A high lantern ventilates the
  // space beneath the crown without putting a solid disc across its throat.
  const cap = 0.12 + 0.32 * p.skylights;
  const vent = p.roofVents > 0 ? 0.42 + 1.5 * p.roofVents : 0;
  const top = y + h,
    cover = top + vent;
  const steps = cone ? 1 : d.level === 0 ? 12 : d.level === 1 ? 8 : 5;
  const parent = id + ".lantern";
  d.group(parent, "Lantern", f.at(0, top, 0), id);
  /** @param point - A station on the inside of the wall. @param scale - Fraction
   * of its distance from the axis. @param at - Height in site metres.
   * @returns Scaled station on a horizontal ring. */
  const at = ([u, v]: Point, scale: number, at: number) => f.at(u * scale, at, v * scale);
  // A 75-degree segment of an ellipse rises steeply at the wall, becoming
  // tangent to the crown plate. Angular samples concentrate on that bend.
  const arc = (5 * Math.PI) / 12;
  const rings = Array.from({ length: steps + 1 }, (_, i) => {
    const a = arc * (1 - i / steps);
    return {
      s: cap + ((1 - cap) * Math.sin(a)) / Math.sin(arc),
      y: y + (h * (Math.cos(a) - Math.cos(arc))) / (1 - Math.cos(arc)),
    };
  });
  for (const [j, [a, b]] of edges(inside).entries()) {
    const e = rim[j] as Point,
      g = rim[(j + 1) % rim.length] as Point;
    // The flat eave runs over the entire thickness of the wall. This seat
    // is continuous even on the smallest supported hall at zero projection.
    for (const side of [-1, 1]) {
      const z = y + (side > 0 ? gauge : 0);
      d.face(
        id + ".seat",
        "RoofDeck",
        "roof",
        [0, side, 0],
        [at(a, 1, z), at(b, 1, z), at(g, 1, z), at(e, 1, z)],
        options,
      );
    }
    // One structural sector per facet. More than one intermediate meridian
    // is useful on a long rectilinear elevation. Curved walls already supply
    // many narrow sectors and do not need an extra rib at every metre.
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const ribs = Math.min(Math.ceil(28 / p.bodies / inside.length), Math.ceil(length / 3));
    const key = id + ".sector" + String(j);
    for (let i = 0; i < steps; i++) {
      const lo = rings[i] as { s: number; y: number },
        hi = rings[i + 1] as { s: number; y: number };
      for (const side of [-1, 1]) {
        const lift = side > 0 ? gauge : 0;
        d.face(
          key,
          "RoofDeck",
          "roof",
          [0, side, 0],
          [
            at(a, lo.s, lo.y + lift),
            at(b, lo.s, lo.y + lift),
            at(b, hi.s, hi.y + lift),
            at(a, hi.s, hi.y + lift),
          ],
          options,
        );
      }
      if (d.level === 2) continue;
      for (let k = 0; k < ribs; k++) {
        const t = k / ribs;
        const foot: Point = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        const rib = key + ".rib" + String(k);
        if (p.roofSeams > t && (d.level === 0 || k === 0))
          d.beam(
            rib,
            "RoofSeam",
            k === 0 ? f.band : "metal",
            at(foot, lo.s, lo.y + gauge),
            at(foot, hi.s, hi.y + gauge),
            0.09,
            0.095,
            { parent: key },
          );
        if (d.level === 0 && p.trusses > t)
          d.beam(
            rib + ".arch",
            "Rafter",
            f.frame,
            at(foot, lo.s, lo.y - 0.055),
            at(foot, hi.s, hi.y - 0.055),
            0.16,
            0.15,
            { parent: key },
          );
      }
    }
    // Vertical closure at the cut edge of the sandwich. A thick head ring
    // bears on the posts. Leave genuine air gaps above the spring ring.
    for (const atY of vent ? [top, cover] : [top]) {
      d.face(
        parent + ".ring",
        "SkylightFrame",
        f.band,
        f.normal(a, b),
        [at(a, cap, atY), at(b, cap, atY), at(b, cap, atY + gauge), at(a, cap, atY + gauge)],
        { parent },
      );
    }
    if (vent) {
      const gap = vent - gauge;
      d.box(
        parent + ".leg" + String(j),
        "VentPost",
        f.frame,
        at(a, cap, cover - gap / 2),
        [0.11, gap, 0.11],
        { parent },
      );
      if (d.level < 2) {
        const blades = d.level === 0 ? 3 : 1;
        for (let i = 0; i < blades; i++) {
          // Use the middle blade at both levels, conserving its exact pose.
          const n = blades === 1 ? 1 : i;
          const z = cover - (gap * (n + 1)) / 4;
          d.beam(
            parent + ".blade" + String(n),
            "RoofLouvre",
            "metal",
            at(a, cap, z),
            at(b, cap, z),
            0.048,
            0.125,
            { parent },
          );
        }
      }
    }
    d.beam(
      parent + ".ring",
      "SkylightFrame",
      f.band,
      at(a, cap, cover + gauge / 2),
      at(b, cap, cover + gauge / 2),
      0.17,
      0.12,
      { parent },
    );
  }
  for (const sign of [-1, 1]) {
    const z = cover + (sign > 0 ? gauge : 0);
    d.face(
      parent + ".disc",
      p.skylights ? "ShedLight" : "RoofDeck",
      p.skylights ? "glass" : "roof",
      [0, sign, 0],
      inside.map((a) => at(a, cap, z)),
      { parent },
    );
  }
}
