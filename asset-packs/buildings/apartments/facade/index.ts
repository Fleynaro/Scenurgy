import type { Draft, Finish, V } from "../../houses/draft";
import type { Apartment } from "../parameters";
import { relief, bands } from "./ornament";
import { entrance } from "./joinery";
import { aperture, fit } from "./projections";
import { cuts, Wall, type FacadeEdge } from "./wall";

export { facadeTypes, type FacadeEdge } from "./wall";

/** @param wall - Station frame and construction sink.
 * @param key - Persistent section suffix.
 * @param type - Structural role of this section.
 * @param lo - Lower horizontal station.
 * @param hi - Upper horizontal station.
 * @param low - Base above floor.
 * @param high - Top above floor.
 * The backing wall consists entirely of contact stock. On ribbon elevations one cast
 * surround owns the component boxes including reveals. Its hole remains real in physics. */
function section(
  wall: Wall,
  key: string,
  type: "WallPier" | "Spandrel" | "Lintel",
  lo: number,
  hi: number,
  low: number,
  high: number,
): void {
  const { p, edge, d, tier } = wall;
  // No vanishing triangles at tangent contacts. This 1 mm threshold is much smaller
  // than the narrowest intentional reveal, yet above Float32 roundoff in a tall wing.
  if (hi - lo < 0.001 || high - low < 0.001) return;
  const t = p.wallThickness;
  const center: V = [(lo + hi) / 2, (low + high) / 2, -t / 2],
    size: V = [hi - lo, high - low, t];
  if (wall.skin) {
    wall.sheet(
      edge.parent,
      edge.id,
      "ExteriorWall",
      "wall",
      [center[0], center[1], 0],
      size[0],
      size[1],
    );
    return;
  }
  if (tier >= 2) {
    d.box(edge.id, "ExteriorWall", "wall", wall.at(...center), size, {
      parent: edge.parent,
      solid: true,
      rotateY: wall.yaw,
    });
    return;
  }
  // A small amount of darker stock in abandoned buildings suggests missing surface
  // plaster without ever weakening a load-bearing column or changing collision.
  const finish: Finish =
    d.random(edge.id + "." + key + ".wear") < 0.26 * p.abandonment ? "mortar" : "wall";
  wall.box(edge.id, key, type, finish, center, size, true);
}

/** @param d - Mutable construction for just the requested residency level.
 * @param p - Fully resolved, validated building recipe.
 * @param edge - One storey of one wing, in its own frame. Returns no geometry to the
 * caller directly. The draft retains the part hierarchy for material batching and picking.
 * Structural stations and probability samples are evaluated identically at every level. */
export function facade(d: Draft, p: Apartment, edge: FacadeEdge): void {
  const wall = new Wall(d, p, edge);
  const openings = cuts(wall);
  // Extend terminal piers by one wall thickness so square corners close. On a bevel,
  // perpendicular stock intersects in a smaller area without exposing a hairline gap.
  let cursor = -p.wallThickness;
  for (const [i, rough] of openings.entries()) {
    const { cut, kind } = aperture(wall, rough, i);
    const lo = cut.u - cut.width / 2,
      hi = cut.u + cut.width / 2;
    const k = String(i);
    section(wall, "pier" + k, "WallPier", cursor, lo, 0, wall.height);
    section(wall, "top" + k, "Lintel", lo, hi, cut.head, wall.height);
    if (cut.door) entrance(wall, cut);
    else {
      section(wall, "base" + k, "Spandrel", lo, hi, 0, cut.sill);
      fit(wall, cut, k, kind);
      if (kind === "flat") relief(wall, cut, k);
    }
    cursor = hi;
  }
  section(wall, "end", "WallPier", cursor, wall.length + p.wallThickness, 0, wall.height);
  bands(wall, openings);
}
