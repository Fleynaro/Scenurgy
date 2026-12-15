import type { Draft, V } from "../../houses/draft";
import type { Commercial } from "../parameters";
import { arch } from "./arch";
import { course, shade, truss, uprights } from "./relief";
import { veil } from "./veil";
import { entrance } from "./entrance";
import { awning, frontage } from "./frontage";
import { glazing } from "./glazing";
import { Elevation, openings, type Wall } from "./wall";

export { facadeTypes, type Wall } from "./wall";

/** @param wall - Oriented floor edge.
 * @param suffix - Unique within each wall and section role.
 * @param type - Function of this piece of the backing.
 * @param lo - First station.
 * @param hi - Last station.
 * @param bottom - Lower edge above floor.
 * @param top - Upper edge above floor.
 * All dimensions are metres. Casting several lengths together reduces metadata
 * without replacing the individual contact boxes by a solid rectilinear hull. */
function backing(
  wall: Elevation,
  suffix: string,
  type: "WallPier" | "Lintel" | "Spandrel",
  lo: number,
  hi: number,
  bottom: number,
  top: number,
): void {
  const { edge, p, d } = wall;
  const t = p.wallThickness;
  const center: V = [(hi + lo) / 2, (top + bottom) / 2, -t / 2];
  const size: V = [hi - lo, top - bottom, t];
  if (wall.skin) {
    wall.sheet(edge.parent, edge.id, "ExteriorWall", "wall", [center[0], center[1], 0], size);
  } else if (wall.modular) {
    d.box(edge.id, "ExteriorWall", "wall", wall.at(...center), size, {
      parent: edge.parent,
      rotateY: wall.yaw,
      solid: true,
    });
  } else {
    const finish =
      d.random(edge.id + "." + suffix + ".wear") < 0.26 * p.abandonment ? "mortar" : "wall";
    wall.box(edge.id, suffix, type, finish, center, size, true);
  }
}

/** @param d - One requested visual representation, mutated in construction order.
 * @param p - Fully validated controls shared by all levels.
 * @param edge - Directed storey edge, including authoritative clearances and stops.
 * Emit only the complement of the openings. The terminal piers extend one wall
 * thickness past A and B to close the joints at square and obtuse corners. */
export function facade(d: Draft, p: Commercial, edge: Wall): void {
  const wall = new Elevation(d, p, edge);
  const cuts = openings(wall);
  let cursor = -p.wallThickness;
  for (const [i, cut] of cuts.entries()) {
    const lo = cut.u - cut.width / 2,
      hi = cut.u + cut.width / 2;
    const key = String(i);
    backing(wall, "pier" + key, "WallPier", cursor, lo, 0, wall.height);
    backing(wall, "head" + key, "Lintel", lo, hi, cut.head, wall.height);
    if (cut.kind === "window") {
      backing(wall, "base" + key, "Spandrel", lo, hi, 0, cut.sill);
      const owner = glazing(wall, cut, i);
      // The full bridge wall is an abutment. Every finish there must remain
      // behind the skin, even beside the link opening.
      if (edge.passage === undefined) {
        arch(wall, cut, i, owner);
        uprights(wall, cut, i, owner);
        if (!veil(wall, cut, i, owner)) shade(wall, cut, i, owner);
        truss(wall, cut, i, owner);
        awning(wall, cut, i);
      }
    } else if (cut.kind === "door") {
      entrance(wall, cut);
      frontage(wall, cut);
    }
    cursor = hi;
  }
  if (edge.passage === undefined) course(wall);
  backing(wall, "end", "WallPier", cursor, wall.length + p.wallThickness, 0, wall.height);
}
