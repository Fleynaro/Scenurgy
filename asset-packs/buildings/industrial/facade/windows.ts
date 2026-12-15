import type { V } from "../../houses/draft";
import type { Bay, Elevation } from "./frame";

/** Rectangular seat in an infill panel. Decorative curved inserts sit in
 * front of this cut, never on an opaque backing wall. */
export interface Light {
  /** Horizontal centre in the directed elevation. */ readonly u: number;
  /** Height above grade at the centre of the glass. */ readonly y: number;
  /** Full rough width between piers. */ readonly width: number;
  /** Full rough height between spandrel and lintel. */ readonly height: number;
  /** Signed projection of the sash, negative inside the reveal. */ readonly n: number;
  /** Positive for rounded or pointed heads, in unit proportions. */ readonly crown: number;
  /** Fraction of the crown that tapers to a pointed apex. */ readonly point: number;
  /** Circular surround closing both upper and lower corners. */ readonly round: boolean;
  /** Horizontally continuous industrial glazing. */ readonly ribbon: number;
}

/** @param e - Storey elevation.
 * @param b - Usable distance between structural posts.
 * @param base - Floor level above grade.
 * @param top - Underside of the tie beam.
 * @returns One window or no opening when the remaining space is too short.
 * Automatic profiles respond continuously to style even in a mixed design.
 * A named profile fixes the outline without disabling independent depth,
 * sash density, colour, shade or ornament controls. */
export function opening(e: Elevation, b: Bay, base: number, top: number): Light | undefined {
  return industrialLight(e.hall.p, e.tier, b.lo, b.hi, base, top);
}

/** Pure dimensions of a glazed panel between two posts. The distant view
 * uses the same ribbon and clerestory as the native workshop. */
export function industrialLight(
  p: Elevation["hall"]["p"],
  tier: number,
  lo: number,
  hi: number,
  base: number,
  top: number,
) {
  const span = hi - lo;
  if (!p.glazing || span < 0.92) return;
  const style = p.windowSystem;
  const auto = style === "auto";
  const ribbon = auto
    ? Math.min(1, 0.88 * p.constructivist + 0.9 * p.bauhaus + 0.7 * p.streamline)
    : style === "strip"
      ? 1
      : 0;
  const curtain = auto
    ? Math.min(1, p.modern + 0.36 * p.highTech + 0.26 * p.scifi)
    : style === "curtain"
      ? 1
      : 0;
  const point = auto ? p.gothic : style === "lancet" ? 1 : 0;
  const crown = auto
    ? Math.min(1, p.gothic + p.victorian + 0.62 * p.steampunk)
    : style === "arched" || style === "lancet"
      ? 1
      : 0;
  const round = style === "porthole";
  // A high ribbon and a floor-to-ceiling screen pull in opposite directions.
  // Keep at least 180 mm of solid wall above and below for shoe and lintel.
  const available = top - base - 0.36;
  const fraction = Math.min(1, 0.3 + 0.6 * p.glazing + 0.2 * curtain + 0.1 * point);
  const h = Math.max(0.64, available * fraction * (1 - 0.5 * ribbon) * (1 - 0.62 * p.clerestory));
  const ratio = Math.min(
    1,
    0.43 + 0.54 * p.glazing + 0.36 * ribbon + 0.35 * curtain - 0.14 * p.brutalist,
  );
  // At the largest tier the mullions and posts serve as the jambs of one
  // continuous ribbon. Keep real sill and head cuts even on an enormous hall.
  const w = tier === 3 ? span : Math.min(span - 0.1, Math.max(0.58, span * ratio));
  const width = round ? Math.min(w, h) : w,
    height = round ? width : h;
  const balance = 0.45 + 0.51 * p.clerestory;
  const y = base + 0.18 + height / 2 + balance * (available - height);
  const recess = Math.min(
    1,
    0.7 * p.reveal + 0.26 * p.brutalist + 0.14 * p.soviet + 0.18 * p.medieval,
  );
  const n = -0.054 - (p.wallThickness - 0.108) * recess;
  return { u: (lo + hi) / 2, y, width, height, n, crown, point, round, ribbon };
}

/** @param e - Shared chart.
 * @param id - Owning window.
 * @param l - Actual glass seat.
 * A semicircle and two concave flanks meet at the same springing and apex.
 * Blending them moves the crown continuously from round to lancet. Fitting
 * short convex pieces between the chords and square head avoids concave
 * fans or fake painted arches. The lower half completes a porthole. */
function tracery(e: Elevation, id: string, l: Light): void {
  const {
    d,
    hall: { p },
  } = e;
  if (!l.round && !l.crown) return;
  const count = d.level === 0 && e.tier < 2 ? 12 : d.level < 2 ? 8 : 4;
  const half = l.width / 2,
    size = l.height / 2;
  const rise = l.round ? size : Math.min(size, half * (0.42 + 0.42 * l.point)) * l.crown;
  if (rise < 0.035) return;
  const frame = p.victorian + p.gothic > 0.45 ? "stone" : "trim";
  for (const sign of l.round ? [1, -1] : [1]) {
    const limit = l.y + sign * size,
      center = limit - sign * rise;
    const key = sign === 1 ? "hood" : "shoe";
    /** @param i - Chord endpoint counted from the left jamb.
     * @returns A point on the profile, inset 25 mm below the rail at
     * its highest point. This leaves nonzero area at the apex. */
    function station(i: number): V {
      const theta = (Math.PI * i) / count;
      const x = -Math.cos(theta);
      const pointed = (1 - Math.abs(x)) ** 0.62;
      const y = Math.sin(theta) * (1 - l.point) + pointed * l.point;
      return [l.u + x * half, center + sign * (rise - 0.025) * y, 0.022];
    }
    for (let i = 0; i < count; i++) {
      const a = station(i),
        b = station(i + 1);
      e.face(id, key, "WindowCasing", "wall", [a, b, [b[0], limit, b[2]], [a[0], limit, a[2]]]);
      e.line(id, key + ".fillet", "Tracery", frame, a, b, 0.046 + 0.058 * p.ornament, 0.086);
      if (d.level === 0 && !e.tier && p.victorian > 0 && i > 0 && i % 3 === 0)
        e.line(
          id,
          key + ".spoke" + String(i),
          "Tracery",
          "trim",
          [l.u, center, 0.015],
          a,
          0.025 + 0.022 * p.victorian,
        );
    }
  }
  if (d.level < 2 && !l.round && p.ornament > 0)
    e.box(
      id,
      "key",
      "Keystone",
      frame,
      [l.u, l.y + size, 0.074],
      [0.14 + 0.16 * p.ornament, 0.21, 0.16],
    );
}

/** @param e - Directed wall carrying this shade.
 * @param id - Sash owner.
 * @param l - Opening dimensions.
 * Large exterior shade blades protect glass. Deco steps, steel fins
 * and luminous guides use distinct offsets so they can coexist. */
function relief(e: Elevation, id: string, l: Light): void {
  const {
    d,
    hall: { p },
    tier,
  } = e;
  const { u, y, width: w, height: h } = l;
  const top = y + h / 2,
    low = y - h / 2;
  if (d.level === 2 || tier > 1) return;
  const stone = Math.max(p.victorian, p.gothic, p.brutalist);
  e.box(
    id,
    "sill",
    "WindowSill",
    stone > 0.45 ? "stone" : "trim",
    [u, low - 0.051, 0.054],
    [w + 0.1, 0.1, 0.17 + 0.14 * stone],
  );
  if (p.sustainable > 0) {
    // The outer edge tilts down to drain toward the yard. Keep smaller
    // brise-soleil blades under the visor for close-range inspection.
    const reach = 0.16 + 0.87 * p.sustainable;
    const count = d.level === 0 ? 1 + Math.floor(4 * p.sustainable) : 1;
    for (let j = 0; j < count; j++)
      e.box(
        id,
        "shade" + String(j),
        "SunFin",
        j ? "wood" : "roof",
        [u, top + 0.06 - j * Math.min(0.22, h / 6), reach * (j ? 0.22 : 0.45)],
        [w, 0.042, j ? reach * 0.5 : reach],
        false,
        0.16,
      );
  }
  const fins = Math.max(p.highTech, p.modern * 0.54, p.artDeco * 0.46);
  if (fins > 0)
    for (const s of [-1, 1]) {
      const depth = 0.12 + 0.45 * fins;
      e.box(
        id,
        s < 0 ? "finA" : "finB",
        "SunFin",
        "panel",
        [u + (s * w) / 2, y, depth / 2],
        [0.062, h, depth],
      );
    }
  if (d.level > 0) return;
  const step = p.artDeco * p.ornament;
  if (step > 0) {
    for (let j = 0; j < 3; j++) {
      // Each course sets in one tenth of the span. The stack stops
      // within the reserved 180 mm of wall above the aperture.
      e.box(
        id,
        "step" + String(j),
        "WindowCasing",
        j === 1 ? "accent" : "trim",
        [u, top + 0.03 + j * 0.052, 0.044],
        [w * (1 - 0.19 * j * step), 0.054, 0.106 + j * 0.065 * step],
      );
    }
  }
  const light = Math.max(p.cyberpunk, p.scifi);
  if (light > 0 && p.lighting > 0 && d.random(id + ".light") >= p.abandonment)
    e.box(
      id,
      "lens",
      "LightStrip",
      "light",
      [u, top - 0.044, 0.058],
      [w * (0.45 + 0.55 * light), 0.035 + 0.05 * p.cyberpunk, 0.13],
    );
}

/** @param e - Directed elevation.
 * @param key - Persistent bay ID.
 * @param l - Clear opening left by the same physical wall partition.
 * Independent glass lights meet the frame. The number of lights is fixed
 * before LOD selection, so damage cannot pop back into existence at range. */
export function windowUnit(e: Elevation, key: string, l: Light): void {
  const {
    d,
    hall: { p },
    tier,
  } = e;
  const { u, y, width: w, height: h, n } = l;
  const id = key + ".window";
  d.group(id, "Window", e.at(u, y, n), e.id);
  // For clear size L and k panes, k+1 bars of thickness t leave pitch
  // (L-t)/k including the trailing bar. A whole post counts as an outer
  // rail at the extreme scale tier. The glass never exceeds its cut.
  const t = 0.046 + 0.035 * p.soviet + 0.02 * p.victorian;
  const dense = 0.7 * p.mullions + 0.2 * p.victorian + 0.16 * p.steampunk;
  const cols = l.round
    ? 1
    : Math.max(1, Math.min([5, 3, 2, 1][tier] ?? 1, Math.round(w / (1.9 - 1.22 * dense))));
  const rows = l.round
    ? 1
    : Math.max(
        1,
        Math.min(
          [3, 2, 1, 1][tier] ?? 1,
          Math.round((h * (1 - 0.6 * l.ribbon)) / (1.96 - 1.06 * dense)),
        ),
      );
  const dx = (w - t) / cols,
    dy = (h - t) / rows;
  const x0 = u - w / 2 + t / 2,
    y0 = y - h / 2 + t / 2;
  const steel = d.random(id + ".oxide") < p.abandonment * 0.48 ? "worn" : "trim";
  const loss = p.brokenGlass + (1 - p.brokenGlass) * 0.67 * p.abandonment;
  let missing = false;
  for (let j = 0; j <= cols; j++) {
    const edge = j === 0 || j === cols;
    const x = x0 + j * dx;
    e.box(
      id,
      edge ? "frame" : "bar" + String(j),
      edge ? "WindowFrame" : "Mullion",
      steel,
      [x, y, n],
      [t, h, 0.088],
    );
    if (j === cols) continue;
    for (let k = 0; k < rows; k++) {
      const pane = "pane" + String(j) + "." + String(k);
      if (d.random(id + "." + pane) < loss) {
        missing = true;
        continue;
      }
      e.box(
        id,
        pane,
        "WindowPane",
        "glass",
        [x + dx / 2, y0 + (k + 0.5) * dy, n],
        [dx - t, dy - t, 0.024],
        true,
      );
    }
  }
  for (let k = 0; k <= rows; k++) {
    const edge = k === 0 || k === rows;
    e.box(
      id,
      edge ? "frame" : "rail" + String(k),
      edge ? "WindowFrame" : "Transom",
      steel,
      [u, y0 + k * dy, n],
      [w - 2 * t, t, 0.082],
    );
  }
  // Wide continuous lights receive an external grid fixed to the window
  // frame. These ribs do not subdivide the sealed glass. Use the fitted
  // opening rather than bay count so a 90 m wall retains human scale.
  if (tier >= 2 && !l.round && d.level < 2) {
    const density = Math.min(32, Math.round(w / (4.9 - 2 * p.mullions)));
    for (let i = 1; i < density; i++) {
      const offset = i / density;
      // Avoid coincident edges with the pre-existing physical subdivisions.
      if (Number.isInteger(offset * cols)) continue;
      e.box(
        id,
        "fin" + String(i),
        "Mullion",
        steel,
        [u - w / 2 + offset * w, y, n + 0.056],
        [0.092, h, 0.082],
      );
    }
    if (d.level === 0 && h > 2.2) {
      e.box(id, "vent", "Transom", steel, [u, y + h * 0.24, n + 0.058], [w, t, 0.082]);
    }
  }
  // Occasional crossed boards are attached at both reveals. Missing lights
  // retain no invisible contact, including directly behind these visual strips.
  if (missing && d.level < 2 && tier < 2 && d.random(id + ".boards") < 0.46 * p.abandonment)
    for (const s of [-1, 1])
      e.line(
        id,
        s < 0 ? "boardA" : "boardB",
        "BoardedWindow",
        "wood",
        [u - w / 2 - 0.04, y - s * h * 0.25, 0.13],
        [u + w / 2 + 0.04, y + s * h * 0.25, 0.13],
        0.15,
        0.062,
      );
  tracery(e, id, l);
  relief(e, id, l);
}
