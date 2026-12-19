import type { Vec3 } from "@scenurgy/contracts";
import { metres } from "../cruiser/mesh";
import type { HandParameters } from "./parameters";
import { grievousAftPortal } from "../../../levels/invisible-hand/grievous-bridge/reference-frame";

type HandRoom = "grievous" | "dooku" | "escape";
type Shape = Pick<HandParameters, "beam" | "length" | "bridgeHeight">;
type Mount = { base: Vec3; scale: Vec3 };

/** Exact forward face of the unmodified upper dark service spine. User's
 * port-view arrow hits this planar Z=361 steel cap; the underlying hull
 * tapers independently. These are ship drawing metres before ship scale. */
export const grievousSpineEnd = { z: 361, y: 43.5, width: 5, height: 3 } as const;

const grievousScale: Vec3 = [0.56, 0.72, 1.05];
const grievousFloor = grievousSpineEnd.y - (grievousAftPortal.half[0][1] * grievousScale[1]) / 2;

/** Short physical landing within the existing spine, not a new long
 * corridor. Start just forward of the unmodified stock box at Z=358.
 * The liner's front plane exactly equals the rear rim of the Levels. */
export const grievousSpinePortal = {
  floor: grievousFloor,
  head: grievousFloor + grievousAftPortal.half[0][1] * grievousScale[1],
  halfWidth: grievousAftPortal.half[2][0] * grievousScale[0],
  back: 358.04,
  front: grievousSpineEnd.z,
} as const;
/** Coordinates follow the exterior drawing (+Z bow). Separate authored rooms
 * keep their furniture, openings and aspect; they never stretch to span the vessel. */
export const handRoomMounts: Record<HandRoom, Mount> = {
  // Install the *rear door* against the existing fore cap, rather than
  // aligning the cabin centre over the spine. The two planes meet exactly:
  // roomOrigin.z + (-10.56125)*1.05 = 361; the nose points forward.
  grievous: {
    base: [0, grievousFloor, grievousSpineEnd.z - grievousAftPortal.station * grievousScale[2]],
    scale: grievousScale,
  },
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
