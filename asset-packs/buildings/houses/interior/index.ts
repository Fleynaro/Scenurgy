import type { Draft } from "../draft";
import type { House } from "../parameters";
import { deck, plan, reveal, type Bay, type Plan, type Side } from "./plan";
import { stairwell } from "./stair";

export { partitionStops } from "./plan";

/** Construction vocabulary shared by the pack registration and the near geometry. */
export const interiorTypes = [
  "Interior",
  "Storey",
  "Room",
  "Partition",
  "DoorJamb",
  "DoorLintel",
  "Skirting",
  "FloorSlab",
  "Ceiling",
  "Staircase",
  "StairFlight",
  "StairTread",
  "StairLanding",
  "Handrail",
  "NewelPost",
  "Balustrade",
] as const;

/**
 * Cut a real opening in the corridor face and add a transverse wall only on the rear edge.
 * The adjacent room then ends at that wall without duplicating it.
 * @param d - Current near representation.
 * @param p - Validated room dimensions and framing.
 * @param layout - Horizontal limits reserved before construction.
 * @param parent - Owning storey.
 * @param y - Finished walking elevation in metres.
 * @param side - X-negative or X-positive side of the common corridor.
 * @param bay - This room's clear Z interval.
 * @param index - Zero-based position from the rear, independent of geometry order.
 */
function room(
  d: Draft,
  p: House,
  layout: Plan,
  parent: string,
  y: number,
  side: Side,
  bay: Bay,
  index: number,
): void {
  const id = parent + "." + side + String(index);
  const sign = side === "left" ? -1 : 1;
  const t = p.partitionThickness;
  const width = layout.x - layout.passage - t;
  const x = sign * (layout.x - width / 2);
  const z = (bay.rear + bay.front) / 2;
  const face = sign * (layout.passage + t / 2);
  const height = p.storeyHeight - deck;
  const middle = y + height / 2;
  d.group(id, "Room", [x, y, z], parent);
  const solid = { parent: id, solid: true };
  if (bay.divider) {
    d.box(
      id + ".divider",
      "Partition",
      "plaster",
      [x, middle, bay.rear - t / 2],
      [width, height, t],
      solid,
    );
  }
  // The timber liner fits *outside* the clear 2.12 m door and its requested width.
  // Splitting the wall into two piers and a lintel preserves that same empty prism
  // in the physical volume. Neither a leaf nor an invisible door collider is needed.
  const door = 2.12;
  const jamb = 0.055;
  const opening = p.openingWidth + 2 * jamb;
  const above = height - door - jamb;
  d.box(
    id + ".over",
    "Partition",
    "plaster",
    [face, y + height - above / 2, z],
    [t, above, opening],
    solid,
  );
  d.box(
    id + ".head",
    "DoorLintel",
    "beam",
    [face, y + door + jamb / 2, z],
    [t + 2 * reveal, jamb, opening],
    solid,
  );
  for (const dir of [-1, 1]) {
    const label = dir < 0 ? ".rear" : ".front";
    const end = dir < 0 ? bay.rear - (bay.divider ? t : 0) : bay.front;
    const inner = z + (dir * opening) / 2;
    const length = Math.abs(end - inner);
    const centre = (end + inner) / 2;
    d.box(id + label, "Partition", "plaster", [face, middle, centre], [t, height, length], solid);
    d.box(
      id + label + ".jamb",
      "DoorJamb",
      "beam",
      [face, y + door / 2, z + (dir * (opening - jamb)) / 2],
      [t + 2 * reveal, door, jamb],
      solid,
    );
    // The 100 mm skirting meets the casing on the passage face and stops at the doorway.
    d.box(
      id + label + ".skirt",
      "Skirting",
      "wood",
      [sign * (layout.passage - reveal / 2), y + 0.05, centre],
      [reveal, 0.1, length],
      { parent: id },
    );
  }
}

/**
 * A corner subtraction leaves exactly two rectangles. Both the structural layer and
 * the lighter soffit follow their union, including the hole at the landing.
 * @param d - Target detailed draft.
 * @param layout - Clear wall dimensions and optional stair reservation.
 * @param parent - Storey below the deck.
 * @param y - Walking level above or attic cap elevation.
 * @param top - A roof cap has no further stair connection.
 */
function ceiling(d: Draft, layout: Plan, parent: string, y: number, top: boolean): void {
  const { x, z, stair } = layout;
  /** @param name - Local plate identity. @param cx - X centre in metres.
   * @param cz - Z centre. @param width - Full X span. @param depth - Full Z span. */
  function plate(name: string, cx: number, cz: number, width: number, depth: number): void {
    const id = parent + "." + name;
    // Separate 20 mm plaster layer, with no coplanar exposed surfaces.
    const lining = 0.02;
    d.box(
      id,
      "FloorSlab",
      "floor",
      [cx, y - (deck - lining) / 2, cz],
      [width, deck - lining, depth],
      { parent, solid: true },
    );
    d.box(
      id + ".soffit",
      "Ceiling",
      "light",
      [cx, y - deck + lining / 2, cz],
      [width, lining, depth],
      { parent, solid: true },
    );
  }
  if (!stair || top) {
    plate("cap", 0, 0, 2 * x, 2 * z);
    return;
  }
  const opposite = -stair.sign * x;
  plate("lobby", 0, (stair.front + z) / 2, 2 * x, z - stair.front);
  plate(
    "side",
    (opposite + stair.edge) / 2,
    (stair.front - z) / 2,
    Math.abs(opposite - stair.edge),
    stair.front + z,
  );
}

/**
 * @param d - The provider's detailed draft. The shell owns foundation, walls and threshold.
 * @param p - Fully decoded house request. No geometry or mutable state is cached here.
 */
export function interior(d: Draft, p: House): void {
  if (!p.interior || d.level !== 0) return;
  const layout = plan(p);
  d.group("inside", "Interior", [0, p.plinth, 0]);
  for (let level = 0; level < p.floors; level++) {
    const id = "inside.f" + String(level);
    const y = p.plinth + level * p.storeyHeight;
    d.group(id, "Storey", [0, y, 0], "inside");
    ceiling(d, layout, id, y + p.storeyHeight, level === p.floors - 1);
    if (layout.stair) stairwell(d, p, id, layout.stair, -layout.z, level);
    for (const side of ["left", "right"] as const) {
      layout.wings[side].forEach((bay, i) => {
        room(d, p, layout, id, y, side, bay, i);
      });
    }
  }
}
