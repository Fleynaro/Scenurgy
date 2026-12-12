import { deck } from "../apartments/interior/plan";
import type { Draft } from "../houses/draft";
import { podium, type Tower } from "./massing";

/** Public structure and individual recognisable components of a crossing. */
export const linkTypes = [
  "Skybridge",
  "PodiumHall",
  "LinkDeck",
  "LinkCanopy",
  "LinkGlazing",
  "LinkPost",
  "LinkTruss",
  "LinkLight",
] as const;

/** @param d - Site draft after placing the towers. @param west - Smaller X core.
 * @param east - The next larger X core. @param cut - One-based last visible storey, or zero.
 * @returns Gross additional floor area in square metres for the support inventory.
 * A single span serves a full-depth podium and a high gallery. It spans only
 * the space between outer wall faces. The actual landing holes belong to the
 * adjacent walls, so unloading the interior never changes abutment positions. */
export function connect(d: Draft, west: Tower, east: Tower, cut = 0) {
  const p = west.p,
    h = p.storeyHeight;
  let area = 0;
  for (const i of west.right) {
    if (cut && i >= cut) continue;
    const a = west.rings[i],
      b = east.rings[i];
    if (!a || !b || !east.left.has(i)) throw Error("Unpaired commercial landing");
    const x0 = west.x + Math.max(...a.map(([x]) => x)) + p.wallThickness;
    const x1 = east.x + Math.min(...b.map(([x]) => x)) - p.wallThickness;
    const base = i < podium(p);
    const span = x1 - x0,
      width = base ? p.depth + 2 * p.podiumProjection : p.bridgeWidth;
    const x = (x0 + x1) / 2,
      y = i * h;
    const key = west.id + ".link" + String(i);
    d.group(key, base ? "PodiumHall" : "Skybridge", [x, y, 0], "building");
    area += span * width;
    // The threshold flashing projects 3 mm above the floor finish, avoiding
    // depth fighting where the swept floors overlap the bearing at a setback.
    d.box(
      key + ".slab",
      "LinkDeck",
      base ? "stone" : "panel",
      [x, y - deck / 2, 0],
      [span, deck + 0.006, width],
      { parent: key, solid: true },
    );
    // If the next podium floor owns the same span its deck already closes the
    // ceiling. Never cap the open cutaway. Adjacent skybridges may have different
    // bearing stations, so each keeps its own covered crossing.
    if ((!base || i + 1 >= podium(p)) && cut !== i + 1)
      d.box(key + ".cap", "LinkCanopy", "roof", [x, y + h - deck / 2, 0], [span, deck, width], {
        parent: key,
        solid: true,
      });
    for (const side of [-1, 1]) {
      const z = (side * width) / 2,
        id = key + (side > 0 ? ".front" : ".back");
      // Two continuous safety barriers give the same walker clearance at every
      // LOD. The structural mullions sit outside the glass and never enter a door.
      d.box(
        id,
        "LinkGlazing",
        "glass",
        [x, y + (h - deck) / 2, z - side * 0.04],
        [span, h - deck, 0.08],
        { parent: key, solid: true },
      );
      if (d.level === 2) continue;
      const bays = Math.max(2, Math.ceil(span / (5.5 - 3 * p.bridgeTruss)));
      for (let j = 0; j <= bays; j++) {
        const u = x0 + (span * j) / bays;
        d.box(
          id + ".p" + String(j),
          "LinkPost",
          base ? "trim" : "metal",
          [u, y + (h - deck) / 2, z],
          [0.15, h - deck, 0.2],
          { parent: id },
        );
        if (j === bays || p.bridgeTruss === 0 || d.level === 1) continue;
        const rise = h - deck;
        // Reversing each successive diagonal produces a continuous Warren truss.
        // Keep both nodes in the same exterior plane, clear of the glazing rebate.
        d.beam(
          id + ".d" + String(j),
          "LinkTruss",
          p.technology > 0.55 ? "accent" : "metal",
          [u, y + rise * (j % 2), z + side * 0.1],
          [u + span / bays, y + rise * (1 - (j % 2)), z + side * 0.1],
          0.08 + 0.18 * p.bridgeTruss,
          0.12,
          { parent: id },
        );
      }
      if (p.lighting > 0 && p.abandonment < 1)
        d.box(
          id + ".strip",
          "LinkLight",
          "light",
          [x, y + h - deck, z + side * 0.14],
          [span, 0.04 + 0.08 * p.lighting, 0.06],
          { parent: id },
        );
    }
  }
  return area;
}
