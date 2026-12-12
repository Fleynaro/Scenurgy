import { deck, type Well } from "../apartments/interior/plan";
import type { Draft, V } from "../houses/draft";
import { going, turn, wall, type ServicePlan } from "./interiorPlan";
import type { Industrial } from "./parameters";

/** Guard walls occupy 80 mm on the protected deck, outside the clear turning strip. */
const guard = 0.08;

/**
 * @param d - Detailed stock in site coordinates.
 * @param parent - Stair or gallery owning the barrier.
 * @param key - Stable name for the exposed edge.
 * @param x - Horizontal centre in X. @param y - Supporting plane.
 * @param z - Horizontal centre in Z. @param width - Overall run along the edge.
 * @param side - True for a longitudinal edge along Z, false for X.
 * The solid 1 m kick panel and contrasting 60 mm cap sit inside the slab
 * footprint. Short transverse guards close only the lane without a flight.
 */
function barrier(
  d: Draft,
  parent: string,
  key: string,
  x: number,
  y: number,
  z: number,
  width: number,
  side = false,
): void {
  const sizeX = side ? guard : width;
  const sizeZ = side ? width : guard;
  const id = parent + "." + key;
  const solid = { parent, solid: true };
  d.box(id, "Balustrade", "panel", [x, y + 0.5, z], [sizeX, 1, sizeZ], solid);
  d.box(id + ".cap", "Handrail", "accent", [x, y + 1.03, z], [sizeX, 0.06, sizeZ], solid);
}

/**
 * @param d - Detailed stock in site coordinates.
 * @param parent - Stair assembly.
 * @param index - Zero-based flight ordinal, including turns between full floors.
 * @param stair - Open rectangle cut through the next deck.
 * @param p - Lane dimensions and selected handedness.
 * @param rises - Number of vertical increments, including the landing.
 * @param height - Vertical distance from the start to the next turn.
 * @param y - Departure elevation, metres above grade.
 */
function flight(
  d: Draft,
  parent: string,
  index: number,
  stair: Well,
  p: Industrial,
  rises: number,
  height: number,
  y: number,
): void {
  const id = parent + ".run" + String(index);
  const direction = index % 2 === 0 ? -1 : 1;
  const start = direction < 0 ? stair.z1 : stair.z0 + turn;
  // The departure is always on the room side, relative to this hall. A
  // negative site coordinate does not imply that a wing itself is mirrored.
  const sign = direction * (p.stairSide === "left" ? -1 : 1);
  const mid = (stair.x0 + stair.x1) / 2;
  const x = mid + (sign * p.stairWidth) / 2;
  const rise = height / rises;
  const count = rises - 1;
  const solid = { parent: id, solid: true };
  d.group(id, "StairFlight", [x, y, start], parent);

  // Inset 70 mm from the exposed centreline. Even a 60 mm square newel
  // leaves 950 mm across the smallest flight. Upper rail height is 1 m.
  const railX = mid + sign * 0.07;
  /** @param i - Index of the supporting tread.
   * @param above - Height over that tread. @returns Point on the rail centreline. */
  function anchor(i: number, above: number): V {
    return [railX, y + (i + 1) * rise + above, start + direction * (i + 0.5) * going];
  }
  for (let i = 0; i < count; i++) {
    const [, top, z] = anchor(i, 0);
    // Match the first step exactly to the landing at its foot. From the
    // second riser on, a 220 mm section gives a positive joint at every rise.
    const thickness = i ? deck : rise;
    d.box(
      id + ".step" + String(i),
      "StairTread",
      "metal",
      [x, top - thickness / 2, z],
      [p.stairWidth, thickness, going],
      solid,
    );
    // No more than five goings (1.25 m) between steel stanchions.
    if (i % 5 === 0 || i === count - 1)
      d.box(id + ".post" + String(i), "NewelPost", "rail", anchor(i, 0.5), [0.06, 1, 0.06], solid);
  }
  // Square-cut inclined stock projects by at most half its section width
  // beyond the anchor. The 125 mm tread-centre setback protects both turns.
  d.beam(id + ".rail", "Handrail", "accent", anchor(0, 1), anchor(count - 1, 1), 0.06, 0.06, solid);
  d.beam(
    id + ".knee",
    "Handrail",
    "rail",
    anchor(0, 0.5),
    anchor(count - 1, 0.5),
    0.04,
    0.04,
    solid,
  );
}

/**
 * @param d - Detailed stock in site coordinates.
 * @param parent - Enclosing stair assembly.
 * @param stair - Aperture between walls.
 * @param plan - Service rooms next to the stair receive a common gallery.
 * @param depth - Clear projection of the slab from the approach line.
 * @param y - Upper surface, metres above grade.
 * The gallery is a continuous arrival deck over the room entrances. Paired
 * cantilever brackets bear on the actual side returns. The freight door stays
 * outside its footprint so even the lowest gallery cannot clip a tall load.
 */
function gallery(
  d: Draft,
  parent: string,
  stair: Well,
  plan: ServicePlan,
  depth: number,
  y: number,
): void {
  const id = parent + ".gallery";
  const bays = [stair, ...plan.rooms];
  const x0 = Math.min(...bays.map((b) => b.x0)) - wall;
  const x1 = Math.max(...bays.map((b) => b.x1)) + wall;
  const x = (x0 + x1) / 2;
  const z = stair.z1;
  const solid = { parent: id, solid: true };
  d.group(id, "Mezzanine", [x, y, z + depth / 2], parent);
  d.box(
    id + ".plate",
    "Deck",
    "floor",
    [x, y - deck / 2, z + depth / 2],
    [x1 - x0, deck, depth],
    solid,
  );
  for (const [i, b] of bays.entries()) {
    // Even under a 2.6 m gallery the 160 mm bracket leaves 2.22 m free.
    // Room fronts are rebated slightly behind the stair's front edge.
    const back = b === stair ? z : b.z1 + wall;
    for (const [j, at] of [b.x0 - wall / 2, b.x1 + wall / 2].entries())
      d.box(
        id + ".beam" + String(i) + "." + String(j),
        "Corbel",
        "panel",
        [at, y - deck - 0.08, (back + z + depth) / 2],
        [wall, 0.16, z + depth - back],
        solid,
      );
  }
  barrier(d, id, "front", x, y, z + depth - guard / 2, x1 - x0);
  // Only the 20 mm casing rebate separates the rear edge from a closed
  // wall. The stair arrival therefore needs no gate or extra step.
  for (const [i, at] of [x0 + guard / 2, x1 - guard / 2].entries())
    barrier(d, id, "side" + String(i), at, y, z + (depth - guard) / 2, depth - guard, true);
}

/**
 * @param d - Current hall's Near draft.
 * @param p - Occupied deck count, handedness, dimensions and optional gallery.
 * @param parent - Stairwell enclosure in this storey.
 * @param level - Zero-based full floor.
 * @param plan - Shared reservations and number of paired flights.
 * @param stair - Clear width of both lanes and common landing.
 * All upper floors get the same stepped geometry. The top floor either
 * terminates in a protected arrival or leads up one final pair to the gallery.
 */
export function staircase(
  d: Draft,
  p: Industrial,
  parent: string,
  level: number,
  plan: ServicePlan,
  stair: Well,
): void {
  const { x0, x1, z0, z1 } = stair;
  const mid = (x0 + x1) / 2;
  const y = level * p.storeyHeight;
  const top = level === p.floors - 1;
  const pairs = top ? (plan.gallery ? 1 : 0) : plan.pairs;
  const pitch = p.storeyHeight / plan.pairs;
  const offset = ((p.stairSide === "left" ? 1 : -1) * p.stairWidth) / 2;
  const solid = { parent, solid: true };
  if (level === 0) {
    // Screen the low underside of the first return all the way to its
    // last tread. Intermediate storeys use this lane as their way down.
    const height = pitch - pitch / (2 * plan.rises) - deck;
    d.box(
      parent + ".screen",
      "Partition",
      "panel",
      [mid - offset, height / 2, z1 + guard / 2],
      [p.stairWidth, height, guard],
      solid,
    );
  }
  for (let i = 0; i < pairs * 2; i++) {
    const at = y + (i * pitch) / 2;
    flight(d, parent, i, stair, p, plan.rises, pitch / 2, at);
    if (i === 2 * pairs - 1) continue; // The next full slab or gallery owns the final rise.
    const landing = parent + ".turn" + String(i);
    const rear = i % 2 === 0;
    const z = rear ? z0 : z1;
    const elevation = at + pitch / 2;
    d.box(
      landing,
      "StairLanding",
      "metal",
      [mid, elevation - deck / 2, z + turn / 2],
      [x1 - x0, deck, turn],
      solid,
    );
    // The rear turn is enclosed on three sides. The front turn projects
    // over the clear aisle and bears on both side walls via its steel returns.
    if (rear) continue;
    barrier(d, parent, "front" + String(i), mid, elevation, z + turn - guard / 2, x1 - x0);
    for (const [j, side] of [x0, x1].entries()) {
      const sign = j === 0 ? 1 : -1;
      barrier(
        d,
        parent,
        "rail" + String(i) + "." + String(j),
        side + (sign * guard) / 2,
        elevation,
        z + (turn - guard) / 2,
        turn - guard,
        true,
      );
      d.box(
        landing + ".return" + String(j),
        "Corbel",
        "panel",
        [side - (sign * wall) / 2, elevation - deck / 2, z + turn / 2],
        [wall, deck, turn],
        solid,
      );
    }
  }
  if (!top) return;
  const final = y + pairs * pitch;
  if (plan.gallery) gallery(d, parent, stair, plan, p.platformDepth, final);
  barrier(d, parent, "guard", mid + offset, final, z1 + guard / 2, p.stairWidth);
}
