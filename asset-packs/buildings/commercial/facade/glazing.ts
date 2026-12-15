import { groundUse, room } from "../../courses";
import type { Finish } from "../../houses/draft";
import type { Elevation, Opening } from "./wall";

/** @param cut - One free glazed span.
 * @param compact - Whether this span shares one tower frame.
 * @returns Centre-to-centre pitch and opaque width of the primary ribs.
 * An n-module opening has n−1 internal ribs. Adding one more pier to the full
 * aperture recovers n whole pitches. Leave a clear 38 percent at every light. */
export function grid(cut: Opening, compact: boolean) {
  const { width, bays, margin } = cut;
  const modules = compact ? Math.min(bays, 11) : bays;
  const pier = modules > 1 ? Math.min(margin * 2, (width * 0.62) / modules) : 0;
  return { modules, pier, step: (width + pier) / modules };
}

/** @param wall - Elevation with an admitted style.
 * @returns Whether a shaped head supplies the spring bar instead of a
 * rectangular transom. Bridge abutments only accept recessed rectangular units. */
export function arched(wall: Elevation): boolean {
  const { p, edge } = wall;
  const historical = Math.max(
    p.roman,
    p.renaissance,
    p.baroque,
    p.artNouveau,
    p.oriental,
    p.gothic,
  );
  return (
    edge.passage === undefined &&
    (p.windowStyle === "lancet" ||
      p.windowStyle === "arched" ||
      (p.windowStyle === "auto" && historical > 0.55))
  );
}

/** @param wall - Host chart.
 * @param cut - Rough opening, with protected opaque margins on both sides.
 * @param index - Stable ordinal in the complete station sweep.
 * @returns Owning semantic ID for applied features. Continuous glazing is one
 * physical sheet with an applied grid. Broken lights lose their contact as well
 * as their surface. Paint loss never deletes a load-bearing wall. */
export function glazing(wall: Elevation, cut: Opening, index: number): string {
  const { p, d, edge, modular, compact } = wall;
  const { width, u, sill, head, margin } = cut;
  const h = head - sill,
    y = (head + sill) / 2;
  const use =
    edge.floor === 0 ? groundUse(p.groundUse, edge.entrance !== undefined, "service") : "auto";
  const display =
    edge.floor === 0 &&
    p.storefront > 0 &&
    (use === "retail" || use === "hospitality" || use === "auto");
  const id = edge.id + ".w" + String(index);
  // A deeper recess leaves space for external casing. The 24 mm glass and the
  // 62–102 mm frame fit even inside a 180 mm bridge abutment with no projection.
  const n = -p.wallThickness * (0.32 + 0.31 * p.frameDepth);
  const frame: Finish =
    Math.max(p.medieval, p.japanese) > 0.5
      ? "beam"
      : Math.max(p.technology, p.modern, p.highTech, p.scifi, p.industrial) > 0.45
        ? "dark"
        : "trim";
  const f = 0.048 + 0.04 * p.frameDepth;
  const depth = 0.062 + 0.04 * p.frameDepth;
  // A tall facade has a single cast surround, pane and gridded frame per span.
  // The frame itself owns its visual lengths in that case. The pane remains a
  // distinct optical target and its contact is never merged into the opaque wall.
  if (!compact)
    d.group(id, display ? "ShopWindow" : "Window", wall.at(u, y, n), edge.id, room(use));
  const owner = compact ? edge.id : id;
  const prefix = compact ? "w" + String(index) + "." : "";
  const missing = d.random(id + ".break") < 0.58 * p.abandonment ** 2;
  if (!missing) {
    wall.box(owner, prefix + "glass", "WindowPane", "glass", [u, y, n], [width, h, 0.024], true);
  } else if (width <= 4 && edge.passage === undefined && d.random(id + ".boarding") < 0.7) {
    // Weathered repairs are trim, not a new structural barrier. Individual
    // sheets on a wide screen cannot be boarded with a single 80 m plank.
    // Overlap the jambs by 40 mm for fastening, within the 45 mm minimum margin.
    const span = width + 0.08;
    for (const s of [-1, 1])
      wall.beam(
        owner,
        prefix + "boards",
        "BoardedWindow",
        "worn",
        [u - span / 2, sill + h * (0.5 - 0.33 * s), 0.03 + s * 0.015],
        [u + span / 2, sill + h * (0.5 + 0.33 * s), 0.03 + s * 0.015],
        0.17,
        0.03,
      );
  }
  // A 3D perimeter at close range separates glass and the reveals. The lower
  // profiles remain visible under a display window, where the stall board is low.
  const publicDisplay = display && use !== "auto";
  // Keep even the reduced version of each public entry framed: native
  // Far is used for full neighbourhoods including street-level observers.
  const vestibule = use === "lobby" && edge.entrance !== undefined;
  if (d.level < 2 || publicDisplay || vestibule)
    for (const side of [-1, 1]) {
      wall.box(
        owner,
        prefix + "frame",
        "WindowFrame",
        frame,
        [u + (side * (width - f)) / 2, y, n],
        [f, h, depth],
      );
      wall.box(
        owner,
        prefix + "frame",
        "WindowFrame",
        frame,
        [u, y + (side * (h - f)) / 2, n],
        [width - 2 * f, f, depth],
      );
    }
  // A lattice or workshop light has closer bars. Fit whole subdivisions between
  // primary ribs. A 10-rib envelope per large elevation reserves triangle capacity
  // for the roof and sun control on a 120-storey building, even at maximum width.
  const lattice =
    p.windowStyle === "lattice" ||
    (p.windowStyle === "auto" && Math.max(p.japanese, p.oriental) > 0.53);
  const pitch = (2.1 - 1.34 * p.mullions) * (lattice ? 0.53 : 1 - 0.27 * p.industrial);
  const { modules, pier, step } = grid(cut, compact);
  const inserts = Math.max(1, Math.round((step - pier) / pitch));
  const bars = compact ? Math.min(inserts, Math.max(1, Math.floor(12 / modules))) : inserts;
  for (let i = 1; i < modules * bars; i++) {
    // Keep primary ribs and every other secondary extrusion at Medium. Index
    // the full grid so a surviving bar never moves when the others are omitted.
    const primary = i % bars === 0;
    if (!primary && !publicDisplay && (d.level === 2 || (d.level === 1 && i % 2 === 1))) continue;
    const station =
      u -
      width / 2 +
      Math.floor(i / bars) * step +
      (primary ? -pier / 2 : ((i % bars) / bars) * (step - pier));
    const w = primary ? Math.max(pier, f * 1.5) : f * 0.78;
    const relief = primary && edge.passage === undefined ? 0.06 + 0.2 * p.fins : 0;
    wall.box(
      owner,
      modular ? prefix + "frame" : "bar" + String(i),
      modular ? "WindowFrame" : "Mullion",
      primary && pier > 0.26 ? "wall" : frame,
      [station, y, n + relief / 2],
      [w, primary ? h : h - 2 * f, depth + relief],
    );
  }
  if ((d.level === 0 || publicDisplay) && !arched(wall)) {
    const rails = lattice
      ? Math.max(2, Math.round(h / 0.55))
      : Math.max(p.industrial, p.mullions, display ? p.storefront : 0) > 0.32
        ? 1
        : 0;
    for (let j = 1; j <= rails; j++) {
      const t = rails === 1 ? 0.74 : j / (rails + 1);
      wall.box(
        owner,
        modular ? prefix + "frame" : "rail" + String(j),
        modular ? "WindowFrame" : "Transom",
        frame,
        [u, sill + t * h, n],
        [width - 2 * f, 0.7 * f, depth + 0.008],
      );
    }
  }
  if (!compact && d.level < 2 && edge.passage === undefined) {
    const projection = 0.09 + 0.17 * p.frameDepth;
    wall.box(
      owner,
      "sill",
      "WindowSill",
      display ? "panel" : "trim",
      [u, sill - 0.032, projection / 2],
      [width + Math.min(0.2, margin), 0.064, projection],
    );
  }
  return owner;
}
