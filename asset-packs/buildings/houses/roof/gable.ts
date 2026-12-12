import type { Draft, Finish, V } from "../draft";
import type { House } from "../parameters";

/**
 * Glaze an existing rectangular aperture. The sill and posts stay inside the clear
 * dimensions passed by the wall cut. There is no opaque rectangle behind the glass.
 * @param d - Output draft.
 * @param p - Controls for glazing, frame details and boarded openings.
 * @param owner - Enclosing gable or shed.
 * @param centre - Centre of the aperture in metres, at its exterior face.
 * @param width - Horizontal extent in metres.
 * @param height - Vertical extent in metres.
 * @param facing - Z sign for end windows or zero for a dormer facing +X.
 */
export function loftWindow(
  d: Draft,
  p: House,
  owner: string,
  centre: V,
  width: number,
  height: number,
  facing: number,
): void {
  const parent = owner + ".window";
  d.group(parent, "AtticWindow", centre, owner);
  // The exterior normal is perpendicular to the horizontal glazing coordinate.
  // Local depth is positive outside and the glass sits slightly behind the trim.
  const at = (u: number, v: number, z: number): V =>
    facing === 0
      ? [centre[0] + z, centre[1] + v, centre[2] + u]
      : [centre[0] + u, centre[1] + v, centre[2] + facing * z];
  // The cut stays rectangular when its normal moves from Z to X. Swap the frame dimensions too.
  const size = (w: number, h: number, t: number): V => (facing === 0 ? [t, h, w] : [w, h, t]);
  // Cap jamb stock at 94 mm, leaving at least 74% of a shallow shed window clear.
  const frame = Math.min(0.094, height * 0.13);
  const trim = p.medieval + p.gothic > 0.5 ? "beam" : "trim";
  d.box(
    parent + ".glass",
    "WindowGlass",
    "glass",
    at(0, 0, -0.038),
    size(width - 2 * frame, height - 2 * frame, 0.027),
    { parent },
  );
  for (const side of [-1, 1]) {
    d.box(
      parent + ".jamb." + String(side),
      "WindowFrame",
      trim,
      at((side * (width - frame)) / 2, 0, -0.04),
      size(frame, height, 0.184),
      { parent },
    );
    d.box(
      parent + ".rail." + String(side),
      "WindowFrame",
      trim,
      at(0, (side * (height - frame)) / 2, -0.04),
      size(width - 2 * frame, frame, 0.184),
      { parent },
    );
  }
  // Narrow service openings have less room for boarding. Endpoints are deliberately
  // seated on the two frame jambs, so the boards remain attached at any aspect ratio.
  if (p.abandonment > 0.63) {
    for (const side of [-1, 1]) {
      d.beam(
        parent + ".board." + String(side),
        "Boarding",
        "worn",
        at(-width / 2, -side * 0.31 * height, 0.077),
        at(width / 2, -side * 0.045 * height, 0.077),
        Math.min(height * 0.11, 0.136),
        0.061,
        { parent },
      );
    }
  }
  if (d.level === 2) return;
  d.box(
    parent + ".sill",
    "WindowSill",
    "beam",
    at(0, -height / 2, 0.052),
    size(width + 0.18, 0.074, 0.21),
    { parent },
  );
  const divisions = width > 2.2 ? 3 : 2;
  for (let col = 1; col < divisions; col++) {
    d.box(
      parent + ".mullion." + String(col),
      "WindowFrame",
      trim,
      at(width * (col / divisions - 0.5), 0, 0),
      size(frame * 0.57, height - 2 * frame, 0.078),
      { parent },
    );
  }
  if (d.level === 0 && height > 0.58) {
    d.box(
      parent + ".transom",
      "WindowFrame",
      trim,
      at(0, 0.12 * height, 0.026),
      size(width - 2 * frame, frame * 0.48, 0.065),
      { parent },
    );
  }
}

/**
 * Close one triangular end with a cut-out, optional siding, a tie and truss braces.
 * @param d - Output draft.
 * @param p - House dimensions and independent style weights.
 * @param id - End address.
 * @param side - Front (+1) or back (-1).
 * @param foot - Upper elevation of the wall plate.
 * @param peak - Ridge underside elevation.
 * @param trim - Exposed bargeboard finish.
 * @param gauge - Vertical depth of roof stock.
 */
export function gable(
  d: Draft,
  p: House,
  id: string,
  side: number,
  foot: number,
  peak: number,
  trim: Finish,
  gauge: number,
): void {
  const z = p.depth / 2;
  const half = p.width / 2;
  const h = peak - foot;
  const k = h / half;
  const point = (x: number, y: number, out = 0): V => [x, foot + y, side * (z + out)];
  d.group(id, "Gable", point(0, 0), "roof");
  const options = { parent: id };
  const timber = Math.max(p.russian, p.alpine, p.japanese);
  const finish =
    p.cladding === "wood" || (p.cladding === "auto" && timber > 0.35) ? "wood" : "wall";
  // At height y the triangle extends to ±(half - y/k). Reserve at least 35% of
  // its half width above the window head, even on the shallowest 9 m frontage.
  const a = Math.min(0.27 * half, 0.51 + 0.66 * p.glazing + 0.31 * Math.max(p.alpine, p.modern));
  const bottom = Math.min(0.41, h * 0.17);
  const height = Math.min(1.56 + 0.32 * p.glazing, h * 0.47);
  const head = bottom + height;
  const xAt = (y: number) => half - y / k;
  const wall = id + ".wall";
  // Join four convex regions around the opening. Separate inner faces keep the
  // interior normals correct under either winding convention. Trims close the reveals.
  for (const out of [0, -0.125]) {
    const normal: V = [0, 0, out === 0 ? side : -side];
    const face = (points: readonly [number, number][]) => {
      d.face(
        wall,
        "GableWall",
        finish,
        normal,
        points.map(([x, y]) => point(x, y, out)),
        options,
      );
    };
    face([
      [-half, 0],
      [half, 0],
      [xAt(bottom), bottom],
      [-xAt(bottom), bottom],
    ]);
    for (const sign of [-1, 1])
      face([
        [sign * a, bottom],
        [sign * xAt(bottom), bottom],
        [sign * xAt(head), head],
        [sign * a, head],
      ]);
    face([
      [-xAt(head), head],
      [xAt(head), head],
      [0, h],
    ]);
  }
  for (const sign of [-1, 1]) {
    // A beam measured perpendicular to the slope must be cos(angle) times
    // the desired vertical cover. The small additional apron masks the rafter tails.
    const edge = sign * (half + p.overhang);
    const low = -p.overhang * k;
    const depth = p.overhang - 0.044;
    d.beam(
      id + ".verge." + String(sign),
      "Bargeboard",
      trim,
      point(edge, low + 0.039, depth),
      point(0, h + 0.039, depth),
      (gauge + 0.23) / Math.hypot(1, k),
      0.12,
      options,
    );
    if (d.level < 2) {
      d.beam(
        id + ".rake." + String(sign),
        "Cornice",
        "roof",
        point(edge, low + gauge + 0.014, depth),
        point(0, h + gauge + 0.014, depth),
        0.065,
        0.168,
        options,
      );
    }
  }
  loftWindow(d, p, id, point(0, bottom + height / 2), 2 * a, height, side);
  d.box(id + ".tie", "Truss", "beam", point(0, 0.044, 0.024), [p.width, 0.14, 0.153], options);
  // Siding terminates at the rough opening. Splitting rows at the sill and lintel
  // avoids fractional boards sealing the glass. The last triangle keeps its tip.
  if (finish === "wood" && d.level === 0) {
    const strip = (lo: number, hi: number, wing: number) => {
      const n = Math.min(18, Math.ceil((hi - lo) / 0.22));
      for (let i = 0; i < n; i++) {
        const y0 = lo + ((hi - lo) * i) / n,
          y1 = lo + ((hi - lo) * (i + 1)) / n;
        const key = id + ".board." + String(wing) + "." + String(i);
        if (d.random(key) < p.abandonment * 0.18) continue;
        const outer: V[] = [
          point(wing === 1 ? a : -xAt(y0), y0, 0.026),
          point(wing === -1 ? -a : xAt(y0), y0, 0.026),
          point(wing === -1 ? -a : xAt(y1), y1, 0.003),
        ];
        if (i + 1 !== n || hi !== h) outer.push(point(wing === 1 ? a : -xAt(y1), y1, 0.003));
        const boardFinish = d.random(key + ".wear") < p.abandonment * 0.42 ? "worn" : "wood";
        d.face(key, "Clapboard", boardFinish, [0, 0, side], outer, options);
        // Close the projecting 26 mm front edge. Looking up under the eave should
        // reveal the dark underside of each board, including those against a jamb.
        const left = wing === 1 ? a : -xAt(y0),
          right = wing === -1 ? -a : xAt(y0);
        d.face(
          key,
          "Clapboard",
          boardFinish,
          [0, -1, 0],
          [point(left, y0), point(right, y0), point(right, y0, 0.026), point(left, y0, 0.026)],
          options,
        );
      }
    };
    strip(0, bottom, 0);
    strip(bottom, head, -1);
    strip(bottom, head, 1);
    strip(head, h, 0);
  }
  const truss = Math.max(p.medieval, p.gothic, p.alpine);
  if (truss > 0.24) {
    // One post on either side of the opening. Every diagonal ends at a post, and the
    // outer node lies inside the roof cut even when the frontage or pitch changes.
    const post = a + 0.21;
    const y = h - k * post;
    const w = 0.096 + 0.105 * truss;
    for (const sign of [-1, 1]) {
      d.box(
        id + ".post." + String(sign),
        "Truss",
        "beam",
        point(sign * post, y / 2, 0.051),
        [w, y, 0.145],
        options,
      );
      d.beam(
        id + ".brace." + String(sign),
        "Truss",
        "beam",
        point(sign * post, 0.78 * y, 0.051),
        point(sign * half * 0.82, 0.068, 0.051),
        w * 0.79,
        0.14,
        options,
      );
    }
    // On shallow roofs the lintel height must follow the clearance at the
    // *outer* edge of its bearing, otherwise it can pierce the roof lining.
    const lintel = Math.min(0.137, (y - head) * 0.8);
    if (d.level < 2 && lintel > 0.025) {
      d.box(
        id + ".lintel",
        "Truss",
        "beam",
        point(0, head + lintel / 2, 0.055),
        [post * 2 - w, lintel, 0.15],
        options,
      );
      const king = h - head - lintel;
      if (king > 0.25)
        d.box(
          id + ".king",
          "Truss",
          "beam",
          point(0, head + lintel + king / 2, 0.048),
          [w, king, 0.14],
          options,
        );
    }
  }
}
