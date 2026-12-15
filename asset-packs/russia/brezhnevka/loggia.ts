import type { Finish } from "@scenurgy/buildings-pack/houses/draft";
import type { Elevation } from "../elevation";
import type { Bay } from "./facade";
import type { Brezhnevka } from "./parameters";

/** @param e - Oriented exterior.
 * @param p - Component dimensions in metres, independent of paint and state.
 * @param b - Wall station after subtracting the inset part of the slab.
 * @param last - No storey above: own a roof slab instead of duplicating one
 * at every joint. This also keeps the uppermost glazing closed at its head.
 * Positive depth always advances from the recessed apartment opening. */
export function loggia(e: Elevation, p: Brezhnevka, b: Bay, last: boolean) {
  const { d } = e,
    { face, u, y } = b,
    h = p.storeyHeight,
    id = b.id + ".loggia",
    depth = p.balconyDepth;
  // Neighbours meet on a party line; two adjacent decks never overlap. The
  // 60 mm half-return per unit gives a 120 mm shared cheek in a row.
  const width = b.w,
    z = face + depth,
    t = p.slab,
    clear = h - t,
    guard = p.guardHeight;
  d.group(id, "Loggia", e.at(u, y, face), b.owner);
  const enclosed = d.random(id + ".glazing") < p.glazing;
  const open = !enclosed && d.random(id + ".open") < p.grilleRate;
  const alternate = d.random(id + ".retrofit") < p.infillRate;
  const skin: Finish = alternate ? (d.random(id + ".skin") < 0.6 ? "panel" : "accent") : "floor";
  const frame: Finish = d.random(id + ".frames") < p.replacement ? "trim" : "wood";
  // A handrail is recessed from the outer edge. A small run-in at the other
  // end seats the landing into the wall. Keep these volumes even at Far.
  const mid = face + depth / 2;
  e.box(id, id + ".deck", "TerraceDeck", "floor", u, y + t / 2, mid - 0.04, width, t, depth + 0.08);
  if (last)
    e.box(
      id,
      id + ".cover",
      "TerraceDeck",
      "floor",
      u,
      y + h + t / 2,
      mid - 0.04,
      width,
      t,
      depth + 0.08,
    );
  const base = y + t,
    front = z - 0.058,
    run = width - 0.12;
  // Side choices are made for the stack, not the floor. They express a
  // continuous cast return versus a light guard on a cantilevered balcony.
  const solid = d.random(b.owner + ".cheek") < p.cheek;
  for (const s of [-1, 1]) {
    const x = u + (s * (width - 0.06)) / 2,
      side = id + (s === 1 ? ".right" : ".left");
    e.box(
      id,
      side,
      "WallPier",
      solid ? "wall" : skin,
      x,
      base + (solid ? clear : guard) / 2,
      mid,
      0.06,
      solid ? clear : guard,
      depth,
    );
    if (!solid && enclosed) {
      e.box(
        id,
        side + ".glass",
        "BalconyGlazing",
        "tile",
        x,
        base + (guard + clear) / 2,
        mid,
        0.012,
        clear - guard,
        depth,
      );
      if (!d.level)
        for (const i of [-1, 0, 1])
          e.box(
            id,
            side + ".bars",
            "WindowFrame",
            frame,
            x,
            base + (guard + clear) / 2,
            mid + (i * (depth - 0.07)) / 2,
            0.05,
            clear - guard,
            0.054,
          );
    }
  }
  if (!open) {
    // A standing seam is construction, not a painted stripe. Replacement
    // metal and painted board guards retain different exposed substrates.
    // An enclosed stack has solid cheeks, a sealed deck and a front
    // screen. Spend the hidden guard faces on the visible upper frame.
    if (enclosed && d.level === 2)
      e.face(id, id + ".guard", "Parapet", skin, u, base + guard / 2, front + 0.0455, run, guard);
    else e.box(id, id + ".guard", "Parapet", skin, u, base + guard / 2, front, run, guard, 0.091);
    if (!d.level && alternate)
      for (let i = 1; i < 7; i++)
        e.box(
          id,
          id + ".folds",
          "PanelFold",
          skin,
          u + run * (i / 7 - 0.5),
          base + guard / 2,
          front + 0.052,
          0.027,
          guard - 0.053,
          0.018,
        );
  } else {
    // Even the distant LOD retains the empty space below the rail.
    const n = d.level === 2 ? 2 : d.level === 1 ? 5 : p.railCount;
    for (let i = 0; i < n; i++)
      e.box(
        id,
        id + ".bars",
        "Baluster",
        "rail",
        u + (run - 0.12) * (i / (n - 1) - 0.5),
        base + guard / 2,
        front,
        0.032,
        guard,
        0.043,
      );
  }
  e.box(id, id + ".rail", "Handrail", "rail", u, base + guard - 0.017, front, run, 0.052, 0.13);
  if (!enclosed) return;
  const head = clear - guard,
    center = base + guard + head / 2;
  // This is a real glass layer in front of a separately addressed window.
  // It must NOT sample a second fictitious interior via the window shader.
  if (d.level === 2)
    e.face(id, id + ".screen", "BalconyGlazing", "tile", u, center, front, run, head);
  else e.box(id, id + ".screen", "BalconyGlazing", "tile", u, center, front, run, head, 0.012);
  const n = Math.max(2, p.lights + (d.random(id + ".joinery") < 0.38 ? -1 : 0));
  // The edge styles are part of the replacement joinery too.
  for (let i = 0; i <= n; i++) {
    const x = u + (run - p.frame) * (i / n - 0.5);
    if (!d.level)
      e.box(
        id,
        id + ".mullions",
        "WindowFrame",
        frame,
        x,
        center,
        front + 0.008,
        p.frame,
        head,
        0.071,
      );
    else
      e.face(id, id + ".mullions", "WindowFrame", frame, x, center, front + 0.016, p.frame, head);
  }
  if (d.level) {
    e.face(id, id + ".header", "Lintel", frame, u, y + h - 0.038, front + 0.0465, run, 0.076);
    if (d.random(id + ".vent") < p.ventilators)
      e.face(id, id + ".fanlight", "WindowFrame", frame, u, y + h - 0.35, front + 0.0405, run, 0.048);
    return;
  }
  e.box(id, id + ".header", "Lintel", frame, u, y + h - 0.038, front, run, 0.076, 0.093);
  if (d.random(id + ".vent") < p.ventilators)
    e.box(id, id + ".fanlight", "WindowFrame", frame, u, y + h - 0.35, front, run, 0.048, 0.081);
}
