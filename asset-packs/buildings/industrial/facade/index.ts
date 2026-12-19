import { tieDepth } from "../../courses";
import type { Draft, Finish } from "../../houses/draft";
import { cladding } from "../materials";
import type { Hall } from "../plan";
import { Elevation, bays, type Bay } from "./frame";
import { portal } from "./gates";
import { opening, windowUnit } from "./windows";
export { facadeTypes } from "./frame";

/** @param e - Shared wall frame.
 * @param index - Structural grid line.
 * @param lo - Left stock face.
 * @param hi - Right stock face.
 * Columns are continuous across floors. The two half-columns forming
 * each outside corner extend to the intersection of the outer planes.
 * Only the projecting flange and base shoe depend on viewing distance. */
function column(e: Elevation, index: number, lo: number, hi: number): void {
  const {
    d,
    hall: { p },
    height: h,
    id,
  } = e;
  const slot = "post" + String(index);
  const x = (lo + hi) / 2,
    width = hi - lo;
  const relief = 0.034 + 0.19 * p.brutalist + 0.095 * p.gothic + 0.064 * p.highTech;
  const face = p.wallThickness + relief;
  const metal = e.frame === "panel";
  const finish =
    metal && d.random(id + "." + slot + ".rust") < 0.48 * p.abandonment ? "worn" : e.frame;
  e.box(id, slot, "Column", finish, [x, h / 2, relief - face / 2], [width, h, face], true);
  if (d.level === 2 || e.tier === 3 || width < 0.12) return;
  const parent = id + "." + slot;
  // The flanges project on the weather side. A heavy concrete pilaster
  // receives a deeper tapered-looking stepped foot in place of steel cleats.
  const depth = 0.036 + 0.13 * p.artDeco + 0.075 * p.highTech;
  const flag = p.constructivist > 0 && index % 3 === 0;
  const accent: Finish = flag ? "accent" : metal ? "metal" : "stone";
  e.box(
    parent,
    "flange",
    "Pilaster",
    accent,
    [x, h / 2, relief + depth / 2],
    [width * (0.74 - 0.32 * p.artDeco), h, depth],
  );
  if (d.level > 0 || e.tier > 1) return;
  const base = 0.16 + 0.58 * p.brutalist + 0.34 * p.gothic;
  e.box(
    parent,
    "foot",
    "ColumnBase",
    metal ? "dark" : "stone",
    [x, base / 2, relief + depth / 2],
    [width, base, depth + 0.075],
  );
  const bolt = Math.max(p.steampunk, 0.57 * p.highTech, p.technology);
  if (metal && bolt > 0.26) {
    // Rivets are posed relative to the plate and remain on it when
    // post width or relief changes. One diamond of four heads per joint.
    const y = h - 0.36;
    e.box(parent, "plate", "GussetPlate", "dark", [x, y, relief + depth], [width, 0.48, 0.054]);
    if (!e.tier)
      for (const side of [-1, 1])
        for (const row of [-1, 1]) {
          const size = Math.min(width / 5, 0.026 + 0.042 * bolt);
          e.box(
            parent,
            "bolt" + String(side) + "." + String(row),
            "Rivet",
            "metal",
            [x + side * width * 0.29, y + 0.16 * row, relief + depth + 0.035],
            [size, size, 0.034],
          );
        }
  }
  if (p.cyberpunk > 0 && p.lighting > 0 && index % 2 === 1)
    e.box(
      parent,
      "strip",
      "LightStrip",
      "light",
      [x, h / 2, relief + depth + 0.015],
      [Math.min(0.07, width / 2), h * (0.22 + 0.38 * p.cyberpunk), 0.034],
    );
}

/** @param e - Oriented elevation.
 * @param floor - Zero-based storey.
 * @returns Underside of the structural tie. Even an open shed retains
 * a continuous gravity path from this ring into the columns. */
function tie(e: Elevation, floor: number): number {
  const {
    d,
    hall: { p },
    id,
  } = e;
  const key = "tie" + String(floor);
  const height = tieDepth(p);
  const top = (floor + 1) * p.storeyHeight;
  const width = e.start + e.length + e.end,
    u = width / 2 - e.start;
  const depth = p.wallThickness + 0.062;
  e.box(
    id,
    key,
    "TieBeam",
    e.frame,
    [u, top - height / 2, 0.062 - depth / 2],
    [width, height, depth],
    true,
  );
  const modern = Math.max(p.streamline, p.bauhaus, p.constructivist);
  if (d.level < 2 && e.tier < 3) {
    const trim = p.constructivist > 0.35 ? "accent" : "trim";
    e.box(
      id,
      key + ".cap",
      "StringCourse",
      trim,
      [u, top - 0.048, 0.082],
      [width, 0.072 + 0.042 * p.soviet, 0.112 + 0.24 * modern],
    );
    if (!d.level && modern > 0)
      e.box(
        id,
        key + ".band",
        "StringCourse",
        "accent",
        [u, top - height + 0.03, 0.076],
        [width, 0.034 + 0.024 * modern, 0.062 + 0.12 * p.streamline],
      );
  }
  return top - height;
}

/** @param e - Common frame.
 * @param key - Bay/floor address.
 * @param b - Clear interval.
 * @param low - Lower attachment datum.
 * @param high - Upper attachment datum.
 * @param exposed - True for full-height braces exposed to crossing.
 * Short braces below sills stay out of the light. A frame without cladding
 * receives actual box contacts, so actors cannot walk through its diagonals. */
function brace(
  e: Elevation,
  key: string,
  b: Bay,
  low: number,
  high: number,
  exposed: boolean,
): void {
  const {
    d,
    hall: { p },
  } = e;
  const timber = Math.max(p.medieval, p.vernacular * 0.72);
  const probability = Math.max(p.bracing, timber, p.highTech * 0.35);
  if (
    high - low < 0.45 ||
    b.hi - b.lo < 0.72 ||
    d.random(e.id + "." + key + ".braces") >= probability
  )
    return;
  if (!exposed && (d.level === 2 || e.tier > 1)) return;
  const size = 0.064 + 0.073 * timber + 0.048 * p.bracing;
  const n = exposed ? -p.wallThickness / 2 : 0.068;
  for (const sign of [-1, 1]) {
    const left = sign < 0 ? low : high,
      right = sign < 0 ? high : low;
    e.line(
      e.id,
      key + (sign < 0 ? ".rise" : ".fall"),
      timber > 0.38 ? "TimberBrace" : "CrossBrace",
      timber > 0.38 ? "beam" : "rail",
      [b.lo, left, n],
      [b.hi, right, n],
      size,
      size,
      exposed,
    );
  }
}

/** @param e - Shared frame.
 * @param key - Address of this rectangular piece.
 * @param type - Distinguishes vertical bearing, upper lintel and lower wall.
 * @param lo - Left station.
 * @param hi - Right station.
 * @param low - Bottom elevation.
 * @param high - Top elevation.
 * All finish courses stay inside the same rectangle as its solid backing,
 * including on the jambs of a gate. Neighbouring rectangles may touch. */
function fill(
  e: Elevation,
  key: string,
  type: "WallPier" | "Spandrel" | "Lintel",
  lo: number,
  hi: number,
  low: number,
  high: number,
): void {
  const {
    d,
    hall: { p },
    id,
  } = e;
  const w = hi - lo,
    h = high - low,
    t = p.wallThickness;
  // A ribbon can reach both structural posts, leaving exactly zero pier.
  if (w < 1e-6 || h < 1e-6) return;
  const x = (lo + hi) / 2,
    y = (low + high) / 2;
  e.box(id, key, type, "wall", [x, y, -t / 2], [w, h, t], true);
  if (d.level !== 0 || e.tier > 1 || !p.ribs || w < 0.22) return;
  const material = cladding(p);
  if (material === "plaster") return;
  // Corrugations use long vertical folds, masonry and siding use staggered
  // horizontal joints. One continuous course address owns its entire relief.
  const vertical = material === "metal";
  const unit = vertical
    ? 0.32
    : material === "wood"
      ? 0.23
      : material === "brick"
        ? 0.21
        : material === "stone"
          ? 0.42
          : 1.22;
  const length = vertical ? w : h;
  const count = Math.min(e.tier ? 6 : 20, Math.round((length * p.ribs) / unit));
  if (count < 2) return;
  const depth = 0.016 + 0.024 * p.ribs;
  const parent = id + "." + key;
  for (let i = 1; i < count; i++) {
    const step = length / count;
    const wear = d.random(parent + ".course." + String(i));
    if (wear < 0.25 * p.abandonment) continue;
    const tone = wear < 0.43 * p.abandonment ? "worn" : "mortar";
    if (vertical) {
      e.box(
        parent,
        "folds",
        "CladdingCourse",
        tone,
        [lo + i * step, y, depth / 2],
        [0.048, h, depth],
      );
    } else {
      const row = low + i * step;
      e.box(parent, "joint", "CladdingCourse", tone, [x, row, 0.004], [w, 0.018, 0.012]);
      if ((material === "brick" || material === "stone") && !e.tier) {
        const block = step * 2.3;
        for (let j = lo + (i % 2 ? 0.5 : 1) * block; j < hi - 0.02; j += block)
          e.box(
            parent,
            "joint",
            "CladdingCourse",
            tone,
            [j, row - step / 2, 0.004],
            [0.016, step, 0.012],
          );
      }
    }
  }
}

/** @param e - Shared directed edge.
 * @param index - Bay ordinal between structural grid lines.
 * @param b - Space between adjacent post faces.
 * @param floor - Storey currently being filled.
 * @param top - Underside of the tie in site metres.
 * Fill the complement of one aperture. Each optional piece follows the
 * same partition as the contact boxes, including applied folds and braces. */
function module(e: Elevation, index: number, b: Bay, floor: number, top: number): void {
  const {
    d,
    hall: { p },
  } = e;
  const key = "f" + String(floor) + ".b" + String(index);
  const base = floor * p.storeyHeight;
  const a = b.access?.floor === floor ? b.access : undefined;
  const { lo, hi } = b;
  if (a) {
    // The roller and hood need 550 mm of uninterrupted stock beneath
    // the tie. Bridge and pedestrian heights are fixed access clearances.
    const head =
      base +
      (a.kind === "link"
        ? 2.6
        : a.kind === "door"
          ? 2.4
          : Math.min(p.gateHeight, top - base - 0.55));
    if (p.enclosure !== "skeleton") {
      fill(e, key + ".left", "WallPier", lo, a.u - a.width / 2, base, head);
      fill(e, key + ".right", "WallPier", a.u + a.width / 2, hi, base, head);
      fill(e, key + ".head", "Lintel", lo, hi, head, top);
      portal(e, e.id + (a.staff ? ".staff" : "." + key), a, head);
    }
    return;
  }
  // Missing panels remove their complete window and all cosmetic relief.
  // The post and tie grid survives. Loss increases monotonically with decay.
  const loss = p.panelLoss + (1 - p.panelLoss) * 0.28 * p.abandonment ** 2;
  if (p.enclosure === "skeleton" || d.random(e.id + "." + key + ".loss") < loss) {
    brace(e, key, b, base, top, true);
    return;
  }
  if (p.enclosure === "open" && !floor) {
    const edge = top - 0.22 * p.storeyHeight;
    fill(e, key + ".high", "Lintel", lo, hi, edge, top);
    brace(e, key, b, base, edge, true);
    return;
  }
  const cut = opening(e, b, base, top);
  if (!cut) {
    fill(e, key + ".full", "WallPier", lo, hi, base, top);
    brace(e, key, b, base, top, false);
    return;
  }
  const left = cut.u - cut.width / 2,
    right = cut.u + cut.width / 2;
  const sill = cut.y - cut.height / 2,
    head = cut.y + cut.height / 2;
  fill(e, key + ".low", "Spandrel", lo, hi, base, sill);
  fill(e, key + ".left", "WallPier", lo, left, sill, head);
  fill(e, key + ".right", "WallPier", right, hi, sill, head);
  fill(e, key + ".high", "Lintel", lo, hi, head, top);
  brace(e, key, b, base, sill, false);
  windowUnit(e, e.id + "." + key, cut);
}

/** @param d - Transient construction schedule for one representation.
 * @param h - One positioned industrial hall with a clockwise convex plan.
 * The provider owns floor plates, bridges, interior shafts and roof. This
 * pass owns the space from the inner perimeter outwards and contributes
 * the envelope to the same semantic, material and physics inventory. */
export function facade(d: Draft, h: Hall): void {
  for (const [i, a] of h.ring.entries()) {
    const b = h.ring[(i + 1) % h.ring.length];
    if (!b) throw new RangeError("Unclosed industrial wall ring");
    const e = new Elevation(d, h, i, a, b);
    const spans = bays(e);
    let cursor = -e.start;
    for (const [index, span] of spans.entries()) {
      column(e, index, cursor, span.lo);
      cursor = span.hi;
    }
    column(e, spans.length, cursor, e.length + e.end);
    for (let floor = 0; floor < h.p.floors; floor++) {
      const top = tie(e, floor);
      for (const [j, span] of spans.entries()) module(e, j, span, floor, top);
    }
  }
}
