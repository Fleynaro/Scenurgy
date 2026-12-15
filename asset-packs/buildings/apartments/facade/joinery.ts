import { legend, tenantName } from "../../commercial/facade/lettering";
import { groundUse, room } from "../../courses";
import { bookGate } from "../../houses/gallery-motion";
import type { Finish } from "../../houses/draft";
import type { Cut, Wall } from "./wall";

/** @param wall - Frame of the wall containing the entrance.
 * @param cut - Exact public clearance. Both door leaves fold back flat onto the
 * reserved exterior pier faces to keep the entire throat free when the plan is open. */
export function entrance(wall: Wall, cut: Cut): void {
  const { d, p, edge } = wall;
  const { u, width, head } = cut;
  const lobby = edge.id + ".entry";
  const id = cut.lease === "street" ? edge.id + ".shop" : lobby;
  const guest = p.guestFloors > 0 && p.floors > 1 && cut.lease !== "street";
  const tech = Math.max(p.modern, p.scifi, p.industrial, p.constructivism);
  const frame: Finish = tech > 0.4 ? "metal" : "beam";
  d.group(id, "ExteriorDoor", wall.at(u, head / 2, 0), edge.id);
  const half = width / 2;
  const opened = p.interior && !d.interactive;
  const moving: Parameters<typeof bookGate>[4][number][] = [];
  // 120 mm jambs stand entirely outside the clearance. Their outside faces also
  // provide the stop plane for the opened leaves, which are 60 mm thick.
  for (const sign of [-1, 1]) {
    const jamb = u + sign * half;
    wall.box(
      id,
      "frame",
      "DoorFrame",
      frame,
      [jamb + sign * 0.06, head / 2, 0.05],
      [0.12, head, 0.1],
    );
    const key = sign < 0 ? "left" : "right";
    const x = jamb + (sign * (opened ? 1 : -1) * half) / 2;
    const n = d.interactive ? 0.045 : opened ? 0.13 : -p.wallThickness / 2;
    const leaf = id + "." + key;
    const start = d.shapes.length;
    const record = () => {
      if (!d.interactive) return;
      const parts = new Set(
        d.shapes
          .slice(start)
          .filter((s) => s.type !== "DoorHinge")
          .map((s) => s.id),
      );
      moving.push({ from: start, parts, pivot: wall.at(jamb, 0, 0.09), radians: sign * Math.PI });
    };
    wall.box(
      id,
      key,
      "DoorLeaf",
      p.abandonment > 0.75 ? "worn" : tech > 0.42 ? "panel" : "wood",
      [x, head / 2, n],
      [half, head, 0.06],
      true,
    );
    if (p.groundUse !== "auto") {
      // A private apartment entry needs to read as a pair of doors too.
      // Attach the centre stile to the leaf so a released door never leaves
      // floating trim. The seam faces the observer in the closed pose.
      wall.box(
        leaf,
        "stile",
        "DoorPanel",
        "trim",
        [x + sign * (opened ? 1 : -1) * (half / 2 - 0.022), head / 2, n + 0.038],
        [0.042, head, 0.016],
      );
    } else if (d.level === 2) {
      record();
      continue;
    }
    // Place the handle at the meeting stile, never at the hinges.
    wall.box(
      leaf,
      "handle",
      "DoorHandle",
      "metal",
      [x + sign * (opened ? 1 : -1) * (half / 2 - 0.08), 1.04, n + 0.07],
      [0.04, 0.22 + tech * 0.52, 0.08],
    );
    if (d.level !== 0) {
      record();
      continue;
    }
    for (const top of [false, true]) {
      const suffix = top ? "upper" : "lower";
      wall.box(
        leaf,
        suffix,
        "DoorHinge",
        "metal",
        [jamb + sign * 0.02, top ? head - 0.25 : 0.25, n + 0.035],
        [0.04, 0.14, 0.04],
      );
      wall.box(
        leaf,
        suffix + "Panel",
        "DoorPanel",
        tech > 0.4 ? "dark" : "beam",
        [x, top ? head * 0.71 : head * 0.26, n + 0.042],
        [half - 0.21, head * 0.4, 0.024],
      );
    }
    record();
  }
  bookGate(
    d,
    [id],
    guest
      ? "Guest entrance"
      : p.groundUse === "hospitality" || p.groundUse === "retail"
        ? "Street tenant entrance"
        : "Residential lobby entrance",
    Number(p.interior),
    moving,
  );
  wall.box(id, "frame", "DoorFrame", frame, [u, head + 0.06, 0.05], [width + 0.24, 0.12, 0.1]);
  // Under a 2.8 m storey, the projecting hood clears the lintel, leaving 50 mm
  // below the next 220 mm deck. Make its reveal visible even from a long street view.
  const depth = 0.78 + p.frameDepth * 0.64;
  wall.box(
    id,
    "hood",
    "EntranceCanopy",
    tech > 0.4 ? "panel" : "stone",
    [u, head + 0.2, depth / 2],
    [width + 0.95, 0.16, depth],
  );
  const business = tenantName(p.groundUse, d.random(lobby + ".occupant"));
  // The street tenant keeps its original identity even when its entrance
  // shifts to a dedicated bay. A narrow undivided lobby uses one fascia.
  const tenant = guest ? (cut.lease || !business ? "SUITES" : business) : business;
  if (tenant && p.abandonment < 0.8) {
    // Use the hood's own fascia rather than a post on the public path. Keep
    // the sign above the open door and below the next deck, even at 2.8 m.
    const y = head + 0.225;
    const h = Math.min(0.46, 2 * (wall.height - y - 0.02), 2 * (y - head - 0.04));
    const plate = id + ".sign";
    const span = width + 0.92;
    d.box(plate, "Sign", "panel", wall.at(u, y, depth + 0.033), [span, h, 0.066], {
      parent: id,
      rotateY: wall.yaw,
    });
    legend(
      wall,
      plate,
      tenant,
      u,
      y,
      depth + 0.066,
      span,
      h,
      p.lighting > 0 && d.random(id + ".lamp") >= p.abandonment,
    );
  }
  if (d.level < 2) {
    if (!tenant || p.abandonment >= 0.8)
      wall.box(
        id,
        "lip",
        "EntranceCanopy",
        "accent",
        [u, head + 0.2, depth + 0.025],
        [width + 0.98, 0.075, 0.05],
      );
    if (p.lighting > 0 && d.random(id + ".lamp") >= p.abandonment) {
      wall.box(
        id,
        "lamp",
        "EntranceLamp",
        "light",
        [u, head + 0.101, depth * 0.78],
        [width * 0.72, 0.038, 0.13],
      );
    }
  }
}

/** @param wall - Host elevation.
 * @param cut - Clear rectangle of the glazed unit.
 * @param k - Stable column ordinal.
 * @param offset - Optional glazing plane beyond the wall for projected bays.
 * @param owner - Optional bay or balcony assembly owning the window.
 * One sheet of glass can be divided by applied muntins. The sheet and frame have
 * separate material slots, including when the frame is a continuous curtain extrusion. */
export function windowUnit(wall: Wall, cut: Cut, k: string, offset?: number, owner?: string): void {
  const { p, d, edge, tier } = wall;
  const { u, sill, head, width } = cut;
  const h = head - sill,
    y = (sill + head) / 2;
  const id = edge.id + ".w" + k;
  // On the exterior-only Far skin, close the cut exactly on the wall plane.
  // Half the 24 mm glass thickness places the outward surface at n = 0.
  const n = offset ?? (wall.skin ? -0.012 : -p.wallThickness * (0.15 + 0.55 * p.frameDepth));
  const historical = Math.max(p.medieval, p.alpine, p.russian, p.japanese, p.pagoda);
  const frame: Finish =
    historical > 0.5 ? "beam" : Math.max(p.modern, p.industrial, p.scifi) > 0.4 ? "dark" : "trim";
  const use =
    edge.floor === 0 ? groundUse(p.groundUse, edge.entrance !== undefined, "private") : "auto";
  // Guest rooms begin one full floor above the public threshold. Do not
  // turn a dining window or an unassigned upper floor into a bedroom.
  const guest = edge.floor > 0 && edge.floor <= p.guestFloors;
  d.group(id, "Window", wall.at(u, y, n), owner ?? edge.id, guest ? "hotel" : room(use));
  // The shallow fascia and its lower rail stay inside the existing canopy
  // envelope. No decks, door swing or extra occupancy on the sidewalk.
  const display = use === "retail" || use === "hospitality";
  if (display) {
    const rise = Math.min(0.27, wall.height - head + 0.09);
    wall.box(
      id,
      "fascia",
      "CladdingCourse",
      use === "retail" ? "panel" : "trim",
      [u, wall.height - rise / 2, 0.063],
      [width, rise, 0.125],
    );
    wall.box(id, "lip", "Canopy", "accent", [u, wall.height - rise, 0.21], [width, 0.052, 0.42]);
  }
  // Beyond a threshold of neglect, some lights disappear entirely. Board only a
  // subset of these holes. Use independent keys to keep unrelated samples stable.
  const missing = d.random(id + ".lost") < 0.5 * p.abandonment * p.abandonment;
  if (!missing) wall.box(id, "pane", "WindowPane", "glass", [u, y, n], [width, h, 0.024], true);
  else if (d.random(id + ".repair") < 0.72) {
    for (const sign of [-1, 1]) {
      wall.beam(
        id,
        "boards",
        "BoardedWindow",
        "worn",
        [u - width / 2 - 0.04, y - sign * h * 0.3, (offset ?? 0) + 0.03 + sign * 0.014],
        [u + width / 2 + 0.04, y + sign * h * 0.3, (offset ?? 0) + 0.03 + sign * 0.014],
        0.19,
        0.028,
      );
    }
  }
  // The edges of the 50–85 mm profile stand proud of both faces of a 24 mm unit.
  // Keep a complete joinery outline at street distance. Thin interior rails recede first.
  const f = 0.05 + 0.035 * p.frameDepth,
    depth = 0.07 + 0.045 * p.frameDepth;
  if (d.level < 2 || display) {
    for (const s of [-1, 1]) {
      wall.box(id, "frame", "WindowFrame", frame, [u + (s * (width - f)) / 2, y, n], [f, h, depth]);
      wall.box(
        id,
        "frame",
        "WindowFrame",
        frame,
        [u, y + (s * (h - f)) / 2, n],
        [width - 2 * f, f, depth],
      );
    }
  }
  // Repeated broad lights on towers retain the cadence of normal rooms even when
  // apertures have been merged. Limit thin secondary muntins to the near level.
  const pitch = (2.05 - 1.3 * p.mullions) * (1 - 0.25 * p.industrial);
  const bays =
    tier === 3
      ? cut.repeats
      : tier === 2
        ? Math.max(1, Math.round(width / (4.65 - 2.3 * p.rhythm)))
        : 1;
  // Each internal dividing post consumes two half-piers. The limit keeps a true
  // light even if this pane was shortened for a balcony passage or a splayed bay.
  const pier = tier === 3 ? Math.min(2 * cut.margin, (0.7 * width) / bays) : 0;
  const module = (width + pier) / bays;
  const perBay = Math.max(1, Math.round(width / (bays * pitch)));
  const lights = bays * perBay;
  for (let i = 1; i < lights; i++) {
    // Every room boundary gets a deeper blade that remains visible even at a distance.
    // Intermediate dividers have no collision and can thin out before these main ribs.
    const main = i % perBay === 0;
    if (!main && !display && (d.level === 2 || (d.level === 1 && i % 2))) continue;
    const w = main ? Math.max(pier, f * (2.2 + 1.4 * p.brutalism)) : f * 0.76;
    const bay = Math.floor(i / perBay),
      t = (i % perBay) / perBay;
    const station = u - width / 2 + bay * module + (main ? -pier / 2 : t * (module - pier));
    const rib = main ? 0.08 + 0.26 * p.fins : 0;
    wall.box(
      id,
      tier ? "frame" : "bar" + String(i),
      tier ? "WindowFrame" : "Mullion",
      main && pier > 0.26 ? "wall" : frame,
      [station, y, n + rib / 2],
      [w, main ? h : h - 2 * f, depth + rib],
    );
  }
  if (display || (d.level === 0 && Math.max(p.mullions, p.industrial, p.japanese) > 0.32)) {
    wall.box(
      id,
      tier ? "frame" : "rail",
      tier ? "WindowFrame" : "Transom",
      frame,
      [u, sill + h * 0.71, n],
      [width - 2 * f, 0.7 * f, depth + 0.006],
    );
  }
  if (d.level < 2 && tier < 2 && !owner) {
    const projection = 0.09 + 0.16 * p.frameDepth;
    wall.box(
      id,
      "sill",
      "WindowSill",
      p.classical > 0.4 ? "stone" : "trim",
      [u, sill - 0.032, projection / 2],
      [width + Math.min(0.21, cut.margin), 0.064, projection],
    );
  }
}
