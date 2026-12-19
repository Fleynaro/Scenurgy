import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { WindowRoom } from "@scenurgy/asset-sdk";
import type { Shape, Draft, Finish, WindowUse } from "./houses/draft";

/** @param role - Architectural use, not a style or a renderer-side name heuristic.
 * @param substance - Final physical stock, including an explicit cladding override.
 * @param sheet - Whether the builder delegated its regular joints to the material.
 * @returns Presentation only. A lightweight facade shell can carry a whole bond,
 * while a single stone, brick or trimmed reveal gets only the substrate. A
 * weathered remnant with no known substrate keeps its original patina. */
export function facing(
  role: Finish,
  substance: string,
  sheet: boolean,
): Pick<GalleryFinish, "stock"> {
  const courses = sheet && role === "wall";
  switch (substance) {
    case "wood":
      return { stock: "timber" };
    case "brick":
      return { stock: courses ? "brick" : "clay" };
    case "stone":
      return { stock: courses ? "ashlar" : "stone" };
    case "concrete":
      return { stock: courses ? "cast" : "concrete" };
    case "glass":
    case "ceramic":
    case "plaster":
      return { stock: substance };
    case "metal":
      if (courses || role === "panel") return { stock: "panel" };
      return { stock: role === "metal" || role === "rail" ? "metal" : "enamel" };
    default:
      return {};
  }
}

// Only this shared projection translates architectural uses into the compact
// transport codes. Neither gallery labels nor material names decide occupancy.
const roomCodes = {
  residential: 1,
  office: 2,
  retail: 3,
  service: 4,
  hotel: 5,
  civic: 6,
  sacred: 7,
  landing: 8,
  dining: 9,
  counter: 10,
  "residential-private": 11,
} as const satisfies Record<WindowUse, WindowRoom>;

/** A single occupancy or a zoning rule in the builder's local coordinates. */
export type WindowProgram = WindowUse | ((pane: Shape) => WindowUse);

/** @param d - Authoritative wall assembly and seed for this occurrence.
 * @param modeled - Do not put fictitious rooms in cutaways or destructible views.
 * @param program - Occupancy behind an ordinary opening without a local override.
 * @returns A local resolver assigning appearance metadata to real panes, never room entities.
 *
 * +Z is the exterior in each wall chart, including non-axial elevations.
 * Both the last face of the jambed prism and the cheaper skin quad are
 * emitted in that convention by houses/mesh. Door glass, balcony railings,
 * translucent roofs, bay returns and unglazed holes are not exterior panes. */
export function apertures(d: Draft, modeled: boolean, program: WindowProgram) {
  // Random appearance and identity have different requirements. Two
  // storeys can legitimately roll the same blinds; they must never share a
  // projection rectangle just because their 24-bit hashes collide. Keep a
  // reverse table local to this deterministic build, not the renderer.
  const keys = new Map<string, { windowOpening: number; windowRoom: WindowRoom }>();
  const used = new Set<number>();
  let spare = 0;
  return (s: Shape) => {
    if (
      modeled ||
      s.type !== "WindowPane" ||
      s.finish !== "glass" ||
      s.options.rotateX ||
      s.options.rotateZ ||
      (!s.points && s.size[0] <= s.size[2]) ||
      (s.points && s.points.length !== 4)
    )
      return {};
    const parent = s.options.parent;
    const owner = parent ? d.groups.get(parent) : undefined;
    const assembly = owner?.type;
    // Annexes have a physically open volume, even on an otherwise sealed shell.
    if (assembly === "Studio" || assembly === "WinterGarden" || assembly === "ExteriorDoor")
      return {};
    // Compact single-pane shells sometimes use one wall as owner. In that
    // case, keep the separate window identities instead of joining a facade.
    const key = parent && (assembly === "Window" || assembly === "ShopWindow") ? parent : s.id;
    const chart = keys.get(key);
    if (chart) return chart;
    let windowOpening = 1 + Math.floor(d.random("opening:" + key) * 0xffffff);
    // Rare overflow only. The odd increment visits every 24-bit code
    // exactly once, so even many collisions cost linear total work.
    while (used.has(windowOpening)) {
      spare = (spare + 0x9e3779) & 0xffffff;
      if (!spare) throw Error("Facade opening key budget exhausted.");
      windowOpening = spare;
    }
    // Resolve once per opening, not per light: even transoms and panes
    // at different heights must agree on both the room and its crop.
    const use =
      owner?.windowUse ??
      (assembly === "ShopWindow" ? "retail" : typeof program === "function" ? program(s) : program);
    const opening = { windowOpening, windowRoom: roomCodes[use] };
    keys.set(key, opening);
    used.add(windowOpening);
    return opening;
  };
}
