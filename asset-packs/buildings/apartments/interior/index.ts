import type { Draft } from "../../houses/draft";
import type { Apartment } from "../parameters";
import { elevator, staircase } from "./core";
import { apartment } from "./partitions";
import type { FloorPlan } from "./plan";

export { deck, floorPlan, type FloorPlan, type Well } from "./plan";

/** Semantic construction vocabulary. Existing Buildings parts retain their shared names. */
export const interiorTypes = [
  "Interior",
  "Lobby",
  "Corridor",
  "ApartmentUnit",
  "Hallway",
  "Room",
  "Partition",
  "DoorJamb",
  "DoorLintel",
  "Staircase",
  "StairFlight",
  "StairTread",
  "StairLanding",
  "Balustrade",
  "Handrail",
  "NewelPost",
  "ElevatorShaft",
  "ElevatorDoor",
  "ElevatorGuide",
  "DoorSeal",
] as const;

/**
 * Append only the requested storey's detailed stock. The wing builder owns horizontal
 * decks, the exterior threshold and all transforms out of the local reference frame.
 * @param d - Job-local construction sink, never shared across detail levels.
 * @param p - Resolved wing with its actual storey count.
 * @param parent - Floor owner. IDs remain independent of perimeter segmentation.
 * @param plan - The exact horizontal reservation already used to cut the lower deck.
 */
export function interior(d: Draft, p: Apartment, parent: string, plan: FloorPlan): void {
  if (d.level !== 0 || !p.interior) return;
  const id = parent + ".inside";
  const lobby = id + ".lobby";
  const y = plan.level * p.storeyHeight;
  d.group(id, "Interior", [0, y, 0], parent);
  d.group(id + ".corridor", "Corridor", [0, y, -p.hallWidth / 2], id);
  d.group(lobby, "Lobby", [0, y, 0], id + ".corridor");
  for (const unit of plan.units) apartment(d, p, id, unit, y);
  if (plan.stair) staircase(d, p, lobby, plan.level, plan.stair);
  if (plan.lift) elevator(d, p, lobby, plan.level, plan.lift);
}
