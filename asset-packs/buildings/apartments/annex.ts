import type { Draft, V } from "../houses/draft";
import type { Apartment } from "./parameters";

/** The catalog merges these with common housing types before registering an edition. */
export const annexTypes = [
  "Studio",
  "WinterGarden",
  "Arcade",
  "WingSlab",
  "RoofDeck",
  "RoofGlazing",
  "Joist",
  "Fascia",
  "Column",
  "ColumnBase",
  "Arch",
  "WindowPane",
  "WindowFrame",
  "ExteriorWall",
  "WallPier",
  "ExteriorDoor",
  "DoorFrame",
  "DoorLeaf",
  "DoorHandle",
  "EntranceLamp",
] as const;

/** Reserved strip immediately west of the host section, in site metres. */
interface Strip {
  /** Maximum X of this addition, usually the blank host wall. */ readonly minX: number;
  /** A rotated or curved host may leave a gap. Close that flank explicitly. */
  readonly detached?: boolean;
  /** Street limit along +Z. */ readonly front: number;
  /** Rear limit, strictly below front. */ readonly back: number;
  /** Crown elevation above grade, one to three storeys. */ readonly height: number;
}

/** @param d - Requested representation, with the main building as root.
 * @param p - Admitted span, door and material inputs.
 * @param bounds - Reserved strip with a level walking plane at grade Y=0.
 * Append a single clear-height annex. All three uses share the deck, post
 * stations and ceiling. The street entrance remains open at every LOD and
 * the host wall is never pierced or duplicated by the extension. */
export function addition(d: Draft, p: Apartment, bounds: Strip): void {
  if (p.annex === "none") return;
  const open = p.annex === "arcade",
    garden = p.annex === "wintergarden";
  const w = p.annexSpan,
    x = bounds.minX - w / 2,
    outer = bounds.minX - w;
  const depth = bounds.front - bounds.back,
    z = (bounds.front + bounds.back) / 2;
  // The 200 mm roof zone contains both rafters and glass. At minimum height
  // it leaves 2.6 m clear, including a 350 mm transom above the 2.25 m entrance.
  const ceiling = bounds.height - 0.2;
  const parent = "annex",
    structure = { parent, solid: true };
  d.group(parent, open ? "Arcade" : garden ? "WinterGarden" : "Studio", [x, 0, z], "building");
  // Match the host's 220 mm floor slab. Keep walking surfaces flush with grade.
  d.box("annex.base", "WingSlab", "stone", [x, -0.11, z], [w, 0.22, depth], structure);
  const skin = garden ? 0.04 : 0.2;
  d.box(
    "annex.roof",
    garden ? "RoofGlazing" : "RoofDeck",
    garden ? "glass" : "roof",
    [x, bounds.height - skin / 2, z],
    [w, skin, depth],
    structure,
  );

  // Keep 160 mm at each end for a square column and its projecting plinth.
  // Open walks have broad spans. Glazed screens use narrower, room-sized bays.
  const bays = Math.ceil((depth - 0.32) / (open ? 3.4 : 2.5)),
    step = (depth - 0.32) / bays;
  const postX = outer + 0.16,
    gauge = open ? 0.23 : 0.12;
  // On a detached annex a new wall supports the east end of every joist.
  // Keep the full 120 mm lining INSIDE the reserved envelope. On a garden
  // it extends 160 mm higher to meet the underside of the glazing.
  const lining = bounds.detached ? 0.12 : 0;
  const end = bounds.minX - lining;
  if (lining) {
    const h = bounds.height - skin;
    d.box(
      "annex.flank",
      "ExteriorWall",
      "wall",
      [end + lining / 2, h / 2, z],
      [lining, h, depth - 0.2],
      structure,
    );
  }
  for (let i = 0; i <= bays; i++) {
    const id = "annex.post" + String(i),
      at = bounds.back + 0.16 + i * step;
    d.box(
      id,
      "Column",
      open ? "stone" : "panel",
      [postX, ceiling / 2, at],
      [gauge, ceiling, gauge],
      structure,
    );
    if (d.level === 0) {
      // The cap and foot are shallow collars on the column itself.
      for (const y of [0.1, ceiling - 0.1])
        d.box(
          id + (y < 1 ? ".foot" : ".cap"),
          y < 1 ? "ColumnBase" : "Fascia",
          "trim",
          [postX, y, at],
          [gauge + 0.07, 0.2, gauge + 0.07],
          { parent: id },
        );
    }
    if (garden || d.level < 2) {
      // A glazed roof needs visible supports at every level. The opaque
      // variation keeps a few shallow ceiling joists at street distance.
      // Stop 100 mm short of the outside edge, inside the fascia line.
      const y = garden ? ceiling + 0.08 : ceiling - 0.08;
      d.box(
        id + ".joist",
        "Joist",
        garden ? "panel" : "beam",
        [x + (0.1 - lining) / 2, y, at],
        [w - 0.1 - lining, 0.16, 0.11],
        {
          parent,
        },
      );
    }
    if (i === bays) continue;
    const key = "annex.bay" + String(i);
    if (open) {
      // Connect two spring points with a shallow half ellipse in the YZ
      // plane. At grade the 2.6 m minimum soffit limits rise to 300 mm.
      // Fewer chords preserve the same endpoints, apex and semantic owner.
      const rise = Math.min(ceiling - 2.3, step * 0.34),
        segments = [8, 4, 2][d.level] ?? 2;
      /** @param j - Ordinal along the arch.
       * @returns Centre of a 140 mm stone rib, recessed inside the roof edge. */
      const station = (j: number): V => {
        const angle = (Math.PI * j) / segments;
        return [
          postX,
          ceiling - 0.07 - rise * (1 - Math.sin(angle)),
          at + (step * (1 - Math.cos(angle))) / 2,
        ];
      };
      for (let j = 0; j < segments; j++)
        d.beam(key + ".arch", "Arch", "stone", station(j), station(j + 1), 0.14, 0.17, { parent });
    } else {
      // Each pane spans only its own opening. Studio benches fit against a
      // 900 mm masonry sill. The conservatory uses a low 130 mm kerb.
      const sill = garden ? 0.13 : 0.9,
        cz = at + step / 2;
      d.box(
        key + ".base",
        "WallPier",
        garden ? "panel" : "wall",
        [postX, sill / 2, cz],
        [gauge, sill, step - gauge],
        structure,
      );
      if (d.random(key + ".loss") >= 0.5 * p.abandonment ** 2)
        d.box(
          key + ".pane",
          "WindowPane",
          "glass",
          [postX, (ceiling + sill) / 2, cz],
          [0.026, ceiling - sill, step - gauge],
          structure,
        );
      if (d.level < 2) {
        // The mid rail also crosses a missing pane. Its continued presence
        // records the surviving frame independently of the glazing.
        d.box(
          key + ".frame",
          "WindowFrame",
          "trim",
          [postX, sill + (ceiling - sill) * 0.7, cz],
          [0.078, 0.06, step - gauge],
          { parent },
        );
      }
    }
  }
  // Glazed sides need perimeter closure below the raised glass sheet.
  // Place the opaque alternative below its roof edge to avoid coplanar faces.
  if (garden || d.level < 2) {
    const fascia = garden ? ceiling + 0.08 : ceiling - 0.08;
    for (const s of [-1, 1]) {
      const cz = z + s * (depth / 2 - 0.04);
      d.box(
        "annex.edge" + (s > 0 ? "Front" : "Rear"),
        "Fascia",
        "accent",
        [x, fascia, cz],
        [w, 0.16, 0.08],
        { parent },
      );
    }
    d.box("annex.eave", "Fascia", "trim", [outer + 0.04, fascia, z], [0.08, 0.16, depth - 0.16], {
      parent,
    });
  }
  if (open) return;

  // Close the side returns up to the first and last columns. Centre the
  // front wall on those columns, with 60 mm either side of the centreline.
  const front = bounds.front - 0.16,
    back = bounds.back + 0.16;
  const start = postX + gauge / 2,
    length = end - start;
  d.box(
    "annex.rear",
    garden ? "WindowPane" : "ExteriorWall",
    garden ? "glass" : "wall",
    [start + length / 2, ceiling / 2, back],
    [length, ceiling, garden ? 0.026 : gauge],
    structure,
  );
  const entry = "annex.entry",
    half = p.doorWidth / 2,
    h = 2.25;
  d.group(entry, "ExteriorDoor", [x, h / 2, front], parent);
  // Park both leaves inside the room, parallel to its lateral walls. Their
  // inner faces touch the jamb planes so the full requested width stays clear.
  for (const sign of [-1, 1]) {
    const key = entry + (sign < 0 ? ".left" : ".right");
    const jamb = x + sign * (half + 0.05);
    d.box(key + ".jamb", "DoorFrame", "trim", [jamb, ceiling / 2, front], [0.1, ceiling, gauge], {
      parent: entry,
      solid: true,
    });
    const edge = sign < 0 ? start : end,
      face = jamb + sign * 0.05;
    const span = Math.abs(edge - face);
    // Even with a 4 m span and 1.85 m door the smaller sidelight is 755 mm wide.
    d.box(
      key + ".pane",
      "WindowPane",
      "glass",
      [(edge + face) / 2, ceiling / 2, front],
      [span, ceiling, 0.026],
      { parent: entry, solid: true },
    );
    d.box(
      key,
      "DoorLeaf",
      garden ? "glass" : "wood",
      [x + sign * (half + 0.035), h / 2, front - 0.06 - half / 2],
      [0.07, h, half],
      { parent: entry, solid: true },
    );
    if (d.level === 0)
      d.box(
        key + ".pull",
        "DoorHandle",
        "metal",
        [x + sign * (half + 0.105), 1.06, front - half + 0.06],
        [0.07, 0.31, 0.045],
        { parent: key },
      );
  }
  d.box(
    entry + ".head",
    "DoorFrame",
    "panel",
    [x, (ceiling + h) / 2, front],
    [p.doorWidth, ceiling - h, gauge],
    { parent: entry, solid: true },
  );
  if (d.level === 0 && p.lighting > 0 && d.random(entry + ".lamp") >= p.abandonment)
    d.box(
      entry + ".lamp",
      "EntranceLamp",
      "light",
      [x, (ceiling + h) / 2, front + 0.085],
      [p.doorWidth * 0.78, 0.06, 0.05],
      { parent: entry },
    );
}
