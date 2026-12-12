import { edges } from "../apartments/massing";
import { offset } from "../apartments/slab";
import type { Draft } from "../houses/draft";
import type { Hall, Point } from "./plan";
import { chord, gauge, RoofFrame, strip, tolerance } from "./roofFrame";
import { gable, openings, sheets } from "./roofLights";
import { height, roofForm, section, type Run } from "./roofProfile";
import { radial } from "./roofRadial";
import { seams, trusses } from "./roofRibs";

export { roofForm };

/** Existing building vocabulary is reused for corresponding assemblies and
 * materials. No address depends on a triangle number or material draw order. */
export const roofTypes = [
  "Roof",
  "RoofDeck",
  "ShedLight",
  "RoofSeam",
  "SkylightFrame",
  "RoofRidge",
  "RoofValley",
  "Fascia",
  "Bargeboard",
  "DripEdge",
  "GableWall",
  "GableLight",
  "WindowFrame",
  "GablePost",
  "WallPlate",
  "Truss",
  "Rafter",
  "TieBeam",
  "TrussWeb",
  "LightStrip",
  "Parapet",
  "Coping",
  "Lantern",
  "RoofVent",
  "VentCurb",
  "VentPost",
  "VentCap",
  "RoofLouvre",
] as const;

/** @param f - Current local roof frame.
 * @param r - One planar slope over a closed interval, including glazing.
 * @param ring - Convex boundary receiving the course.
 * @param layer - Seal the eave between skins, or the outer/inner wall to the soffit.
 * Cutting each ring at identical stations makes every resulting quadrilateral
 * planar. Omit artificial side edges of the clipping window. On a convex
 * polygon an actual constant-u edge must lie on an extreme support line. */
function close(f: RoofFrame, r: Run, ring: readonly Point[], layer: "rim" | "outside" | "inside") {
  const { id, d } = f;
  const poly = strip(ring, r.a, r.b);
  if (poly.length < 3) return;
  const max = Math.max(...ring.map(([x]) => x));
  const options = { parent: id };
  for (const [a, b] of edges(poly)) {
    if (a[0] === b[0] && Math.abs(a[0]) < max - tolerance) continue;
    const ya = height(r, a[0]),
      yb = height(r, b[0]);
    const outer = f.normal(a, b),
      normal = layer === "inside" ? f.normal(a, b, -1) : outer;
    const side =
      Math.abs(outer[0]) > Math.abs(outer[2])
        ? outer[0] > 0
          ? "east"
          : "west"
        : outer[2] > 0
          ? "front"
          : "back";
    const key = id + "." + side;
    const ha = f.at(a[0], ya, a[1]),
      hb = f.at(b[0], yb, b[1]);
    if (layer !== "rim") {
      gable(f, r, key, a, b, layer === "inside");
      continue;
    }
    d.face(
      key + ".fascia",
      "Fascia",
      "panel",
      normal,
      [ha, hb, f.at(b[0], yb + gauge, b[1]), f.at(a[0], ya + gauge, a[1])],
      options,
    );
    // Both sides have continuous trim, including curved corner returns.
    // Tiny cuts close with a sheet but are too narrow for a separate rail.
    if (d.level === 2 || Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.025) continue;
    const lift = gauge * 0.65;
    d.beam(
      key + ".bar",
      "Bargeboard",
      f.band,
      f.at(a[0], ya + lift, a[1]),
      f.at(b[0], yb + lift, b[1]),
      0.103,
      0.095,
      options,
    );
    if (d.level === 0) d.beam(key + ".drip", "DripEdge", "dark", ha, hb, 0.054, 0.14, options);
  }
}

/** @param f - Site frame. @param runs - Complete roof section.
 * Longitudinal seals follow actual chord lengths, never a rectangular proxy.
 * Structural folds keep their caps at distance. Glazing curbs occupy the
 * full sandwich depth and close the edges of the opaque insulation. */
function joins(f: RoofFrame, runs: readonly Run[]) {
  const { d, id, base } = f;
  const options = { parent: id };
  for (const [i, b] of runs.entries()) {
    const a = runs[i - 1];
    if (!a) continue;
    const ridge = a.high > a.low && b.low > b.high;
    const valley = a.high < a.low && b.low < b.high;
    const light = a.glass !== b.glass;
    if (!ridge && !valley && !light) continue;
    const [lo, hi] = chord(f.rim, 0, b.a);
    const y = b.low + (light ? gauge / 2 : gauge);
    const key = id + ".joint" + String(i);
    const type = ridge ? "RoofRidge" : valley ? "RoofValley" : "SkylightFrame";
    d.beam(
      key,
      type,
      valley ? "dark" : ridge ? f.band : "metal",
      f.at(b.a, y, lo),
      f.at(b.a, y, hi),
      light ? gauge + 0.07 : 0.14,
      light ? 0.09 : 0.18,
      options,
    );
    if (!ridge || d.level === 2) continue;
    // A post beneath each high fold bears directly on the outside wall,
    // even on a clipped end. An extreme tooth above an overhang has no
    // corresponding gable and must not acquire a post suspended in air.
    const ends = chord(f.outside, 0, b.a);
    if (!Number.isFinite(ends[0])) continue;
    for (const [n, v] of ends.entries()) {
      const h = b.low - base;
      d.box(
        key + ".post" + String(n),
        "GablePost",
        f.frame,
        f.at(b.a, base + h / 2, v),
        [0.16, h, 0.16],
        options,
      );
    }
  }
}

/** @param f - Frame of a horizontal deck. @param y - Finished height above grade.
 * Set the parapet 10 cm inside the eave so that the whole stem has a bearing.
 * The coping has an extra 3 cm lip on either side for drip protection. */
function parapet(f: RoofFrame, y: number) {
  const {
    d,
    id,
    hall: { p },
  } = f;
  if (!p.parapet) return;
  const h = 0.16 + 0.68 * p.parapet + 0.22 * p.brutalist;
  const path = offset(f.inside, p.wallThickness + p.overhang - 0.1);
  for (const [a, b] of edges(path)) {
    const rail = (q: Point, dy: number) => f.at(q[0], y + dy, q[1]);
    d.beam(id + ".kerb", "Parapet", "wall", rail(a, h / 2), rail(b, h / 2), h, 0.2, { parent: id });
    d.beam(id + ".coping", "Coping", f.band, rail(a, h + 0.04), rail(b, h + 0.04), 0.08, 0.26, {
      parent: id,
    });
  }
}

/** @param d - Only the requested residency level. No mesh or renderer allocations.
 * @param h - A convex hall with an existing group in the site draft.
 * Construct the supporting collar, cover and flashing in the same right-handed
 * frame. All calculations are in metres. Sloped panels are explicitly visual
 * sheets, without an invented walkable proxy across the open truss volume. */
export function roof(d: Draft, h: Hall): void {
  const f = new RoofFrame(d, h),
    form = roofForm(h.p);
  // A 24 cm upstand leaves material under every valley, even at zero rise
  // control, and enough depth for the upper chord of an exposed frame.
  const y = f.base + 0.24;
  const round = form === "cone" || form === "dome";
  // A radial shell rests on one uninterrupted level ring. For straight
  // sections, merge collinear intervals before cutting structural members.
  // A glazing boundary splits a panel but never needs two half rafters.
  const runs = round
    ? [{ a: -f.half, b: f.half, low: y, high: y, key: "seat", glass: false }]
    : section(h.p, form, f.half, y);
  const profile: Run[] = [];
  for (const r of runs) {
    const prev = profile.at(-1);
    // Extrapolating over a straight continuation differs only by roundoff.
    // A micrometre is far smaller than any deliberate change in camber.
    if (prev && Math.abs(height(prev, r.b) - r.high) < 1e-6)
      profile[profile.length - 1] = { ...prev, b: r.b, high: r.high };
    else profile.push(r);
  }
  for (const r of profile) {
    close(f, r, f.inside, "inside");
    close(f, r, f.outside, "outside");
    close(f, r, f.rim, "rim");
  }
  // On open or skeletal halls the bottom of the wall plate can be seen
  // between supports. Mitred returns close that surface around every corner.
  if (h.p.enclosure !== "closed")
    for (const [i, [a, b]] of edges(f.inside).entries()) {
      const u = f.outside[i] as Point,
        v = f.outside[(i + 1) % f.outside.length] as Point;
      d.face(
        f.id + ".plate",
        "WallPlate",
        f.frame,
        [0, -1, 0],
        [a, b, v, u].map(([x, z]) => f.at(x, f.base, z)),
        { parent: f.id },
      );
    }
  if (round) {
    radial(f, y, form === "cone");
    return;
  }
  const holes = openings(f, runs);
  for (const r of runs) sheets(f, r, holes);
  joins(f, runs);
  seams(f, profile, holes);
  trusses(f, profile, holes);
  if (form === "flat") parapet(f, y + gauge);
}
