import { interiorTypes as sharedTypes } from "../../apartments/interior";
import { elevator, staircase } from "../../apartments/interior/core";
import { partition } from "../../apartments/interior/partitions";
import type { Well } from "../../apartments/interior/plan";
import type { Draft, Finish, V } from "../../houses/draft";
import type { Commercial } from "../parameters";
import type { Bank, FloorPlan } from "./plan";

export { deck, floorPlan, type FloorPlan } from "./plan";
// The common deck sweep accepts the same typed building dimensions. Keeping
// its wall projections and contact strips in one place prevents aperture drift.
export { slab } from "../../apartments/slab";

/** Shared construction semantics include individual treads, guides and jambs.
 * Only the private dwelling role is specific to the residential arrangement. */
export const interiorTypes = [
  ...sharedTypes.filter((type) => type !== "ApartmentUnit"),
  "Atrium",
  "GuardBase",
] as const;

/**
 * Build a row of open rooms. The shared partition routine measures piers
 * along increasing Z, while room numbering always starts beside the lobby.
 * @param d - Near stock owned by the current tower.
 * @param p - Validated dimensions and architectural influences.
 * @param parent - Floor interior assembly.
 * @param bank - Wall stations fitted to the actual inner facade.
 * @param y - Finished walking elevation, metres.
 */
function rooms(d: Draft, p: Commercial, parent: string, bank: Bank, y: number): void {
  const { side, direction, x } = bank;
  const id = parent + "." + bank.id;
  const first = bank.rooms[0];
  if (!first) throw new RangeError("Empty commercial room bank");
  const t = p.partitionThickness;
  const inner = x - (side * t) / 2;
  const outer = x + (side * t) / 2;
  // The aisle centre is 625 mm off the bare wall, halfway across the
  // narrowest rear path. The exposed face of a jamb projects only 14 mm.
  d.group(id, "Hallway", [inner - side * 0.625, y, first.cross], parent);

  // Keep all frames on one run coherent. A feature-local draw can change a
  // timber finish without moving any door when the seed or another bank changes.
  const finish = p.technology > 0.6 ? "rail" : d.random(id + ".trim") < 0.5 ? "wood" : "beam";
  const entries = [...bank.rooms.entries()];
  if (direction < 0) entries.reverse();
  const near = first.cross + (direction * t) / 2;
  let cursor = Math.min(near, bank.end);
  for (const [j, [i, room]] of entries.entries()) {
    const key = id + ".room" + String(i);
    // Place the room datum halfway through the guaranteed 1.6 m strip. An
    // oblique rear wall can make a nominal bounding-box centre inaccessible.
    d.group(key, "Room", [outer + side * 0.8, y, room.at], id);
    // The transverse lobby wall owns its corner. Other separators abut the
    // back of the door wall so neither collider protrudes into the aisle.
    partition(d, p, key, "cross", y, true, room.cross, i === 0 ? inner : outer, room.end);
    const next = entries[j + 1]?.[1];
    // Extend the pier exactly to the next 50 mm jamb, sharing one continuous
    // casting between openings. The last pier alone reaches the actual shell.
    const end = next ? next.at - p.openingWidth / 2 - 0.05 : Math.max(near, bank.end);
    partition(d, p, key, "door", y, false, x, cursor, end, {
      at: room.at,
      width: p.openingWidth,
      finish,
    });
    cursor = end;
  }
}

/**
 * Place guards directly outside the four edges of an upper deck opening.
 * A continuous base supports each infill, which in turn supports a handrail.
 * @param d - Near draft.
 * @param p - Appearance inputs. Solid panels and glass have identical clearance.
 * @param id - This storey's atrium.
 * @param y - Top of the occupied slab.
 * @param hole - Empty XZ rectangle through the slab.
 */
function guards(d: Draft, p: Commercial, id: string, y: number, hole: Well): void {
  const { x0, x1, z0, z1 } = hole;
  // The 100 mm planning allowance includes the whole cap. A slimmer leaf
  // stands between the two wider profiles, centred on their common axis.
  const breadth = 0.1;
  const glass = Math.max(p.technology, p.luxury, p.modern, p.highTech, p.scifi) > 0.5;
  for (const side of [-1, 1]) {
    for (const transverse of [true, false]) {
      const name = transverse ? (side < 0 ? ".back" : ".front") : side < 0 ? ".west" : ".east";
      const x = transverse ? (x0 + x1) / 2 : (side < 0 ? x0 : x1) + (side * breadth) / 2;
      const z = transverse ? (side < 0 ? z0 : z1) + (side * breadth) / 2 : (z0 + z1) / 2;
      /** @param suffix - Distinct occurrence inside this guard.
       * @param type - Registered meaning of this profile.
       * @param finish - Physical stock and visual role.
       * @param low - Bottom above the slab, metres.
       * @param high - Top above the slab, metres.
       * @param thickness - Width transverse to the member.
       * The X runs own the corners. Their extensions meet the outside faces
       * of the Z runs, including at changes of thickness between layers. */
      function piece(
        suffix: string,
        type: string,
        finish: Finish,
        low: number,
        high: number,
        thickness: number,
      ) {
        const length = transverse ? x1 - x0 + breadth + thickness : z1 - z0 + breadth - thickness;
        const size: V = transverse
          ? [length, high - low, thickness]
          : [thickness, high - low, length];
        d.box(id + name + suffix, type, finish, [x, y + (low + high) / 2, z], size, {
          parent: id,
          solid: true,
        });
      }
      // A 120 mm toe curb carries a recessed 40 mm infill. A 70 mm cap
      // brings the guard to 1.1 m, while the centre of the court stays clear.
      piece(".base", "GuardBase", "stone", 0, 0.12, breadth);
      piece(".panel", "Balustrade", glass ? "glass" : p.stairFinish, 0.12, 1.03, 0.04);
      piece(".cap", "Handrail", p.stairFinish === "wood" ? "beam" : "rail", 1.03, 1.1, breadth);
    }
  }
}

/**
 * Append all of one occupied floor in its stack's local frame. No runtime
 * dependencies remain to be filled in after the Near representation is built.
 * @param d - Job-local construction sink. Coarser visual passes skip this step.
 * @param p - Tower controls, including the tower's actual floor count.
 * @param parent - Storey assembly supplied by the tower survey.
 * @param plan - Same reservation used for openings in the deck and facade.
 */
export function interior(d: Draft, p: Commercial, parent: string, plan: FloorPlan): void {
  if (!p.interior || d.level !== 0) return;
  const { level, stair, lift, atrium } = plan;
  const y = level * p.storeyHeight;
  const id = parent + ".inside";
  const lobby = id + ".lobby";
  d.group(id, "Interior", [0, y, 0], parent);
  d.group(id + ".cross", "Corridor", [0, y, 0], id);
  d.group(lobby, "Lobby", [0, y, 0], id + ".cross");
  for (const bank of plan.banks) rooms(d, p, id, bank, y);

  /** Shared shaft stock expects the outer wall to belong to the floor planner.
   * Here a public passage runs beside it, so each shaft needs its own wall.
   * @param key - Existing stair or lift assembly.
   * @param well - Exact slab aperture as seen from the lobby. */
  function enclose(key: string, well: Well): void {
    const t = p.partitionThickness;
    const x = well.x1 < 0 ? well.x0 - t / 2 : well.x1 + t / 2;
    partition(d, p, key, "outer", y, false, x, well.z0 - t, well.z1 + t);
  }
  if (stair) {
    staircase(d, p, lobby, level, stair);
    enclose(lobby + ".stairs", stair);
  }
  if (lift) {
    elevator(d, p, lobby, level, lift);
    enclose(lobby + ".lift", lift);
  }
  if (atrium) {
    const court = id + ".atrium";
    d.group(court, "Atrium", [0, y, (atrium.z0 + atrium.z1) / 2], id);
    // The ground court is an uninterrupted extension of the public hall.
    if (level > 0) guards(d, p, court, y, atrium);
  }
}
