import type { Finish, V } from "../../houses/draft";
import { windowUnit } from "./joinery";
import type { Cut, Wall } from "./wall";

/** Only mutually exclusive uses of a single aperture compete for space. */
type Kind = "flat" | "bay" | "balcony" | "loggia";

/** @param wall - Wall chart including seed and available height.
 * @param rough - Initial window envelope.
 * @param i - Module ordinal within the edge.
 * @returns Physical aperture before cutting the wall. A balcony requires a floor-level
 * opening, while a projecting oriel preserves the original sill and lintel elevations. */
export function aperture(wall: Wall, rough: Cut, i: number): { cut: Cut; kind: Kind } {
  const { d, p, edge } = wall;
  if (rough.door || (p.groundUse !== "auto" && edge.floor === 0))
    return { cut: rough, kind: "flat" };
  // A 0.85 m passage plus at least 300 mm of sidelight must fit. A floor at grade
  // needs no suspended deck. Oriel windows are possible even on the ground floor.
  const access = edge.floor > 0 && rough.width >= 1.15;
  const open = access ? p.balconies : 0,
    enclosed = access ? p.loggias : 0;
  const total = open + enclosed + p.bayWindows;
  // Low-discrepancy spacing in the horizontal direction. The seed controls the phase
  // for each stack. Dropping the floor token keeps equivalent bays above one another.
  const stack = edge.id.replace(/\.f\d+\./, ".");
  const rank = ((d.random(stack + ".line") + 0.61803398875 * i) % 1) * Math.max(1, total);
  if (rank >= total) return { cut: rough, kind: "flat" };
  if (rank < p.bayWindows) return { cut: rough, kind: "bay" };
  return {
    kind: rank < p.bayWindows + enclosed ? "loggia" : "balcony",
    cut: { ...rough, sill: 0, head: Math.max(2.2, rough.head) },
  };
}

/** @param wall - Wall chart.
 * @param cut - Unobstructed opening with an opaque spandrel.
 * @param k - Stable aperture ordinal.
 * Construct a three-sided oriel. Narrowing the outer light splays the return panes.
 * Deck and cap are bounded by the same four stations as the glass, including on bevels. */
function oriel(wall: Wall, cut: Cut, k: string): void {
  const { d, p, edge, tier } = wall;
  const { u, width, sill, head } = cut;
  const id = edge.id + ".bay" + k,
    depth = p.bayDepth;
  const h = head - sill,
    y = (sill + head) / 2;
  d.group(id, "BayWindow", wall.at(u, y, depth / 2), edge.id);
  // Cut the corners at roughly 30 degrees to the wall normal. Limit inset on narrow
  // units so the outer face always keeps at least 64 percent of the original light.
  const upper = width / 2,
    front = upper - Math.min(0.58 * depth, 0.18 * width);
  const stock: Finish = p.industrial > 0.45 || p.modern > 0.45 ? "panel" : "stone";
  const rim = Math.min(0.12, sill, wall.height - head);
  for (const sign of [-1, 1]) {
    const key = sign < 0 ? "left" : "right";
    const inside = u + sign * upper,
      outside = u + sign * front;
    // A thin glass return is a horizontal beam of full window height and 24 mm breadth.
    d.beam(
      id + "." + key,
      "WindowPane",
      "glass",
      wall.at(inside, y, 0),
      wall.at(outside, y, depth),
      h,
      0.024,
      { parent: id, solid: true },
    );
    if (d.level < 2) {
      wall.box(id, "edge", "WindowFrame", "trim", [inside, y, 0], [0.065, h, 0.065]);
      wall.box(id, "edge", "WindowFrame", "trim", [outside, y, depth], [0.078, h, 0.078]);
    }
  }
  for (const s of [-1, 1]) {
    const z = s < 0 ? sill : head;
    const key = s < 0 ? "apron" : "cap";
    // A convex four-point fan closes each exposed soffit and the inside sill. The
    // same winding is legal on both sides because the draft accepts an outward hint.
    for (const side of [0, 1]) {
      const a = z + s * side * rim;
      d.face(
        id + "." + key,
        "BayApron",
        stock,
        [0, s * (side ? 1 : -1), 0],
        [
          wall.at(u - upper, a, 0),
          wall.at(u + upper, a, 0),
          wall.at(u + front, a, depth),
          wall.at(u - front, a, depth),
        ],
        { parent: id },
      );
    }
    const axis = z + (s * rim) / 2;
    wall.box(id, key, "BayApron", stock, [u, axis, depth], [front * 2, rim, 0.06]);
    for (const dir of [-1, 1])
      wall.beam(
        id,
        key,
        "BayApron",
        stock,
        [u + dir * upper, axis, 0],
        [u + dir * front, axis, depth],
        rim,
        0.06,
      );
  }
  if (d.level === 0 && tier < 2 && sill > 0.28) {
    for (const sign of [-1, 1]) {
      const x = u + sign * front * 0.7;
      wall.beam(
        id,
        sign < 0 ? "braceA" : "braceB",
        "Corbel",
        stock,
        [x, 0.08, 0],
        [x, sill - rim, depth * 0.82],
        0.11,
        0.1,
      );
    }
  }
  windowUnit(wall, { ...cut, width: front * 2 }, k, depth, id);
}

/** @param wall - Host wall and visual level.
 * @param cut - Full-height opening.
 * @param k - Aperture ordinal.
 * @param inset - True for a sheltered loggia with full side walls and an overhead return.
 * Park the sliding glass behind the sidelight in an occupied building. The open part
 * of the cut remains empty from the room floor through to the walking deck. */
function balcony(wall: Wall, cut: Cut, k: string, inset: boolean): void {
  const { p, d, edge, tier } = wall;
  const { u, width, head } = cut;
  const id = edge.id + ".deck" + k,
    depth = p.balconyDepth;
  // A 40 mm residual seam avoids coincident faces even when two adjacent decks
  // together occupy nearly all of the available pier. The deck top is exactly Y=0.
  const span = width + 2 * Math.max(0, Math.min(cut.margin - 0.02, 0.51));
  const tall = wall.height - 0.13;
  const enclosed = inset || d.random(id + ".enclosed") < p.balconyGlass;
  d.group(id, inset ? "Loggia" : "Balcony", wall.at(u, 0, depth / 2), edge.id);
  const ledge: Finish = p.alpine > 0.5 ? "wood" : p.brutalism > 0.35 ? "wall" : "stone";
  /** @param key - Location in the module.
   * @param type - Physical member of an assembled deck.
   * @param center - Wall-local centre in metres.
   * @param size - Section width, height, depth in metres.
   * @param solid - Keep separate physical contact boxes also for a single casting.
   * Continuous galleries use one precast cassette. On smaller blocks the deck,
   * cheeks and lid are independently addressed pieces with their own materials. */
  function casting(
    key: string,
    type: "Deck" | "WallPier" | "Canopy",
    center: V,
    size: V,
    solid: boolean,
  ): void {
    if (tier === 3) {
      d.box(id, inset ? "Loggia" : "Balcony", ledge, wall.at(...center), size, {
        parent: edge.id,
        rotateY: wall.yaw,
        solid,
      });
    } else wall.box(id, key, type, type === "WallPier" ? "wall" : ledge, center, size, solid);
  }
  casting("floor", "Deck", [u, -0.08, depth / 2], [span, 0.16, depth], true);
  const throat = p.interior ? Math.min(1.18, width - 0.3) : 0;
  // Door assembly with a single full-height sheet, either closed or stacked clear
  // of a protected access lane. The jambs sit immediately beside the clear width.
  const x = u - width / 2 + throat;
  if (p.interior && tier < 2) {
    wall.box(
      id,
      "jamb",
      "BalconyDoor",
      "trim",
      [u - width / 2 - 0.03, head / 2, -0.04],
      [0.06, head, 0.08],
    );
    wall.box(
      id,
      "jamb",
      "BalconyDoor",
      "trim",
      [u, head + 0.03, -0.04],
      [width + 0.12, 0.06, 0.08],
    );
  }
  windowUnit(
    wall,
    { ...cut, u: x + (width - throat) / 2, width: width - throat },
    k,
    undefined,
    id,
  );
  // Leave room for the two 90 mm loggia cheeks and a 120 mm inset screen. Ordinary
  // balconies use the full projection. Clear guard height is 1.04 m above the floor.
  const front = depth - (inset ? 0.12 : 0.04),
    guard = 1.04;
  const side = inset ? 0.09 : 0.05;
  const material: Finish = p.alpine > 0.5 ? "beam" : "rail";
  const panel: Finish =
    Math.max(p.modern, p.scifi) > 0.48 ? "glass" : p.panel > 0.47 ? "accent" : ledge;
  const bars = !enclosed && tier < 2 && panel !== "glass" && Math.max(p.panel, p.brutalism) < 0.42;
  const railWidth = span - 2 * side;
  if (enclosed) {
    casting("roof", "Canopy", [u, tall + 0.065, depth / 2], [span, 0.13, depth], false);
    wall.box(
      id,
      "screen",
      "BalconyScreen",
      "glass",
      [u, (guard + tall) / 2, front],
      [railWidth, tall - guard, 0.028],
      true,
    );
    if (d.level < 2) {
      // Glazing bars fit a whole number of lights. Denser rails narrow their pitch.
      const count = Math.ceil(railWidth / (1.52 - 0.77 * p.railDensity));
      for (let i = 1; i < count; i++)
        wall.box(
          id,
          "grid",
          "WindowFrame",
          "trim",
          [u + railWidth * (i / count - 0.5), (guard + tall) / 2, front],
          [0.055, tall - guard, 0.075],
        );
    }
  }
  for (const sign of [-1, 1]) {
    const s = u + (sign * (span - side)) / 2;
    const key = sign < 0 ? "near" : "far";
    if (inset) {
      casting(key, "WallPier", [s, tall / 2, depth / 2], [side, tall, depth], true);
    } else {
      // Long balcony rails wrap continuously across both returns.
      wall.box(
        id,
        tier === 3 ? "skirt" : key,
        "Infill",
        panel,
        [s, guard / 2, front / 2],
        [side, guard, front],
        true,
      );
      if (enclosed)
        wall.box(
          id,
          tier === 3 ? "screen" : key + "Pane",
          "BalconyScreen",
          "glass",
          [s, (tall + guard) / 2, front / 2],
          [0.028, tall - guard, front],
        );
      if (d.level < 2)
        wall.box(
          id,
          "cap",
          "Handrail",
          material,
          [s, guard, front / 2],
          [side + 0.024, 0.064, front],
        );
    }
  }
  // Only an open grille needs an independent solid cap. Solid infill owns the guard contact otherwise.
  wall.box(id, "cap", "Handrail", material, [u, guard, front], [railWidth, 0.07, 0.087], bars);
  if (!bars) {
    wall.box(id, "skirt", "Infill", panel, [u, guard / 2, front], [railWidth, guard, 0.05], true);
    if (d.level === 0 && tier === 0 && panel !== "glass") {
      wall.box(
        id,
        "stripe",
        "Infill",
        "trim",
        [u, 0.125, front + 0.028],
        [railWidth, 0.065, 0.012],
      );
    }
    return;
  }
  // The welded grille retains both edges at every level. Thin intermediate pickets
  // disappear in pairs on the medium recipe. The structural cap never changes.
  const divisions = Math.ceil(railWidth / (0.29 - 0.17 * p.railDensity));
  for (let i = 0; i <= divisions; i++) {
    if (i !== 0 && i !== divisions && (d.level === 2 || (d.level === 1 && i % 2))) continue;
    wall.box(
      id,
      "grille",
      "Baluster",
      material,
      [u + railWidth * (i / divisions - 0.5), guard / 2, front],
      [0.034, guard, 0.034],
    );
  }
}

/** @param wall - Host frame.
 * @param cut - Actual hole in the masonry.
 * @param k - Persistent module suffix.
 * @param kind - Realized physical use of the aperture. All levels keep the same use. */
export function fit(wall: Wall, cut: Cut, k: string, kind: Kind): void {
  if (kind === "flat") windowUnit(wall, cut, k);
  else if (kind === "bay") oriel(wall, cut, k);
  else balcony(wall, cut, k, kind === "loggia");
}
