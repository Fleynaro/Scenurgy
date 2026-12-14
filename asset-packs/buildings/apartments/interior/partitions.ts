import type { Draft, Finish, V } from "../../houses/draft";
import type { Apartment } from "../parameters";
import { deck, reveal, type Unit } from "./plan";

/** Clear height below a framed opening, also used for the closed lift leaves. */
export const head = 2.12;
/** Width of the timber or metal liner outside the clear door opening. */
const jamb = 0.05;

/** Axis-aligned cut in a partition, measured at the finished faces of the two jambs. */
interface Opening {
  /** Centre along the wall, X for transverse walls and Z for longitudinal ones. */
  readonly at: number;
  /** Clear width before any optional door leaves. */
  readonly width: number;
  /** Physical frame stock. */
  readonly finish: Finish;
}

/**
 * Emit a wall or a framed aperture. Clipping the wall into solid pieces keeps render
 * surfaces and physical contact identical even where the doorway turns through 90°.
 * @param d - Wing-local near construction.
 * @param p - Admitted dimensions, including the actual floor spacing.
 * @param parent - Assembly that owns this face.
 * @param name - Local partition key within its owner.
 * @param y - Top of the supporting slab.
 * @param transverse - True when the wall runs along X, false for Z.
 * @param fixed - Station on the other horizontal axis.
 * @param start - Either limit of the run, allowing a mirrored plan.
 * @param end - Opposite limit.
 * @param door - Optional opening. The caller supplies any closing leaves separately.
 */
export function partition(
  d: Draft,
  p: Pick<Apartment, "storeyHeight" | "partitionThickness">,
  parent: string,
  name: string,
  y: number,
  transverse: boolean,
  fixed: number,
  start: number,
  end: number,
  door?: Opening,
): void {
  const id = parent + "." + name;
  const height = p.storeyHeight - deck;
  const t = p.partitionThickness;
  const lo = Math.min(start, end);
  const hi = Math.max(start, end);

  /** @param suffix - Stable piece within the wall.
   * @param type - Public vocabulary entry for this piece.
   * @param role - Construction material slot.
   * @param a - Lower horizontal limit. @param b - Upper horizontal limit.
   * @param base - Distance above floor. @param top - Height above floor.
   * @param thickness - Full depth across the wall or casing. */
  function piece(
    suffix: string,
    type: string,
    role: Finish,
    a: number,
    b: number,
    base: number,
    top: number,
    thickness: number,
  ): void {
    const mid = (a + b) / 2;
    const center: V = [transverse ? mid : fixed, y + (base + top) / 2, transverse ? fixed : mid];
    const size: V = [transverse ? b - a : thickness, top - base, transverse ? thickness : b - a];
    d.box(id + suffix, type, role, center, size, { parent, solid: true });
  }
  if (!door) {
    piece("", "Partition", "plaster", lo, hi, 0, height, t);
    return;
  }
  // 50 mm jambs occupy the rough opening. A 14 mm projection on each side makes
  // the material boundary readable without changing the promised clear width.
  const casing = t + 2 * reveal;
  const a = door.at - door.width / 2;
  const b = door.at + door.width / 2;
  // At a shared pier the previous room already filled the entire interval.
  if (lo !== a - jamb) piece(".before", "Partition", "plaster", lo, a - jamb, 0, height, t);
  piece(".after", "Partition", "plaster", b + jamb, hi, 0, height, t);
  piece(".above", "Partition", "plaster", a - jamb, b + jamb, head + jamb, height, t);
  piece(".left", "DoorJamb", door.finish, a - jamb, a, 0, head, casing);
  piece(".right", "DoorJamb", door.finish, b, b + jamb, 0, head, casing);
  piece(".head", "DoorLintel", door.finish, a - jamb, b + jamb, head, head + jamb, casing);
}

/**
 * The private hall runs parallel to Z, even for a flat entered through a transverse
 * wall. Every room has its own door. No route to another room crosses private space.
 * @param d - Near draft in the wing frame.
 * @param p - Admitted controls.
 * @param parent - Interior assembly of one storey.
 * @param unit - Measured limits and named room sequence.
 * @param y - Walking elevation in metres.
 */
export function apartment(d: Draft, p: Apartment, parent: string, unit: Unit, y: number): void {
  const { sign, inner, outer, cross, publicRun, privateRun, rooms } = unit;
  const id = parent + "." + unit.name;
  const hall = id + ".hall";
  const x = (inner + outer) / 2;
  const t = p.partitionThickness;
  // Address one coherent trim choice per household. The seed cannot change clearance.
  const finish = d.random(id + ".joinery") < 0.5 ? "beam" : "wood";
  const door = { width: p.openingWidth, finish } as const;
  d.group(id, "ApartmentUnit", [x, y, cross?.z ?? 0], parent);
  d.group(hall, "Hallway", [x, y, (privateRun[0] + privateRun[1]) / 2], id);
  if (cross) {
    // The cross wall owns the corner. Longitudinal walls start at its inner face.
    partition(d, p, hall, "side", y, false, inner, ...publicRun);
    partition(d, p, hall, "entry", y, true, cross.z, inner - (sign * t) / 2, cross.end, {
      ...door,
      at: x,
    });
  } else {
    partition(d, p, hall, "entry", y, false, inner, ...publicRun, { ...door, at: 0 });
  }

  let cursor = privateRun[0];
  for (const [i, room] of rooms.entries()) {
    const owner = id + ".room" + String(i);
    const z = (room.back + room.front) / 2;
    // The 1.6 m strip secured by the planner contains the room datum at its midpoint.
    d.group(owner, "Room", [outer + sign * (t / 2 + 0.8), y, z], id);
    if (room.divider !== undefined)
      partition(
        d,
        p,
        owner,
        "divider",
        y,
        true,
        room.back - t / 2,
        outer + (sign * t) / 2,
        room.divider,
      );
    // Share one uninterrupted pier between consecutive doors. Its end is the
    // exact low edge of the next jamb, computed in the same order as partition().
    // Only the final pier reaches the shell, beyond the doorway allocation chord.
    const next = rooms[i + 1];
    const limit = next ? (next.back + next.front) / 2 - p.openingWidth / 2 - jamb : privateRun[1];
    partition(d, p, owner, "door", y, false, outer, cursor, limit, { ...door, at: z });
    cursor = limit;
  }
}
