import { bookGate } from "../gallery-motion";
import type { Finish } from "../draft";
import type { Opening, Wall } from "./wall";

/**
 * @param wall - Front-facing wall and host level.
 * @param cut - Finished clear width and height, excluding jambs.
 * @returns Nothing. Frames the threshold and hangs a solid leaf in its static selected pose.
 */
export function door(wall: Wall, cut: Opening): void {
  const { p, d } = wall;
  const { lo, hi, head } = cut;
  const width = hi - lo,
    centre = (hi + lo) / 2;
  const parent = wall.id + ".door";
  const contemporary = Math.max(p.modern, p.scifi, p.industrial);
  const frame: Finish = contemporary > 0.45 ? "dark" : "beam";
  d.group(parent, "ExteriorDoor", wall.at(centre, head / 2, 0), wall.id);
  // Jamb outside the cut: preserve the full width even at the one-metre lower limit.
  // A 300 mm deep jamb spans the wall and projects 60 mm beyond applied siding.
  for (const dir of [-1, 1]) {
    wall.panel(
      parent,
      "frame",
      "DoorFrame",
      frame,
      [dir < 0 ? lo - 0.05 : hi + 0.05, head / 2, -0.09],
      [0.1, head, 0.3],
    );
  }
  wall.panel(
    parent,
    "frame",
    "DoorFrame",
    frame,
    [centre, head + 0.055, -0.09],
    [width + 0.2, 0.11, 0.3],
  );
  // Folding 180 degrees about the right jamb reflects u into 2*hi-u. The open leaf sits
  // beyond the proudest applied trim and the handle remains on its exposed face.
  const open = p.interior && !d.interactive;
  const u = open ? 2 * hi - centre : centre;
  const n = open ? 0.16 : -0.065;
  const leaf = parent + ".leaf";
  const start = d.shapes.length;
  const hinge = wall.at(hi, 0, 0.0475);
  const publish = () => {
    if (!d.interactive) return;
    const parts = new Set(
      d.shapes
        .slice(start)
        .filter((s) => s.type !== "DoorHinge")
        .map((s) => s.id),
    );
    bookGate(d, [parent], "Front entrance door", Number(p.interior), [
      { pivot: hinge, radians: Math.PI, from: start, parts },
    ]);
  };

  wall.panel(
    parent,
    "leaf",
    "DoorLeaf",
    p.abandonment > 0.78 ? "worn" : contemporary > 0.5 ? "dark" : "wood",
    [u, head / 2, n],
    [width, head, 0.07],
    true,
  );
  // The hardware is still placed on a distinct owner even if it shares a metal appearance.
  if (d.level === 2) {
    publish();
    return;
  }
  const handle = u + (open ? 1 : -1) * (width / 2 - 0.105);
  const length = 0.13 + 0.55 * contemporary;
  wall.panel(
    leaf,
    "handle",
    "DoorHandle",
    "metal",
    [handle, 1.02, n + 0.077],
    [0.039, length, 0.084],
  );
  if (d.level === 1) {
    publish();
    return;
  }
  for (const upper of [false, true]) {
    wall.panel(
      leaf,
      upper ? "upper" : "lower",
      "DoorHinge",
      "metal",
      [hi, upper ? head - 0.22 : 0.22, d.interactive ? 0.0475 : open ? 0.096 : n + 0.039],
      [0.06, 0.15, d.interactive || open ? 0.112 : 0.043],
    );
  }
  // Rail-and-stile relief on traditional doors, narrow recessed-looking horizontals on
  // contemporary doors. Use a single stock length divided evenly between panel gaps.
  const rows = Math.round(2 + 4 * contemporary);
  const step = (head - 0.22) / rows;
  for (let i = 0; i < rows; i++) {
    wall.panel(
      leaf,
      "panel" + String(i),
      "DoorPanel",
      contemporary > 0.5 ? "panel" : "beam",
      [u, 0.11 + (i + 0.5) * step, n + 0.045],
      [width - 0.3, step - 0.04, 0.02],
    );
  }
  publish();
}

/**
 * @param wall - Wall-local frame and deterministic feature sampler.
 * @param cut - Free rough opening. All glazing and sash members stay inside.
 * @param index - Horizontal opening index prior to pruning any damaged panes.
 * @param margin - Left and right available pier share for opening shutters, metres.
 * @returns Nothing. Glass and its joinery remain independently addressable on all levels.
 */
export function windowBay(wall: Wall, cut: Opening, index: number, margin: number): void {
  const { p, d } = wall;
  const { lo, hi, sill, head } = cut;
  const width = hi - lo;
  const height = head - sill;
  const u = (lo + hi) / 2;
  const y = (head + sill) / 2;
  const id = wall.id + ".window" + String(index);
  const modern = Math.max(p.modern, p.industrial, p.scifi);
  const frame: Finish = modern > 0.45 ? "dark" : p.russian > 0.38 ? "trim" : "beam";
  // Recess the frame to leave 40 mm of visible exterior reveal. The applied sill and
  // jamb casing bridge that reveal. 60–90 mm rails distinguish light and heavy joinery.
  const rail = 0.06 + 0.03 * Math.max(p.medieval, p.russian, p.classical);
  const inner = width - 2 * rail;
  const clear = height - 2 * rail;
  d.group(id, "Window", wall.at(u, y, -0.1), wall.id);
  for (const dir of [-1, 1]) {
    wall.panel(
      id,
      "frame",
      "WindowFrame",
      frame,
      [u + (dir * (width - rail)) / 2, y, -0.1],
      [rail, height, 0.12],
    );
    wall.panel(
      id,
      "frame",
      "WindowFrame",
      frame,
      [u, y + (dir * (height - rail)) / 2, -0.1],
      [inner, rail, 0.12],
    );
  }
  // The muntin grid is an optical boundary. Never merge individual lights into a single
  // transparent plate at distance, which would also resurrect a missing pane.
  const lattice = Math.max(p.industrial, p.japanese, p.medieval, p.russian, p.gothic);
  const columns = wall.compact
    ? !wall.highRise && inner > 3.12
      ? 2
      : 1
    : Math.min(4, Math.max(1, Math.round(inner / (0.92 + 0.14 * modern - 0.36 * lattice))));
  const rows = wall.compact
    ? 1
    : 1 +
      Number(lattice > 0.26 || clear > 1.9) +
      Number(Math.max(p.industrial, p.japanese) > 0.62 && clear > 1.35);
  // A 41 mm glazing bar occupies a shared boundary between adjacent pane cells.
  // Add its width once to the span, divide by count, then subtract it in each cell.
  const bar = 0.041;
  const dx = (inner + bar) / columns;
  const dy = (clear + bar) / rows;
  for (let i = 1; i < columns; i++) {
    wall.panel(
      id,
      "mullion" + String(i),
      "Mullion",
      frame,
      [lo + rail + i * dx - bar / 2, y, -0.093],
      [bar, clear, 0.084],
    );
  }
  let bottom = sill + rail;
  for (let j = 0; j < rows; j++) {
    // A Russian transom is higher than mid-height. The final row takes the exact residual.
    const top =
      j === rows - 1
        ? head - rail
        : sill + rail + (j + 1) * dy - bar + (rows === 2 ? 0.14 * p.russian * clear : 0);
    if (j > 0)
      wall.panel(
        id,
        "rail" + String(j),
        "Transom",
        frame,
        [u, bottom - bar / 2, -0.093],
        [inner, bar, 0.088],
      );
    for (let i = 0; i < columns; i++) {
      const x = lo + rail + i * dx;
      const key = "pane" + String(i) + "r" + String(j);
      // Damage is keyed by a physical occurrence, never by RNG call order or view level.
      // The quadratic response preserves most glass during mild weathering.
      if (d.random(id + "." + key) >= 0.48 * p.abandonment ** 2) {
        wall.panel(
          id,
          key,
          "WindowPane",
          "glass",
          [x + (dx - bar) / 2, (bottom + top) / 2, -0.1],
          [dx - bar, top - bottom, 0.012],
          true,
        );
      }
      if (!wall.highRise && j === rows - 1 && p.gothic * p.ornament > 0.13 && d.level < 2) {
        // Each lancet springs on the edges of one upper light. Increasing Gothic influence
        // lifts its apex without crossing the frame or relying on a painted triangle.
        const rise = Math.min((top - bottom) * 0.84, (dx - bar) * (0.27 + 0.45 * p.gothic));
        for (const dir of [-1, 1]) {
          wall.diagonal(
            id,
            "lancet",
            "Tracery",
            frame,
            [dir < 0 ? x : x + dx - bar, top - rise, -0.061],
            [x + (dx - bar) / 2, top, -0.061],
            0.035,
          );
        }
      }
    }
    bottom = top + bar;
  }
  if (d.level === 2 || wall.highRise) return;
  trim(wall, cut, id, margin);
}

/**
 * @param wall - Owner and material controls.
 * @param cut - Exact jamb, sill and head stations.
 * @param id - Glazed assembly key.
 * @param margin - Available width on each flank, already shared with the neighbour.
 * @returns Nothing. Joinery is layered outside the structural wall in order of projection.
 */
function trim(wall: Wall, cut: Opening, id: string, margin: number): void {
  const { p, d } = wall;
  const { lo, hi, sill, head } = cut;
  const width = hi - lo;
  const height = head - sill;
  const u = (lo + hi) / 2;
  const y = (head + sill) / 2;
  const historical = Math.max(p.russian, p.classical, p.mediterranean, p.gothic);
  const casing: Finish = historical > 0.3 ? "trim" : p.modern > 0.3 ? "dark" : "beam";
  // A drip sill projects 15 cm and extends at least a hand's breadth beyond each jamb.
  wall.panel(
    id,
    "sill",
    "WindowSill",
    casing,
    [u, sill - 0.042, 0.039],
    [width + 0.28, 0.084, 0.222],
  );
  // Box shutters and screen panels may be set back against the facade. Limit the width
  // before adding the offset, leaving 140 mm beyond the reveal for decorative moulding.
  const shutter = Math.max(p.shutters, 0.72 * p.mediterranean);
  const w = Math.min(margin - 0.14, width / 2);
  if (w > 0.15 && d.random(id + ".shutters") < shutter) {
    for (const dir of [-1, 1]) {
      const x = u + dir * (width / 2 + 0.14 + w / 2);
      const key = dir < 0 ? "leftShutter" : "rightShutter";
      wall.panel(id, key, "Shutter", "accent", [x, y, 0.11], [w, height, 0.05]);
      if (!d.level && !wall.compact) {
        // Narrow rails read as louvres in raking light. They are subordinate relief on
        // one operable panel, never independent solid obstacles or scene objects.
        const count = Math.round(2 + 4 * p.ornament);
        for (let i = 0; i < count; i++) {
          wall.panel(
            id,
            key,
            "Shutter",
            "accent",
            [x, sill + ((i + 0.5) * height) / count, 0.146],
            [w - 0.046, 0.052, 0.023],
          );
        }
      }
    }
  }
  // Weather damage can coexist with intact glass, as in covered openings. Retain boards
  // at medium distance and vary their slope without penetrating the neighbouring reveal.
  if (d.random(id + ".repair") < 0.58 * p.abandonment) {
    for (const dir of [-1, 1]) {
      wall.diagonal(
        id,
        dir < 0 ? "boardA" : "boardB",
        "BoardedWindow",
        "worn",
        [lo - 0.07, y - dir * height * 0.24, dir < 0 ? 0.06 : 0.18],
        [hi + 0.07, y + dir * height * 0.24, dir < 0 ? 0.06 : 0.18],
        0.12,
      );
    }
  }
  // Preserve close-up street trim even on blocks with simplified upper storeys.
  if (d.level > 0 || (wall.compact && (wall.side !== "front" || wall.floor > 0))) return;
  const relief = p.ornament * historical;
  if (relief > 0.08 || p.alpine > 0.35) {
    // Outer casings return behind the outside surface so they meet both wall and frame.
    const jamb = 0.062 + 0.055 * relief;
    for (const dir of [-1, 1]) {
      wall.panel(
        id,
        "casing",
        "WindowCasing",
        casing,
        [u + (dir * (width + jamb)) / 2, y, 0.018],
        [jamb, height, 0.124],
      );
    }
    wall.panel(
      id,
      "casing",
      "WindowCasing",
      casing,
      [u, head + 0.046, 0.018],
      [width + jamb * 2, 0.092, 0.124],
    );
  }
  // Reserve the top tie before allowing a stepped crown. Finials stop short of its soffit.
  const space = p.storeyHeight - head - 0.22;
  if (p.ornament * Math.max(p.russian, p.classical) > 0.14 && space > 0.19) {
    wall.panel(
      id,
      "crown",
      "WindowPediment",
      "trim",
      [u, head + 0.125, 0.038],
      [width + 0.34, 0.066, 0.164],
    );
    if (p.russian > 0.2) {
      for (const dir of [-1, 1]) {
        wall.diagonal(
          id,
          "gable",
          "WindowPediment",
          "trim",
          [u + (dir * width) / 2, head + 0.16, 0.07],
          [u, head + Math.min(space - 0.035, 0.16 + 0.18 * p.russian), 0.07],
          0.056,
        );
        wall.panel(
          id,
          "pendant",
          "WindowCasing",
          "trim",
          [u + dir * (width / 2 + 0.055), sill - 0.145, 0.04],
          [0.084, 0.122, 0.078],
        );
      }
    }
  }
  const screen = Math.max(p.scifi, p.modern, p.japanese);
  if (screen * p.ornament > 0.12) {
    // A brise-soleil casts real shadow over the head. The inset strip belongs to the
    // technical lighting circuit only when that influence is present.
    const depth = 0.14 + 0.21 * screen;
    wall.panel(
      id,
      "sunshade",
      "SunFin",
      p.japanese > 0.5 ? "beam" : "dark",
      [u, head + 0.048, depth / 2],
      [width + 0.28, 0.054, depth],
    );
    if (p.scifi > 0.22)
      wall.panel(
        id,
        "strip",
        "SunFin",
        "light",
        [u, head + 0.048, depth + 0.006],
        [width * 0.88, 0.022, 0.012],
      );
  }
}
