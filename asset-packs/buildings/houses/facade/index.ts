import type { Draft, Finish } from "../draft";
import type { House } from "../parameters";
import { openings, Wall, type Opening } from "./wall";
import { door, windowBay } from "./joinery";

export { facadeTypes } from "./wall";

/**
 * @param p - Validated recipe. Explicit cladding pins override style preferences.
 * @returns Substrate for the main wall finish, also consumed by the material provider.
 * A single physical substrate cannot be a fractional mixture of timber and masonry.
 * Only that discrete choice uses the strongest preference. Details remain additive.
 */
export function resolvedCladding(p: House): Exclude<House["cladding"], "auto"> {
  if (p.cladding !== "auto") return p.cladding;
  // The uniform plaster prior lets low style weights affect detailing before changing substance.
  const candidates = [
    ["plaster", Math.max(0.32, p.classical, p.mediterranean, p.modern, p.japanese)],
    ["wood", Math.max(p.alpine, p.russian)],
    ["metal", p.scifi],
    ["brick", p.industrial],
    ["stone", Math.max(p.medieval, p.gothic)],
  ] as const;
  return candidates.reduce((best, next) => (next[1] > best[1] ? next : best))[0];
}

/**
 * @param d - Provider-owned geometry and semantics sink for the requested LOD.
 * @param p - Resolved residential shape, circulation and material preferences.
 * @returns Nothing. Emits four walls per floor, including every physically present filling.
 */
export function facade(d: Draft, p: House): void {
  for (let floor = 0; floor < p.floors; floor++) {
    for (const side of ["front", "right", "back", "left"] as const) {
      const wall = new Wall(d, p, side, floor);
      const cuts = openings(wall);
      const { id, half } = wall;
      // The structure is the exact complement of the cuts. Each vertical strip is either a
      // full-height pier, or the union of a spandrel and a lintel. All share one depth range.
      const height = p.storeyHeight;
      const finish: Finish =
        p.cladding === "auto" && p.medieval > 0.45 && floor > 0
          ? "plaster"
          : resolvedCladding(p) === "plaster"
            ? "wall"
            : "mortar";
      let left = -half;
      for (let i = 0; i <= cuts.length; i++) {
        const cut = cuts[i];
        const right = cut?.lo ?? half;
        wall.panel(
          id,
          "pier" + String(i),
          "WallPier",
          finish,
          [(left + right) / 2, height / 2, -0.12],
          [right - left, height, 0.24],
          true,
        );
        brace(wall, i, left, right);
        if (!cut) break;
        const width = cut.hi - cut.lo;
        const u = (cut.hi + cut.lo) / 2;
        wall.panel(
          id,
          "header" + String(i),
          "Lintel",
          finish,
          [u, (height + cut.head) / 2, -0.12],
          [width, height - cut.head, 0.24],
          true,
        );
        if (cut.door) {
          door(wall, cut);
        } else {
          wall.panel(
            id,
            "base" + String(i),
            "Spandrel",
            finish,
            [u, cut.sill / 2, -0.12],
            [width, cut.sill, 0.24],
            true,
          );
          // Shutters may open only into their own half of a clear pier.
          const margin =
            Math.min(
              cut.lo -
                Math.max(left + (p.interior && cuts[i - 1]?.door ? p.doorWidth : 0), wall.start),
              Math.min(cuts[i + 1]?.lo ?? wall.end, wall.end) - cut.hi,
            ) / 2;
          windowBay(wall, cut, i, margin);
        }
        left = cut.hi;
      }
      // A district material covers the same piers up to the real cuts.
      // Avoid drafting thousands of individual 63 cm stretcher boxes.
      if (!d.sheetCourses && !wall.highRise && d.level === 0 && finish === "mortar")
        courses(wall, cuts);
      if (d.level < 2) edges(wall);
    }
  }
}

/**
 * @param wall - One occupied storey.
 * @param cuts - Rough openings, in increasing horizontal order.
 * @returns Nothing. Sets each row back at structural reveals, respecting both void and jamb.
 */
function courses(wall: Wall, cuts: readonly Opening[]): void {
  const { id, p, d, start, end, compact } = wall;
  const kind = resolvedCladding(p);
  if (kind === "plaster" || end - start < 0.1) return;
  const masonry = kind === "brick" || kind === "stone";
  // Artistic pitches in metres: plank lap, horizontal metal cassette, paired brick course
  // or dressed stone. Recompute the pitch to eliminate slivers at the upper slab edge.
  const pitch = kind === "wood" ? 0.17 : kind === "metal" ? 0.78 : kind === "brick" ? 0.19 : 0.32;
  const rows = Math.round(p.storeyHeight / (compact ? Math.max(pitch, 0.88) : pitch));
  const rise = p.storeyHeight / rows;
  // Align the masonry bond across openings. On adjacent courses the joint moves by half a
  // stretcher. Cassettes and boards are continuous between reveals.
  // Limit full individual blocks to ~100 m of total facade, retaining the
  // horizontal courses on longer runs to avoid multiplying work by building area.
  const individual = masonry && 2 * (p.width + p.depth) * p.floors <= 100;
  const block = individual ? (kind === "brick" ? 0.63 : 0.84) : end - start;
  for (let row = 0; row < rows; row++) {
    const key = "course" + String(row);
    const low = rise * row;
    const high = low + rise;
    const origin = start - (row % 2 && individual ? block / 2 : 0);
    const worn = d.random(id + "." + key) < p.abandonment * 0.38;
    /**
     * @param lo - Start of a supported section.
     * @param hi - End in horizontal metres.
     * @param a - Bottom after clipping to a sill or head.
     * @param b - Top after clipping, both relative to the walking surface.
     */
    function lay(lo: number, hi: number, a: number, b: number): void {
      // 10 mm mortar joints and a minimum 20 mm face keep the mesh well conditioned.
      if (hi - lo < 0.03 || b - a < 0.03) return;
      for (let col = Math.floor((lo - origin) / block); origin + col * block < hi; col++) {
        const x0 = Math.max(lo, origin + col * block);
        const x1 = Math.min(hi, origin + (col + 1) * block);
        if (x1 - x0 < 0.03) continue;
        // A continuous course has one semantic owner. Varying projection gives individual
        // rough stones a shadow edge without allocating a new material for each block.
        const sample = d.random(id + "." + key + "." + String(col));
        if (sample < p.abandonment * p.abandonment * 0.14) continue;
        const relief = (masonry ? 0.022 : 0.012) + sample * (masonry ? 0.024 : 0.009);
        wall.panel(
          id,
          key,
          "CladdingCourse",
          worn ? "worn" : "wall",
          [(x0 + x1) / 2, (a + b) / 2, relief / 2],
          [x1 - x0 - 0.01, b - a - 0.01, relief],
        );
      }
    }
    // Split the row exactly where an opening enters or leaves. Rows crossing a sill or
    // header retain their narrow upper/lower course instead of drawing over the glass.
    let cursor = start;
    for (const cut of cuts) {
      if (cut.head <= low || cut.sill >= high) continue;
      lay(cursor, cut.lo, low, high);
      lay(cut.lo, cut.hi, low, cut.sill);
      lay(cut.lo, cut.hi, cut.head, high);
      cursor = cut.hi;
    }
    lay(cursor, end, low, high);
  }
}

/**
 * @param wall - Elevation carrying applied half-timbering.
 * @param index - Address of the load-bearing pier.
 * @param lo - Pier's left edge.
 * @param hi - Right edge. Short piers take a vertical member alone.
 */
function brace(wall: Wall, index: number, lo: number, hi: number): void {
  const { id, p, d, start, end, floor } = wall;
  // Stop sparsely ornamented elevations becoming empty at medium distance.
  const strength = Math.max(p.medieval, 0.76 * p.japanese, 0.62 * p.alpine);
  if (wall.highRise || d.level === 2 || strength < 0.24) return;
  // In a traditional frame the ground storey can be a masonry plinth. Keep the joinery
  // above it, or expose it at grade on a single-storey structure.
  if (floor === 0 && p.floors > 1 && resolvedCladding(p) === "stone") return;
  const a = Math.max(lo, start) + 0.18;
  const b = Math.min(hi, end) - 0.18;
  const h = p.storeyHeight;
  if (b - a < 0.18) return;
  const width = 0.064 + strength * 0.072;
  const centre = (a + b) / 2;
  wall.panel(
    id,
    "stud" + String(index),
    "VerticalStud",
    "beam",
    [centre, (h - 0.16) / 2, 0.038],
    [width, h - 0.16, 0.076],
  );
  // Grow raking braces outward from the centre line. The endpoints terminate on uprights
  // below the tie, never on the glass. A 300 mm run prevents nearly vertical slivers.
  if (b - a < 0.6 || p.medieval < 0.24) return;
  for (const dir of [-1, 1]) {
    wall.diagonal(
      id,
      "brace" + String(index),
      "TimberBrace",
      "beam",
      [centre, 0.18, 0.038],
      [dir < 0 ? a : b, h - 0.19, 0.038],
      width * 0.74,
    );
  }
}

/**
 * @param wall - Exposed wall extent. Front and rear elevations own the corner posts.
 * @returns Nothing. Emits weather caps, structural ties and finish-specific edge details.
 */
function edges(wall: Wall): void {
  const { p, d, id, start, end, half, nx, floor } = wall;
  const length = end - start;
  if (length < 0.12) return;
  const h = p.storeyHeight;
  const timber = Math.max(p.russian, p.alpine, p.medieval, p.japanese);
  const tech = Math.max(p.modern, p.scifi, p.industrial);
  const tie = timber > 0.3;
  // The deepest band is 220 mm high, leaving a shadow reveal over even the highest window.
  const band = 0.08 + 0.14 * Math.max(timber, tech, p.classical);
  wall.panel(
    id,
    "belt",
    tie ? "TieBeam" : "StringCourse",
    tie ? "beam" : tech > 0.5 ? "dark" : "trim",
    [(start + end) / 2, h - band / 2, 0.05],
    [length, band, 0.1],
  );
  if (!wall.highRise && d.level === 0 && Math.max(p.scifi, p.classical) > 0.25) {
    wall.panel(
      id,
      "lip",
      "StringCourse",
      p.scifi > p.classical ? "light" : "trim",
      [(start + end) / 2, h - band * 0.7, 0.105],
      [length, 0.025, 0.012],
    );
  }
  if (nx) return;
  for (const sign of [-1, 1]) {
    // The annex owns its shared vertical seam. Front and back stations have
    // opposite signs because they are measured from the exterior.
    const shared = (sign * wall.nz < 0 ? "left" : "right") === p.annexSide;
    if (floor === 0 && p.annex !== "none" && shared && (wall.nz > 0 || p.annexDepth > 0.96))
      continue;
    const corner = sign < 0 ? "cornerA" : "cornerB";
    // A toothed masonry corner alternates the long face in each course. A square timber
    // or painted post covers the return of boards at lighter framed corners.
    const toothed =
      d.level === 0 &&
      !wall.compact &&
      (p.classical > 0.4 || p.gothic > 0.4 || (p.medieval > 0.4 && floor === 0));
    const count = toothed ? Math.round((h - band) / 0.32) : 1;
    const step = (h - band) / count;
    for (let j = 0; j < count; j++) {
      const w = toothed ? (j % 2 ? 0.23 : 0.41) : 0.17 + 0.2 * tech;
      const depth = toothed && j % 2 ? 0.42 : 0.31;
      // Keep type and finish under the same ID stable when simplifying a quoin at LOD1.
      const stone = p.classical > 0.4 || p.gothic > 0.4 || (p.medieval > 0.4 && floor === 0);
      wall.panel(
        id,
        corner,
        stone ? "Quoin" : "CornerPost",
        stone ? "stone" : tie ? "beam" : "trim",
        [sign * (half - w / 2 + 0.064), step * (j + 0.5), 0.07 - depth / 2],
        [w, step - (toothed ? 0.01 : 0), depth],
      );
    }
  }
}
