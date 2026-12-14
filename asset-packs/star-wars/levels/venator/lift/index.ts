import { liftTravel } from "./travel";
import { fixed } from "../../shared/assembly";
import { TowerStock, mouth, type Lod } from "../bridge/stock";
import { liftControls, type VenatorLiftControls } from "./controls";
import { drawLift } from "./shaft";
export { venatorLiftSymbols } from "./identity";
export { venatorLiftFields, venatorLiftDefaults, type VenatorLiftControls } from "./controls";

/** @param edits - Two fixed stops at 0 and rise; the room side is always
 * a real open socket. It ends at a solid landing door at the vacant stop.
 * @returns As-built contacts, room sockets and separately playable trip
 * (never a claim that the two decks are presently walkable end-to-end). */
export async function buildVenatorLift(lod: Lod = 0, edits: Partial<VenatorLiftControls> = {}) {
  const c = liftControls({ ...edits, lod });
  const lower = mouth("lift", "lower", [0, 0, -c.depth / 2], -1, c.portalWidth, c.portalHeight);
  const upper = mouth("lift", "upper", [0, c.rise, c.depth / 2], 1, c.portalWidth, c.portalHeight);
  const stops = ([lower, upper] as const).map(({ port, socket }) => ({
    id: port.id,
    port,
    socket,
    occupied: port.id === c.parkedAt,
    carPose: { ...fixed, position: [0, socket.at[1], 0] as const },
  }));
  const transfer = {
    mode: "static" as const,
    parkedAt: c.parkedAt,
    stops,
    car: "lift.car",
    carPose: { ...fixed, position: [0, c.parkedAt === "lower" ? 0 : c.rise, 0] as const },
  };
  const yard = new TowerStock("lift", lod, c);
  const result = await yard.finishModule(() => {
    drawLift(yard, c);
  }, [lower.port, upper.port]);
  const mechanisms = liftTravel(c, result.meshes);
  const moving = new Set(
    mechanisms.controls.flatMap((control) => control.outputs.map((o) => o.part)),
  );
  const movingContacts = yard.contactBindings.filter(({ part }) => moving.has(part));
  return { ...result, c, lower, upper, transfer, mechanisms, movingContacts };
}
export { poseLiftContacts } from "./travel";
export { venatorLiftCards } from "./gallery";
