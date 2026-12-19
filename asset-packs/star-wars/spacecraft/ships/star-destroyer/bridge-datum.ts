import type { Vec3 } from "@scenurgy/contracts";
import { bridgeServiceHalfWidth } from "../../../levels/venator/replacement-bridge/decks";

/** Unscaled drawing coordinates, in metres at the 1,600 m class length.
 * The arrow in the head-on reference points to the dark upper-centre
 * recess, above the old fake light band and between the sensor spheres.
 * Cut only a room-height opening in the original 296 m command head.
 * The lips follow the pressure casing, not a flared opening around the glass. */
export const commandSocket = {
  halfWidth: 9,
  sillY: 285.28,
  headerY: 289.88,
  floorY: 287,
  roomZ: -456.85,
  centrePanelHalfWidth: 17,
  centreFaceZ: -457,
  edgeFaceZ: -459,
} as const;

/** @param x - Signed horizontal position on the original central fascia.
 * @returns Exact forward face Z of the inward station band. Its two panels
 * are planar individually and meet at the centreline. */
export function commandFasciaZ(x: number): number {
  const d = commandSocket;
  return d.centreFaceZ + (d.edgeFaceZ - d.centreFaceZ) * (Math.abs(x) / d.centrePanelHalfWidth);
}

/** Largest allowable exterior reach of the installed ceiling service stock.
 * Include the widest collar and leave a small engineering clearance behind
 * the sloping original exterior. The native aft service stations do not move. */
export function imperialBridgeServiceLead(): number {
  return commandSocket.roomZ - commandFasciaZ(bridgeServiceHalfWidth) + 0.13;
}

/** @param local - Measured room metres (nose is -Z in the surveyed donor).
 * @param scale - Positive uniform scale of the whole ship from its class length.
 * @returns The rigid half-turn about Y and the same translation used by the
 * exterior fairing. No independent room resize or reversed triangle order. */
export function commandBridgePoint([x, y, z]: Vec3, scale = 1): Vec3 {
  return [-scale * x, scale * (commandSocket.floorY + y), scale * (commandSocket.roomZ - z)];
}
