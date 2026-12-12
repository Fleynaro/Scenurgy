import type { Draft, V } from "../draft";
import type { House } from "../parameters";
import { deck, going, lane, type Plan } from "./plan";

/** A usable lane runs from one wall to the common stair centre line. */
type Well = NonNullable<Plan["stair"]>;

/**
 * Start at the previous landing. There are n rises but only n−1 treads because
 * the following landing owns the final riser and all support beyond it.
 * @param d - Current detailed construction sink.
 * @param p - Admitted dimensions and selected stair finish.
 * @param parent - Stair assembly owning this run.
 * @param well - Shared signed well dimensions.
 * @param y - Bottom of this half-flight, at the floor or the mid-landing.
 * @param direction - Negative Z goes out along the inner lane, positive Z returns on the outer.
 */
function flight(
  d: Draft,
  p: House,
  parent: string,
  well: Well,
  y: number,
  direction: -1 | 1,
): void {
  const rise = p.storeyHeight / (2 * well.rises);
  const count = well.rises - 1;
  const outbound = direction === -1;
  const id = parent + (outbound ? ".out" : ".return");
  const x = well.edge + well.sign * lane * (outbound ? 0.5 : 1.5);
  const start = outbound ? well.front : well.front - count * going;
  d.group(id, "StairFlight", [x, y, start], parent);
  // Keep both rails inside their respective treads. Their 80 mm inset leaves
  // the flight centre free and seats a 65 mm newel on each side of the turn.
  const railX = x - direction * well.sign * (lane / 2 - 0.08);
  const railHeight = 0.94;
  const postSize = 0.065;
  const railEnds: V[] = [];
  for (let i = 0; i < count; i++) {
    const z = start + direction * (i + 0.5) * going;
    const top = y + (i + 1) * rise;
    // Full deck depth gives each successive block a positive face joint
    // with its neighbour. The starting block must sit on the lower datum.
    const depth = i === 0 ? rise : deck;
    d.box(
      id + ".step" + String(i),
      "StairTread",
      p.stairFinish,
      [x, top - depth / 2, z],
      [lane, depth, going],
      { parent: id, solid: true },
    );
    // Anchor the handrail at both ends and at most three goings apart.
    if (i % 3 === 0 || i === count - 1) {
      d.box(
        id + ".post" + String(i),
        "NewelPost",
        "beam",
        [railX, top + railHeight / 2, z],
        [postSize, railHeight, postSize],
        { parent: id, solid: true },
      );
      if (i === 0 || i === count - 1) railEnds.push([railX, top + railHeight, z]);
    }
  }
  const [a, b] = railEnds;
  if (!a || !b) throw new RangeError("Stair flight requires two end posts");
  // Two slender rails fit between the newels. A single deep sloping board
  // would project its corners through the posts and into the turning strip.
  // At maximum pitch the projection of a 100 mm rail is half its thickness
  // times sin(atan(190/270)), or 28.8 mm, inside the 32.5 mm post half-width.
  for (const [name, drop] of [
    ["upper", 0.3],
    ["lower", 0.6],
  ] as const) {
    d.beam(
      id + "." + name,
      "Balustrade",
      "panel",
      [a[0], a[1] - drop, a[2]],
      [b[0], b[1] - drop, b[2]],
      0.1,
      0.035,
      { parent: id, solid: true },
    );
  }
  d.beam(id + ".rail", "Handrail", "rail", a, b, 0.065, 0.085, { parent: id, solid: true });
}

/**
 * Close the exposed edges of one corner well and, except at the top, connect to the next level.
 * @param d - Current detailed construction sink.
 * @param p - Validated building dimensions and material settings.
 * @param parent - Stable owner for this floor.
 * @param well - A reserved shaft extending all the way to both outside walls.
 * @param back - Signed Z coordinate at the inside of the rear facade.
 * @param level - Zero-based floor index, never a render LOD.
 */
export function stairwell(
  d: Draft,
  p: House,
  parent: string,
  well: Well,
  back: number,
  level: number,
): void {
  const id = parent + ".stairs";
  const y = p.plinth + level * p.storeyHeight;
  const { sign, edge, front } = well;
  const t = p.partitionThickness;
  const clear = p.storeyHeight - deck;
  const centre = edge + sign * lane;
  d.group(id, "Staircase", [centre, y, front], parent);
  // The inner wall sits *beside* the hole, supported by the uncut side of the slab.
  d.box(
    id + ".flank",
    "Partition",
    "plaster",
    [edge - (sign * t) / 2, y + clear / 2, (back + front) / 2],
    [t, clear, front - back],
    { parent: id, solid: true },
  );
  if (level === 0) {
    // No previous flight arrives here. Close off the taper under the returning
    // flight so a walker cannot enter its low-headroom pocket from the lobby.
    d.box(
      id + ".under",
      "Partition",
      "plaster",
      [centre + (sign * lane) / 2, y + clear / 2, front + t / 2],
      [lane, clear, t],
      { parent: id, solid: true },
    );
  }
  if (level === p.floors - 1) {
    // Only the arrival lane stays open at the top. A metre-high solid guard
    // sits on the deck in front of the unused departure lane.
    const x = centre - (sign * lane) / 2;
    d.box(id + ".guard", "Balustrade", "panel", [x, y + 0.5, front + 0.05], [lane, 1, 0.1], {
      parent: id,
      solid: true,
    });
    d.box(id + ".cap", "Handrail", "rail", [x, y + 1.03, front + 0.05], [lane, 0.06, 0.12], {
      parent: id,
    });
    return;
  }
  const mid = y + p.storeyHeight / 2;
  d.box(
    id + ".landing",
    "StairLanding",
    p.stairFinish,
    [centre, mid - deck / 2, back + lane / 2],
    [2 * lane, deck, lane],
    { parent: id, solid: true },
  );
  flight(d, p, id, well, y, -1);
  flight(d, p, id, well, mid, 1);
}
