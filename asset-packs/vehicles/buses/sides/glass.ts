import type { Bus, Paint, Pen, V } from "../mesh";
import { release, type Bay } from "./egress";

/** Rectangular stock in its own frame. Both the moving doors and fixed
 * windows use this map. u runs along stock in metres, y is absolute height,
 * and w is the signed outward displacement perpendicular to that stock. */
export interface Light {
  /** Width between the outer stile edges, metres. */ readonly width: number;
  /** Lower edge before setting the gasket. */ readonly base: number;
  /** Upper edge before setting the gasket. */ readonly top: number;
  /** Outward unit normal for winding, already turned with its leaf. */ readonly out: V;
  /** @param u - Distance along the panel. @param y - Absolute height.
   * @param w - Relief relative to its exterior. @returns Unit-local position. */
  readonly point: (u: number, y: number, w: number) => V;
}

/** Set a transparent insert into a rectangular opaque frame. The two edges
 * at every knot use the SAME angle for the opening, seal and glass. This
 * avoids T cracks in curved regions when viewed down the side of a bus.
 * @param b - Section inventory. @param id - Stable frame path.
 * @param type - Pane vocabulary, also used to distinguish moving door glass.
 * @param panel - Local mounting frame. @param trim - Outer frame finish.
 * @param post - Half post width in metres. Adjacent openings share the post.
 * @returns Nothing. Every piece references its own surface slot.
 */
export function light(
  b: Bus,
  id: string,
  type: "SideWindow" | "DoorGlass" | "QuarterLight" | "EmergencyWindow",
  panel: Light,
  trim: Paint,
  post: number,
): void {
  const { width, top, base, point, out } = panel;
  const height = top - base,
    mid = (top + base) / 2,
    half = width / 2;
  // Preserve at least half the aperture even for a narrow folding leaf. The
  // 22 mm/45 mm stocks distinguish a fixed pane and a moving stile.
  const moving = type === "DoorGlass",
    jamb = Math.min(post, width * 0.24),
    sill = Math.min(moving ? 0.045 : 0.022, height * 0.12);
  const ring = Math.min(0.011 + 0.00012 * b.p.windowRadius, width * 0.055, height * 0.055);
  const corner = Math.min(half - jamb, height / 2 - sill) * (0.04 + b.p.windowRadius * 0.0034);
  const seal = moving ? "rubber" : b.p.windowTrim === "paint" ? "body" : b.p.windowTrim;
  // A flat border follows a rounded internal cut. On each half, parameter t
  // goes from the side wall to the tangent at the horizontal straight.
  // The ellipse of radii r,r has x=r(1-cos t), y=r(1-sin t).
  // Horizontally contracting the seal by ring scales its arcs toward the
  // centre. Positive margins avoid singular arcs even on small panes.
  const inner = half - jamb,
    painted = inner - ring;
  const origin = point(half, mid, 0);
  /** @param m - Active level. @param layer - Outer sheet, raised bead or pane.
   * @returns Nothing. Only the active layer is measured and drawn. */
  function draw(m: Pen, layer: "frame" | "seal" | "pane") {
    const n = m.level === 0 ? 4 : m.level === 1 ? 2 : 1;
    /** @param i - Ordered knot, including both sides of the central straight.
     * @param innerEdge - Use the inset bead boundary.
     * @param sign - Upper or lower arc.
     * @returns Edge point in the panel frame. */
    function edge(i: number, innerEdge: boolean, sign: number): V {
      const right = i > n,
        angle = ((right ? 2 * n + 1 - i : i) * Math.PI) / (2 * n);
      const ratio = innerEdge ? painted / inner : 1;
      const x = half + (right ? 1 : -1) * ratio * (inner - corner * (1 - Math.cos(angle)));
      const y =
        mid +
        sign *
          (height / 2 - sill - (innerEdge ? ring : 0) - corner * (1 - Math.sin(angle)) * ratio);
      // Bevel down into 18 mm of glass rebate. This is one optical sheet.
      return point(x, y, innerEdge ? -0.018 : 0);
    }
    if (layer === "frame")
      for (const x of [0, width - jamb])
        m.face(
          trim,
          out,
          point(x, base, 0),
          point(x + jamb, base, 0),
          point(x + jamb, top, 0),
          point(x, top, 0),
        );
    for (let i = 0; i < 2 * n + 1; i++) {
      if (layer === "pane") {
        m.face(
          "glass",
          out,
          edge(i, true, -1),
          edge(i + 1, true, -1),
          edge(i + 1, true, 1),
          edge(i, true, 1),
        );
        continue;
      }
      for (const sign of [-1, 1]) {
        const a = edge(i, false, sign),
          z = edge(i + 1, false, sign);
        if (layer === "seal") m.face(seal, out, a, z, edge(i + 1, true, sign), edge(i, true, sign));
        else {
          const y = sign > 0 ? top : base;
          m.face(trim, out, a, z, [z[0], y, z[2]], [a[0], y, a[2]]);
        }
      }
    }
    if (layer === "seal")
      for (const i of [0, 2 * n + 1])
        m.face(
          seal,
          out,
          edge(i, false, -1),
          edge(i, false, 1),
          edge(i, true, 1),
          edge(i, true, -1),
        );
  }
  b.add(id, "WindowFrame", origin, [trim], (m) => {
    draw(m, "frame");
  });
  b.add(id + ".seal", "WindowSeal", point(jamb, mid, 0), [seal], (m) => {
    draw(m, "seal");
  });
  b.add(id + ".glass", type, point(half, mid, -0.018), ["glass"], (m) => {
    draw(m, "pane");
  });
}

/** @param b - Section owner. @param bay - Whole stock between two stations.
 * @param emergency - Reserve one full light and keep all its fittings clear.
 * @returns Nothing. A transom replaces part of an ordinary main aperture.
 * A designated exit keeps one complete glass sheet throughout its height. */
export function windowBay(b: Bus, bay: Bay, emergency = false): void {
  const { id, side: s, rear: a, front: z, sill: low, lintel: high, driver } = bay;
  const { p, d } = b,
    width = z - a,
    h = high - low,
    out: V = [s, 0, 0],
    half = d.width / 2;
  const post = 0.018 + 0.00077 * p.pillarWidth,
    trim = p.windowBand === "paint" ? "body" : p.windowBand;
  const x = half * s,
    centre = (z + a) / 2,
    mid = (low + high) / 2;
  /** @param start - Rear offset in metres. @param end - Forward offset.
   * @param base - Sill height. @param top - Header height. @returns Frame map. */
  const frame = (start: number, end: number, base: number, top: number): Light => ({
    width: end - start,
    base,
    top,
    out,
    point: (u, y, w) => [x + s * w, y, a + start + u],
  });
  if (emergency) {
    // Fit the pane in place of the ordinary glazing. Do not attach a
    // second window over an existing transom, catch, curtain or blind.
    light(b, id, "EmergencyWindow", frame(0, width, low, high), trim, post);
    release(b, bay);
    return;
  }
  const vertical = p.transom === "quarter",
    divided = p.transom !== "none";
  const crossbar = high - h * (p.transom === "upper" ? 0.15 + 0.002 * p.transomHeight : 0.5);
  // A quarter light occupies 26% of the width; reserving the other 74% for
  // the main sheet keeps the two edges aligned when the pitch changes.
  const span = vertical ? width * 0.74 : width;
  light(
    b,
    id,
    "SideWindow",
    frame(0, span, low, divided && !vertical ? crossbar : high),
    trim,
    post,
  );
  if (divided) {
    light(
      b,
      id + ".light",
      "QuarterLight",
      vertical ? frame(span, width, low, high) : frame(0, width, crossbar, high),
      trim,
      vertical ? 0.018 : post,
    );
    if (p.ventLatch)
      b.box(
        id + ".catch",
        "WindowLatch",
        "chrome",
        [x - s * 0.014, vertical ? mid : crossbar, vertical ? a + span : centre],
        [0.03, 0.024, 0.072],
        0,
      );
  }
  // The blind sits inside the seal. A driver gets no curtain across the
  // mirror sightline. Locating the rail on the blind side keeps the glass
  // unobstructed outside the shaded strip.
  if (p.sunFilm)
    b.box(
      id + ".shade",
      "SunShade",
      "black",
      [x - s * 0.037, high - 0.085 * h, centre],
      [0.012, 0.17 * h, width - 0.02],
      1,
    );
  if (driver || p.curtains === "none") return;
  for (const end of [-1, 1]) {
    const closed = p.curtains === "drawn",
      reach = closed ? 0.5 : 0.17;
    const anchor = end < 0 ? a : z;
    // Pleats are a triangular wave with alternating ±12 mm depth about
    // the hanging plane. Gathered hems taper towards a tie below mid-height.
    const at = (u: number, t: number, offset: number): V => [
      x - s * (0.086 + offset),
      low + h * t,
      anchor - end * width * reach * u * (closed ? 1 : 1 - 0.48 * (1 - Math.abs(t - 0.4))),
    ];
    b.add(id + (end < 0 ? ".rear" : ".front"), "Curtain", at(0.5, 0.5, 0), ["curtain"], (m) => {
      const folds = m.level === 0 ? 10 : m.level === 1 ? 4 : 1;
      for (let i = 0; i < folds; i++)
        for (const t of m.level === 0 && !closed ? [0, 0.4] : [0]) {
          const next = t === 0 && m.level === 0 && !closed ? 0.4 : 1,
            relief = folds === 1 ? 0 : i % 2 ? 0.012 : -0.012;
          m.face(
            "curtain",
            out,
            at(i / folds, t, relief),
            at((i + 1) / folds, t, -relief),
            at((i + 1) / folds, next, -relief),
            at(i / folds, next, relief),
          );
        }
    });
  }
}
