import { deck, type Well } from "../apartments/interior/plan";
import { partition } from "../apartments/interior/partitions";
import { offset, slab } from "../apartments/slab";
import type { Draft } from "../houses/draft";
import { servicePlan, soffit, wall } from "./interiorPlan";
import { staircase } from "./interiorStairs";
import type { Bearing, Hall } from "./plan";

/** Match the pack's shared vocabulary for stairs, partitions and floor surfaces.
 * Every landing, moving-leaf location and non-contact marking has its own address. */
export const interiorTypes = [
  "Storey",
  "FloorSlab",
  "Interior",
  "Corridor",
  "Room",
  "Partition",
  "DoorJamb",
  "DoorLintel",
  "Ceiling",
  "TieBeam",
  "WarningStripe",
  "LightStrip",
  "DoorPanel",
  "WallPanel",
  "Staircase",
  "StairFlight",
  "StairTread",
  "StairLanding",
  "Balustrade",
  "Handrail",
  "NewelPost",
  "Mezzanine",
  "Deck",
  "Corbel",
  "ElevatorShaft",
  "ElevatorDoor",
  "ElevatorGuide",
  "DoorSeal",
] as const;

/**
 * @param d - Detailed site-space construction.
 * @param id - Room, stair or lift owner.
 * @param b - Air inside the three returns.
 * @param y - Finished floor elevation.
 * @param height - Clear height before the next deck or a local cap.
 * @param front - Front edge of the flanking walls in Z.
 * @param cap - Close the top of a lift or room below the roof structure.
 * The back spans between the side walls. Both returns extend to the outer
 * face of the front panel. On stairs, the actual aperture ends at the aisle.
 */
function enclosure(
  d: Draft,
  id: string,
  b: Well,
  y: number,
  height: number,
  front: number,
  cap: boolean,
): void {
  const { x0, x1, z0 } = b;
  const back = z0 - wall;
  const x = (x0 + x1) / 2;
  // Use the pack's framed-wall routine. Its floor pitch includes a slab
  // so supplying clear height plus one slab recovers the required soffit.
  const dimensions = { storeyHeight: height + deck, partitionThickness: wall };
  partition(d, dimensions, id, "back", y, true, z0 - wall / 2, x0, x1);
  partition(d, dimensions, id, "west", y, false, x0 - wall / 2, back, front);
  partition(d, dimensions, id, "east", y, false, x1 + wall / 2, back, front);
  if (cap)
    d.box(
      id + ".lid",
      "Ceiling",
      "panel",
      [x, y + height + deck / 2, (back + front) / 2],
      [x1 - x0 + 2 * wall, deck, front - back],
      { parent: id, solid: true },
    );
}

/**
 * @param d - Detailed site-space construction.
 * @param id - Owner of one landing.
 * @param b - Clear shaft exactly matching the hole in every upper deck.
 * @param y - Finished floor elevation.
 * @param height - Clear height of the enclosure.
 * @param top - Stop vertical guides at the closed upper cap.
 * Only the fixed landing hardware is present. Two closed steel leaves and a
 * visible seal prevent an implied walking route into a shaft without a car.
 */
function freight(d: Draft, id: string, b: Well, y: number, height: number, top: boolean): void {
  const { x0, x1, z0, z1 } = b;
  const x = (x0 + x1) / 2;
  const z = z1 + wall / 2;
  const solid = { parent: id, solid: true };
  // Industrial freight doors are wider and taller than the adjoining
  // personnel openings. The 300 mm steel jambs fill the remaining width.
  const opening = 2.2,
    head = 2.65,
    leaf = 0.07;
  const jamb = (x1 - x0 - opening) / 2;
  d.box(
    id + ".head",
    "DoorLintel",
    "panel",
    [x, y + (height + head) / 2, z],
    [x1 - x0, height - head, wall],
    solid,
  );
  for (const side of [-1, 1]) {
    const key = id + (side < 0 ? ".west" : ".east");
    d.box(
      key + ".jamb",
      "DoorJamb",
      "accent",
      [x + (side * (opening + jamb)) / 2, y + head / 2, z],
      [jamb, head, wall],
      solid,
    );
    d.box(
      key + ".leaf",
      "ElevatorDoor",
      "metal",
      [x + (side * opening) / 4, y + head / 2, z],
      [opening / 2, head, leaf],
      solid,
    );
    // Raised armour plates leave the centre gasket and jambs exposed.
    d.box(
      key + ".plate",
      "DoorPanel",
      "panel",
      [x + (side * opening) / 4, y + 0.34, z + leaf / 2 + 0.005],
      [opening / 2 - 0.08, 0.54, 0.01],
      { parent: id },
    );
    // Guides pass uninterrupted through the cut slab. On the last floor
    // the cap itself is continuous, so there is no additional deck thickness.
    const length = height + (top ? 0 : deck);
    const rail = 0.09;
    d.box(
      key + ".guide",
      "ElevatorGuide",
      "rail",
      [x + (side * (x1 - x0 - rail)) / 2, y + length / 2, (z0 + z1) / 2],
      [rail, length, rail],
      solid,
    );
  }
  // A weatherproof strip above the lintel illuminates the loading line.
  // Its unlit finish remains visible when the recipe has no electrical supply.
  d.box(
    id + ".light",
    "LightStrip",
    "light",
    [x, y + head + 0.12, z1 + wall + 0.035],
    [opening * 0.75, 0.07, 0.07],
    { parent: id },
  );
  // 20 mm rubber seam on the face of the doors. The leaves own the contact.
  d.box(
    id + ".seal",
    "DoorSeal",
    "dark",
    [x, y + head / 2, z + leaf / 2 + 0.005],
    [0.02, head, 0.01],
    { parent: id },
  );
}

/**
 * @param d - Detailed site-space construction.
 * @param h - Clear wing limits and front approach.
 * @param parent - Circulation owner.
 * @param y - Supporting surface.
 * Two 80 mm painted lines identify the pedestrian aisle on both sides
 * of the transverse route. A 2 mm lift avoids coincident floor fragments.
 * Paint is optical only and does not create a trip edge in the physics recipe.
 */
function markings(d: Draft, h: Hall, parent: string, y: number): void {
  const half = h.coreWidth / 2;
  const at = y + 0.002;
  for (const side of [-1, 1]) {
    const z = h.z + side * 1.2;
    d.face(
      parent + (side < 0 ? ".rear" : ".front"),
      "WarningStripe",
      "accent",
      [0, 1, 0],
      [
        [h.x - half, at, z - 0.04],
        [h.x + half, at, z - 0.04],
        [h.x + half, at, z + 0.04],
        [h.x - half, at, z + 0.04],
      ],
      { parent },
    );
  }
}

/**
 * @param strips - Ordered box contacts of one slab, produced in the Near pass.
 * @param bearings - Append-only contact sink shared with the rest of the building.
 * Long faceted halls can contain hundreds of equal-width strips. Coalesce
 * consecutive neighbours only on a straight edge. Equal X limits are exact,
 * and the nanometre Z tolerance only absorbs midpoint reconstruction error.
 * The gap across any well remains a break in the run.
 */
function compact(strips: readonly Bearing[], bearings: Bearing[]): void {
  for (const next of strips) {
    const prev = bearings.at(-1);
    if (
      prev &&
      prev.id === next.id &&
      prev.center[0] === next.center[0] &&
      prev.size[0] === next.size[0] &&
      Math.abs(prev.center[2] + prev.size[2] / 2 - (next.center[2] - next.size[2] / 2)) < 1e-9
    ) {
      const back = prev.center[2] - prev.size[2] / 2,
        front = next.center[2] + next.size[2] / 2;
      bearings[bearings.length - 1] = {
        id: prev.id,
        center: [prev.center[0], prev.center[1], (back + front) / 2],
        size: [prev.size[0], prev.size[1], front - back],
      };
    } else bearings.push(next);
  }
}

/**
 * @param d - Single requested level. Near owns detailed contacts and service stock.
 * @param h - Fitted hall with an existing semantic owner and absolute site coordinates.
 * @param bearings - Output sink for the Near survey's faceted contact strips.
 * The shared slab solver clips the *same* wells on every LOD. A bare shell
 * retains each full floor, and grade always covers the exterior wall footprint.
 * No roof slab is implied. The roof pass owns the upper envelope and trusses.
 */
export function interior(d: Draft, h: Hall, bearings: Bearing[]): void {
  const { p } = h;
  const plan = p.interior ? servicePlan(h) : undefined;
  const holes: Well[] = [];
  if (plan?.stair) holes.push(plan.stair);
  if (plan?.lift) holes.push(plan.lift);
  // Vertical ribs and horizontal relief determine the fascia finish, matching
  // the shared slab's vertical-fin and horizontal-band terminology.
  const stock = {
    floors: p.floors,
    storeyHeight: p.storeyHeight,
    interior: p.interior,
    fins: p.ribs,
    bands: p.ornament,
  };
  for (let level = 0; level < p.floors; level++) {
    const y = level * p.storeyHeight;
    const owner = h.id + ".floor" + String(level);
    d.group(owner, "Storey", [h.x, y, h.z], h.id);
    const strips: Bearing[] = [];
    slab(
      d,
      stock,
      owner,
      level,
      level ? h.ring : offset(h.ring, p.wallThickness),
      level ? holes : [],
      strips,
    );
    compact(strips, bearings);
    if (!plan || d.level !== 0) continue;
    const top = level === p.floors - 1;
    const height = p.storeyHeight - deck - (top ? soffit : 0);
    const id = owner + ".inside";
    const aisle = id + ".aisle";
    d.group(id, "Interior", [h.x, y, h.z], owner);
    d.group(aisle, "Corridor", [h.x, y, h.z], id);
    markings(d, h, aisle, y);
    // The full-width transfer girder below an upper floor bears at the two
    // straight lateral walls, above the cross aisle rather than through a well.
    if (!top)
      d.box(
        id + ".girder",
        "TieBeam",
        "panel",
        [h.x, y + height - 0.12, h.z],
        [p.width, 0.24, 0.18],
        { parent: id, solid: true },
      );
    for (const [i, room] of plan.rooms.entries()) {
      const key = id + ".room" + String(i);
      const x = (room.x0 + room.x1) / 2;
      d.group(key, "Room", [x, y, (room.z0 + room.z1) / 2], id);
      enclosure(d, key, room, y, height, room.z1 + wall, top);
      // A local casing choice cannot displace an aperture or another room.
      const finish = d.random(key + ".jamb") < 0.5 ? "accent" : "rail";
      partition(
        d,
        { storeyHeight: height + deck, partitionThickness: wall },
        key,
        "entry",
        y,
        true,
        room.z1 + wall / 2,
        room.x0,
        room.x1,
        { at: x, width: p.openingWidth, finish },
      );
      // Steel lower panels protect the plaster beside the openings. Each
      // stops at the outside of its 50 mm jamb and stays inside the rebate.
      const panel = (room.x1 - room.x0 - p.openingWidth - 0.1) / 2;
      for (const side of [-1, 1]) {
        const at = side < 0 ? room.x0 + panel / 2 : room.x1 - panel / 2;
        d.box(
          key + (side < 0 ? ".west.plate" : ".east.plate"),
          "WallPanel",
          "panel",
          [at, y + 0.46, room.z1 + wall + 0.005],
          [panel, 0.92, 0.01],
          { parent: key },
        );
      }
      // Place the strip in the 50 mm zone over the lintel. Its highest
      // point (2.27 m) stays below even the lowest 2.38 m gallery soffit.
      d.box(
        key + ".light",
        "LightStrip",
        "light",
        [x, y + 2.245, room.z1 + wall + 0.035],
        [p.openingWidth, 0.05, 0.07],
        { parent: key },
      );
    }
    if (plan.lift) {
      const b = plan.lift;
      const key = aisle + ".lift";
      d.group(key, "ElevatorShaft", [(b.x0 + b.x1) / 2, y, (b.z0 + b.z1) / 2], aisle);
      enclosure(d, key, b, y, height, plan.front, top);
      freight(d, key, b, y, height, top);
    }
    if (plan.stair) {
      const b = plan.stair;
      const key = aisle + ".stair";
      d.group(key, "Staircase", [(b.x0 + b.x1) / 2, y, b.z1], aisle);
      // The last stair opens into the volume beneath the roof. Omit a local
      // cap here to keep full headroom over the final gallery arrival.
      enclosure(d, key, b, y, height + (top ? deck : 0), plan.front, false);
      staircase(d, p, key, level, plan, b);
    }
  }
}
