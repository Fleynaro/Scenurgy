import { bookGate } from "../../houses/gallery-motion";
import type { Finish, V } from "../../houses/draft";
import type { Elevation, Opening } from "./wall";

/** @param wall - Street edge or bridge abutment.
 * @param door - Floor-level hole in the envelope. A bridge terminates flush in its
 * opening. A public entrance has two independently hinged leaves, either both closed
 * on an exterior-only recipe or both turned out through a right angle for access. */
export function entrance(wall: Elevation, door: Opening): void {
  const { d, edge, p } = wall;
  const { u, width, head } = door;
  const id = edge.id + ".entry";
  const modern = Math.max(p.modern, p.technology, p.highTech, p.scifi);
  const frame: Finish = modern > 0.48 ? "metal" : "beam";
  const publicEntry =
    p.groundUse === "hospitality" || p.groundUse === "retail" || p.groundUse === "lobby";
  // Doors are independent of the area of display glazing. A public hall
  // may have no shopfront at all but still has a well-marked glazed lobby.
  const leaf: Finish =
    p.abandonment > 0.8 ? "worn" : publicEntry || modern * p.storefront > 0.27 ? "glass" : "wood";
  const half = width / 2;
  const opened = p.interior && !d.interactive;
  const moving: Parameters<typeof bookGate>[4][number][] = [];
  d.group(id, "ExteriorDoor", wall.at(u, head / 2, 0), edge.id);
  // The 120 mm frame attaches beyond the prescribed clear opening. Its outer
  // face at n=0.10 is the hinge line, keeping the folded leaf off the wall.
  wall.box(id, "frame", "DoorFrame", frame, [u, head + 0.06, 0.05], [width + 0.24, 0.12, 0.1]);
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
    const child = id + "." + key;
    const start = d.shapes.length;
    const record = () => {
      if (!d.interactive) return;
      const parts = new Set(
        d.shapes
          .slice(start)
          .filter((s) => s.type !== "DoorHinge")
          .map((s) => s.id),
      );
      moving.push({
        from: start,
        parts,
        pivot: wall.at(jamb, 0, 0.1),
        radians: (sign * Math.PI) / 2,
      });
    };
    /** @param along - Distance from hinge towards the meeting stile.
     * @param y - Height above pavement.
     * @param relief - Positive offset towards the outside of the folded pair.
     * @returns Point in wall axes. The 60 mm jamb offset still leaves a 30 mm
     * gap between the inside of the folded leaf and the public clearance. */
    function point(along: number, y: number, relief = 0): V {
      return opened
        ? [jamb + sign * (0.06 + relief), y, 0.1 + along]
        : [jamb - sign * along, y, 0.05 + relief];
    }
    /** @param span - Length parallel to leaf, metres.
     * @param height - Vertical extent.
     * @param thickness - Depth across leaf.
     * @returns Stock extents in wall axes. Folding exchanges X and Z. */
    function extent(span: number, height: number, thickness: number): V {
      return opened ? [thickness, height, span] : [span, height, thickness];
    }
    wall.box(id, key, "DoorLeaf", leaf, point(half / 2, head / 2), extent(half, head, 0.06), true);
    if (d.level === 2 && !publicEntry) {
      record();
      continue;
    }
    // Glazed doors take a perimeter extrusion. For solid timber the same rails
    // form raised panels. Keep a long pull on the meeting side in either pose.
    const grip = 0.23 + modern * 0.68;
    if (publicEntry && leaf === "glass") {
      // Brass kick plate below the lower light and a safety rail at eye
      // level. Both are part of the moving leaf, not a wall across the door.
      wall.box(
        child,
        "kick",
        "DoorPanel",
        frame,
        point(half / 2, 0.21, 0.038),
        extent(half - 0.13, 0.24, 0.016),
      );
      wall.box(
        child,
        "band",
        "DoorPanel",
        "accent",
        point(half / 2, 1.51, 0.033),
        extent(half - 0.13, 0.056, 0.006),
      );
    }
    wall.box(
      child,
      "pull",
      "DoorHandle",
      publicEntry ? "accent" : "metal",
      point(half - 0.11, 1.08, 0.075),
      extent(publicEntry ? 0.056 : 0.04, grip, 0.09),
    );
    for (const side of [-1, 1]) {
      const y = head / 2 + (side * (head - 0.09)) / 2;
      wall.box(child, "rails", "DoorPanel", frame, point(half / 2, y), extent(half, 0.09, 0.074));
      wall.box(
        child,
        "rails",
        "DoorPanel",
        frame,
        point(half / 2 + (side * (half - 0.065)) / 2, head / 2),
        extent(0.065, head - 0.18, 0.074),
      );
      if (d.level === 0)
        wall.box(
          child,
          side < 0 ? "bottom" : "top",
          "DoorHinge",
          "metal",
          [jamb + (opened ? sign * 0.06 : 0), head / 2 + side * (head / 2 - 0.26), 0.104],
          [0.048, 0.15, 0.052],
        );
    }
    record();
  }
  bookGate(d, [id], "Storefront entrance", Number(p.interior), moving);
}
