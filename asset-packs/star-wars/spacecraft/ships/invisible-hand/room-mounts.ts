import type { Vec3 } from "@scenurgy/contracts";
import { metres } from "../cruiser/mesh";
import type { HandParameters } from "./parameters";

type HandRoom = "grievous" | "dooku" | "escape";
type Shape = Pick<HandParameters, "beam" | "length" | "bridgeHeight">;
type Mount = { base: Vec3; scale: Vec3 };
/** Coordinates follow the exterior drawing (+Z bow). Separate authored rooms
 * keep their furniture, openings and aspect; they never stretch to span the vessel. */
export const handRoomMounts: Record<HandRoom, Mount> = {
  grievous: { base: [0, 40.55, 360.0], scale: [0.56, 0.72, 1.05] },
  dooku: { base: [0, 196.1, -357.8], scale: [0.67, 0.82, 1.06] },
  escape: { base: [0, 31.7, 332], scale: [1, 1, 1] },
};
export function handRoomPoint(room: HandRoom, local: Vec3, p: Shape): Vec3 {
  const { base: b, scale: s } = handRoomMounts[room];
  const y = b[1] + local[1] * s[1];
  return metres(p, [
    b[0] + local[0] * s[0],
    room === "dooku" ? 68 + ((y - 68) * p.bridgeHeight) / 100 : y,
    b[2] + local[2] * s[2],
  ]);
}

/** Fixed installation datums select exact dimensions from the otherwise adjustable Levels recipe.
 * These shared metre-space values locate the weather shell throat and clearance behind the opening. */
export const handSalonFixture = {
  halfWidth: 16, aft: -14, sill: 1.04, rake: 2.45, height: 10.6, cowl: 2.1,
  upperHeight: 2.6, portalX: 0, portalWidth: 4.2, portalHeight: 3.8,
};
const { base: [,, aftZ], scale: [sx,sy,sz] } = handRoomMounts.dooku;
const atY = (y: number) => handRoomMounts.dooku.base[1] + y * sy;
export const salonJunction = {
  floor: atY(0),
  sill: atY(handSalonFixture.sill),
  head: atY(handSalonFixture.height - handSalonFixture.cowl),
  roof: atY(handSalonFixture.height),
  width: handSalonFixture.halfWidth * sx,
  flare: (handSalonFixture.halfWidth + handSalonFixture.rake) * sx,
  // Place the exterior termination just aft of the actual Levels' bulkhead.
  z: aftZ + handSalonFixture.aft * sz - 0.07,
  gateHalf: handSalonFixture.portalWidth * sx * 0.5 + 0.03,
  gateBottom: atY(handSalonFixture.upperHeight) - 0.03,
  gateTop: atY(handSalonFixture.upperHeight + handSalonFixture.portalHeight) + 0.03,
};
