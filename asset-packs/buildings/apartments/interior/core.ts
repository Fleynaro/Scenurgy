import type { Draft, V } from "../../houses/draft";
import type { Apartment } from "../parameters";
import { partition, head } from "./partitions";
import { deck, going, halfRises, type Well } from "./plan";

/** Structural input shared by the pack's fixed switchback and lift. A floor
 * planner reserves each well independently and owns the outer closing wall. */
type CoreDimensions = Pick<
  Apartment,
  "storeyHeight" | "floors" | "partitionThickness" | "stairWidth" | "stairFinish"
>;

/**
 * Complete the three-sided shell of a vertical opening. The caller on the
 * outside owns the third wall, so only the inner wall and back need new stock.
 * @param d - Current wing's near draft.
 * @param p - Resolved dimensions.
 * @param parent - Elevator or stair assembly.
 * @param y - Finished elevation of the lower deck.
 * @param well - Exact contact lines of the slab aperture.
 */
function enclose(d: Draft, p: CoreDimensions, parent: string, y: number, well: Well): void {
  const { x0, x1, z0, z1 } = well;
  const t = p.partitionThickness;
  // The central passage runs between the two wells. For a negative-X well
  // its inner side is at x1 and the wall grows towards positive X.
  const flank = x1 < 0 ? x1 + t / 2 : x0 - t / 2;
  partition(d, p, parent, "inner", y, false, flank, z0 - t, z1 + t);
  partition(d, p, parent, "back", y, true, z0 - t / 2, x0, x1);
}

/**
 * A lift landing with closed sliding leaves. Only the visible landing equipment
 * occupies the door opening. The hoistway itself stays clear through every floor.
 * @param d - Local construction sink.
 * @param p - Validated dimensions.
 * @param parent - Shared circulation assembly.
 * @param level - Storey of the closed landing doors.
 * @param well - Actual hole reserved for this shaft.
 */
export function elevator(
  d: Draft,
  p: CoreDimensions,
  parent: string,
  level: number,
  well: Well,
): void {
  const y = level * p.storeyHeight;
  const id = parent + ".lift";
  const { x0, x1, z0, z1 } = well;
  const x = (x0 + x1) / 2;
  const t = p.partitionThickness;
  const solid = { parent: id, solid: true };
  d.group(id, "ElevatorShaft", [x, y, (z0 + z1) / 2], parent);
  enclose(d, p, id, y, well);
  // A 1.2 m double door with 45 mm metal leaves sits in the wall, behind the trim.
  const width = 1.2;
  const leaf = 0.045;
  partition(d, p, id, "frame", y, true, z1 + t / 2, x0, x1, { at: x, width, finish: "rail" });
  for (const side of [-1, 1]) {
    const name = side < 0 ? ".left" : ".right";
    d.box(
      id + name,
      "ElevatorDoor",
      "metal",
      [x + (side * width) / 4, y + head / 2, z1 + t / 2],
      [width / 2, head, leaf],
      solid,
    );
    // 65 mm guide stock sits just inside each lateral wall. It spans the floor
    // thickness too, because the slab never crosses the inside of the well.
    const rail = 0.065;
    // The roof cap closes the shaft. Stop at its soffit on the last floor.
    const length = level === p.floors - 1 ? p.storeyHeight - deck : p.storeyHeight;
    d.box(
      id + name + ".guide",
      "ElevatorGuide",
      "rail",
      [x + (side * (x1 - x0 - rail)) / 2, y + length / 2, (z0 + z1) / 2],
      [rail, length, rail],
      solid,
    );
  }
  // The 15 mm rubber joint distinguishes leaves without a view into the void.
  d.box(
    id + ".seal",
    "DoorSeal",
    "dark",
    [x, y + head / 2, z1 + (t + leaf) / 2 + 0.005],
    [0.015, head, 0.01],
    { parent: id },
  );
}

/**
 * Construct a run as actual supported steps. Only the end landing owns the final rise.
 * @param d - Current near draft.
 * @param p - Validated height, width, finish and side.
 * @param parent - Staircase assembly at the departure storey.
 * @param well - Signed shaft limits.
 * @param y - Height of the lower floor or half landing.
 * @param direction - Negative Z departs the lobby. Positive Z returns one lane over.
 */
function flight(
  d: Draft,
  p: CoreDimensions,
  parent: string,
  well: Well,
  y: number,
  direction: -1 | 1,
): void {
  const id = parent + (direction < 0 ? ".out" : ".return");
  const { x0, x1, z0, z1 } = well;
  const lane = p.stairWidth;
  const rises = halfRises(p.storeyHeight);
  const rise = p.storeyHeight / (2 * rises);
  const count = rises - 1;
  // Start on the lane nearest the centre passage. The outward sign reverses
  // on a mirrored stair, whereas the direction of travel stays the same.
  const mid = (x0 + x1) / 2;
  const outward = direction * Math.sign(mid);
  const x = mid + (outward * lane) / 2;
  const start = direction < 0 ? z1 : z0 + lane;
  d.group(id, "StairFlight", [x, y, start], parent);
  const solid = { parent: id, solid: true };
  // The 60 mm posts are inset 80 mm from the open edge, well outside the
  // 600 mm walker even on the minimum 1.05 m lane. Rail height is 950 mm.
  const railX = mid + outward * 0.08;
  const railHeight = 0.95;
  const post = 0.06;
  /** @param i - Tread coordinate from zero, fractional for an inset end. @param drop - Vertical offset below the cap.
   * @returns End of an inclined rail, directly over the tread centre. */
  function anchor(i: number, drop: number): V {
    return [railX, y + (i + 1) * rise + railHeight - drop, start + direction * (i + 0.5) * going];
  }
  for (let i = 0; i < count; i++) {
    const z = start + direction * (i + 0.5) * going;
    const top = y + (i + 1) * rise;
    // First block rests against the landing. Later blocks have a positive
    // vertical joint, since the 220 mm stock exceeds the largest rise.
    const h = i === 0 ? rise : deck;
    d.box(
      id + ".step" + String(i),
      "StairTread",
      p.stairFinish,
      [x, top - h / 2, z],
      [lane, h, going],
      solid,
    );
    // Limit the unsupported run to four goings or 1.08 m.
    if (i % 4 === 0 || i === count - 1)
      d.box(
        id + ".post" + String(i),
        "NewelPost",
        "rail",
        [railX, top + railHeight / 2, z],
        [post, railHeight, post],
        solid,
      );
  }
  // A square-cut 360 mm sloping infill projects up to 104 mm beyond its
  // centre line horizontally. Inset each end by that projection minus a
  // quarter of a post. The extreme corner then ends inside the post, leaving
  // the turn clear. Convert metres to fractional goings to preserve the pitch.
  const panel = 0.36;
  const inset = ((panel / 2) * Math.sin(Math.atan2(rise, going)) - post / 4) / going;
  d.beam(
    id + ".panel",
    "Balustrade",
    "panel",
    anchor(inset, 0.45),
    anchor(count - 1 - inset, 0.45),
    panel,
    0.035,
    solid,
  );
  d.beam(id + ".rail", "Handrail", "rail", anchor(0, 0), anchor(count - 1, 0), post, 0.08, solid);
}

/**
 * Enclose the well on every storey. A ground screen protects the low underside
 * of the returning flight. At the roof only the arrival lane reaches the lobby.
 * @param d - Wing-local detailed construction.
 * @param p - Physical dimensions and stair materials.
 * @param parent - Storey circulation assembly.
 * @param level - Departure floor index, or highest arrival index.
 * @param well - Shared slab void in wing coordinates.
 */
export function staircase(
  d: Draft,
  p: CoreDimensions,
  parent: string,
  level: number,
  well: Well,
): void {
  const id = parent + ".stairs";
  const y = level * p.storeyHeight;
  const { x0, x1, z0, z1 } = well;
  const x = (x0 + x1) / 2;
  const lane = p.stairWidth;
  const t = p.partitionThickness;
  const solid = { parent: id, solid: true };
  d.group(id, "Staircase", [x, y, z1], parent);
  enclose(d, p, id, y, well);
  if (level === 0) partition(d, p, id, "under", y, true, z1 + t / 2, x, x + Math.sign(x) * lane);
  if (level === p.floors - 1) {
    // A 1 m solid guard sits entirely on the slab. Its 60 mm cap matches the handrails.
    const at = x - (Math.sign(x) * lane) / 2;
    d.box(id + ".guard", "Balustrade", "panel", [at, y + 0.5, z1 + t / 2], [lane, 1, t], solid);
    d.box(id + ".cap", "Handrail", "rail", [at, y + 1.03, z1 + t / 2], [lane, 0.06, t], solid);
    return;
  }
  const mid = y + p.storeyHeight / 2;
  d.box(
    id + ".landing",
    "StairLanding",
    p.stairFinish,
    [x, mid - deck / 2, z0 + lane / 2],
    [2 * lane, deck, lane],
    solid,
  );
  flight(d, p, id, well, y, -1);
  flight(d, p, id, well, mid, 1);
}
