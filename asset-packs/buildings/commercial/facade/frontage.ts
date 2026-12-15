import type { Finish, V } from "../../houses/draft";
import type { Elevation, Opening } from "./wall";
import { sign } from "./sign";

/** @param wall - Street wall supporting the canopy.
 * @param index - Stable order among the two flanking ranks.
 * @param station - Column centre along the wall.
 * @param n - Centre depth beyond the wall.
 * @param height - Pavement to the underside of the canopy.
 * A square plinth and abacus enclose the tapered shaft. Its collision box is
 * inscribed in the smallest neck circle so it cannot block a visible passage. */
function column(wall: Elevation, index: number, station: number, n: number, height: number): void {
  const { edge, p, d } = wall;
  const key = "column" + String(index),
    id = edge.id + "." + key;
  // A radius of 150–230 mm reads as a freestanding member at street scale.
  // The flat cap still fits the 440 mm half-bay reserve at maximum thickness.
  const radius = 0.15 + 0.08 * p.columns;
  const timber = Math.max(p.japanese, p.medieval) > 0.5;
  const stock: Finish = timber
    ? "beam"
    : Math.max(p.modern, p.highTech, p.scifi) > 0.56
      ? "metal"
      : "stone";
  const classical = Math.max(p.roman, p.neoclassical, p.renaissance, p.baroque);
  const bottom = 0.24,
    top = height - 0.22;
  const core = radius * 1.2;
  // The hidden post carries the collision witness. Set its centre and size once
  // across all levels. sqrt(2)*0.6 < 0.94*cos(pi/8), so even the reduced polygon
  // contains every corner of the post at its narrowest section.
  wall.box(
    edge.id,
    key,
    "Column",
    stock,
    [station, (bottom + top) / 2, n],
    [core, top - bottom, core],
    true,
  );
  wall.box(
    id,
    "foot",
    "ColumnBase",
    stock,
    [station, bottom / 2, n],
    [radius * 2.75, bottom, radius * 2.75],
    true,
  );
  wall.box(
    id,
    "cap",
    "Capital",
    stock,
    [station, height - 0.11, n],
    [radius * 2.9, 0.22, radius * 2.9],
  );
  // Close view alternates a slightly recessed and a proud arris on a classical
  // fluted shaft. Coarser levels retain a smooth polygon of the same outer radius.
  const facets = d.level === 0 ? 24 : d.level === 1 ? 12 : 8;
  const flute = d.level === 0 ? 0.08 * p.ornament * classical : 0;
  /** @param j - Angular station. One full turn returns to the seam.
   * @param y - Bottom or top of the shaft.
   * @returns Point on a generatrix of the tapered shaft in the asset frame. */
  function ring(j: number, y: number): V {
    const angle = (j * Math.PI * 2) / facets;
    const r = radius * (j % 2 === 0 ? 1 : 1 - flute) * (y === bottom ? 1 : 0.94);
    return wall.at(station + r * Math.cos(angle), y, n + r * Math.sin(angle));
  }
  const center = wall.at(station, 0, n);
  for (let j = 0; j < facets; j++) {
    const a = ring(j, bottom);
    const outward: V = [a[0] - center[0], 0, a[2] - center[2]];
    d.face(id, "Column", stock, outward, [a, ring(j + 1, bottom), ring(j + 1, top), ring(j, top)], {
      parent: edge.id,
    });
  }
  if (d.level === 0) {
    const trim: Finish = timber ? "wood" : p.luxury > 0.55 ? "accent" : "trim";
    for (const y of [bottom + 0.048, top - 0.048])
      wall.box(
        id,
        y < 1 ? "foot" : "cap",
        y < 1 ? "ColumnBase" : "Capital",
        trim,
        [station, y, n],
        [radius * 2.25, 0.096, radius * 2.25],
      );
  }
}

/** @param wall - Current wall.
 * @param u - Entrance station.
 * @returns Span reserved by the central hood. Without a cantilever, any sign
 * fixes directly over the door frame, within its 120 mm jambs. */
function hoodSpan(wall: Elevation, u: number): number {
  const { p, length } = wall;
  return Math.min(
    2 * Math.min(u, length - u),
    p.doorWidth + (p.canopy ? 0.65 + 2.4 * p.canopy : 0.24),
  );
}

/** @param wall - One public edge.
 * @param door - Ground opening in this edge.
 * Fit a portico across the two margins outside the door swing. The canopy may
 * also cantilever without columns. Signage independently accepts either support. */
export function frontage(wall: Elevation, door: Opening): void {
  const { d, p, edge, length } = wall;
  const { u, width, head } = door;
  const lit = p.lighting > 0 && d.random(edge.id + ".lamp") >= p.abandonment;
  // Keep a free half-metre beside the folded leaf. A 440 mm reserve at the wall
  // ends is wider than the largest cap. A narrow facet may only take a cantilever.
  const stations: number[] = [];
  if (p.columns > 0) {
    const pitch = 5.4 - 2.6 * p.columns;
    for (const s of [-1, 1]) {
      const start = u + s * (width / 2 + 0.55);
      const available = s * ((s === 1 ? length - 0.44 : 0.44) - start);
      if (available < 0) continue;
      const steps = Math.round(available / pitch);
      for (let i = 0; i <= steps; i++)
        stations.push(start + s * available * (steps === 0 ? 0.5 : i / steps));
    }
  }
  const arcade = stations.length > 0;
  const projection = arcade
    ? 1.65 + 0.58 * p.columns + 0.28 * p.canopy
    : p.canopy
      ? 0.64 + 1.6 * p.canopy
      : 0;
  // For short storeys the lower surface remains above the entire door moulding.
  // Larger public halls lift the frieze in proportion to their spare headroom.
  const y = head + 0.35 + 0.54 * (wall.height - 2.98);
  const span = arcade ? length : hoodSpan(wall, u);
  if (projection > 0) {
    const center = arcade ? length / 2 : u;
    const type = arcade ? "Entablature" : "EntranceCanopy";
    const key = "hood",
      id = edge.id + "." + key;
    const top: Finish = arcade ? "stone" : p.technology > 0.65 ? "glass" : "panel";
    wall.box(edge.id, key, type, top, [center, y, projection / 2], [span, 0.2, projection]);
    for (const [i, x] of stations.entries()) column(wall, i, x, projection - 0.39, y - 0.1);
    // A deep external lip makes even the thin glass canopy legible at Medium.
    if (d.level < 2 || (arcade && p.groundUse === "lobby")) {
      wall.box(
        edge.id,
        key,
        type,
        "accent",
        [center, y - 0.025, projection - 0.016],
        [span, 0.11, 0.05],
      );
      if (lit)
        wall.box(
          id,
          "lamp",
          "EntranceLamp",
          "light",
          [u, y - 0.122, projection * 0.76],
          [width * (0.55 + 0.38 * p.lighting), 0.044, 0.12],
        );
      if (arcade) {
        wall.box(
          edge.id,
          key,
          type,
          "trim",
          [center, y + 0.112, projection - 0.09],
          [span, 0.065, 0.26],
        );
      } else {
        // Braces run above the entire clearance. Attach at the wall, then meet
        // the underside of the canopy near the front edge of each return.
        for (const s of [-1, 1]) {
          const x = u + s * (span / 2 - 0.12);
          wall.beam(
            id,
            s === 1 ? "right" : "left",
            "CanopyStrut",
            "metal",
            [x, y - 0.28, 0],
            [x, y - 0.09, projection * 0.86],
            0.055,
            0.055,
          );
        }
      }
    }
  } else if (lit && d.level < 2) {
    // A compact downlight bears on the door frame when no canopy is requested.
    wall.box(
      edge.id + ".entry",
      "lamp",
      "EntranceLamp",
      "light",
      [u, head + 0.06, 0.125],
      [width * 0.57, 0.05, 0.05],
    );
  }
  sign(wall, door, projection, y, span, lit);
}

/** @param wall - Street-facing wall chart.
 * @param cut - A glazed display unit.
 * @param index - Stable parent ordinal within the wall.
 * Fit a sloping, striped shop awning with a vertical valance and return rods.
 * The rear hem fixes to the lintel. The front lip remains above 2.25 m. */
export function awning(wall: Elevation, cut: Opening, index: number): void {
  const { edge, p, d } = wall;
  if (edge.floor !== 0 || !p.awnings || edge.passage !== undefined) return;
  if (
    p.groundUse !== "auto" &&
    (edge.entrance === undefined || (p.groundUse !== "retail" && p.groundUse !== "hospitality"))
  )
    return;
  // A shared porch already shelters the glass. Do not intersect the shafts
  // or double up horizontal stock by adding a second awning in that space.
  if (edge.entrance !== undefined && p.columns > 0) return;
  const key = "awning" + String(index),
    id = edge.id + "." + key;
  if (d.random(id + ".loss") < p.abandonment ** 2) return;
  // Truncate each canopy at the entrance reserve. Otherwise a long valance
  // crosses the title on a low shop floor. A remnant under 350 mm cannot
  // accommodate a useful return bracket and stays uncovered.
  let lo = cut.u - cut.width / 2 - 0.03,
    hi = cut.u + cut.width / 2 + 0.03;
  if (edge.entrance !== undefined) {
    const r = hoodSpan(wall, edge.entrance) / 2 + 0.04;
    if (cut.u < edge.entrance) hi = Math.min(hi, edge.entrance - r);
    else lo = Math.max(lo, edge.entrance + r);
  }
  const span = hi - lo;
  if (span < 0.35) return;
  const depth = 0.48 + 0.92 * p.awnings;
  const top = Math.max(2.6, cut.head + 0.04);
  const drop = Math.min(top - 2.44, 0.16 + 0.4 * p.awnings);
  const front = top - drop;
  // Rotate local +Z downwards. With pitch atan2(drop,depth), the sloping
  // stock has exact run "depth" and has no gap at the front vertical return.
  const pitch = Math.atan2(drop, depth);
  // Keep a common stripe count on each dining frontage in all tiers.
  // At distance each alternate stripe is a painted quad over one canvas
  // sheet, rather than one box per fold and another for every return.
  const dining = p.groundUse === "hospitality";
  const striped = dining && span >= 1.25 && d.random(edge.id + ".striped") > 0.27;
  const folds =
    (d.level === 0 && !dining) || striped
      ? Math.min(19, Math.max(1, Math.round(span / 0.66) * 2 + 1))
      : 1;
  const stripe = span / folds;
  if (d.level > 0 && dining) {
    // The front drop reads well from walking height even when the camera
    // cannot see the pitched face. Retain the same visible folded edge.
    d.box(
      id,
      "Awning",
      "accent",
      wall.at((hi + lo) / 2, top - drop / 2, depth / 2),
      [span, 0.036, Math.hypot(depth, drop)],
      { parent: edge.id, rotateY: wall.yaw, rotateX: pitch },
    );
    for (let j = 0; j < folds; j++) {
      const x = lo + (j + 0.5) * stripe;
      wall.sheet(
        id,
        id + ".hem",
        "Valance",
        j % 2 === 0 ? "accent" : "trim",
        [x, front - 0.064, depth + 0.02],
        [stripe, 0.13, 0.04],
      );
      if (j % 2 === 0) continue;
      const left = lo + j * stripe,
        right = left + stripe,
        dy = 0.022 / Math.cos(pitch);
      d.face(
        id,
        "Awning",
        "trim",
        [0, 1, 0],
        [
          wall.at(left, top + dy, 0),
          wall.at(right, top + dy, 0),
          wall.at(right, front + dy, depth),
          wall.at(left, front + dy, depth),
        ],
        { parent: edge.id },
      );
    }
    return;
  }
  for (let j = 0; j < folds; j++) {
    const x = lo + (j + 0.5) * stripe;
    const colour = j % 2 === 0 ? "accent" : "trim";
    d.box(
      id,
      "Awning",
      colour,
      wall.at(x, top - drop / 2, depth / 2),
      [stripe, 0.036, Math.hypot(depth, drop)],
      { parent: edge.id, rotateY: wall.yaw, rotateX: pitch },
    );
    if (d.level < 2)
      wall.box(id, "hem", "Valance", colour, [x, front - 0.064, depth], [stripe, 0.13, 0.04]);
  }
  if (d.level === 0)
    for (const s of [-1, 1]) {
      const x = (hi + lo) / 2 + s * (span / 2 - 0.014);
      wall.beam(
        id,
        s === 1 ? "right" : "left",
        "CanopyStrut",
        "metal",
        [x, top - 0.01, 0],
        [x, front - 0.1, depth],
        0.032,
        0.032,
      );
    }
}
