import type { Vec3 } from "@scenurgy/contracts";
import { waistRise } from "./refit-profile";
import { metres } from "../cruiser/mesh";
import type { VenatorParameters } from "./parameters";

/** Reference drawing in metres at length 1000, +Z forward, +Y up. All origins
 * are finished floor centres, not the centres of the bounding volumes. The
 * second bay faces the starboard waist, not the stern drive bank. */
export const venatorDatums = {
  main: [0, -9, 218],
  aft: [78, -9, -119],
  bridge: [24, 160.4, -157],
  shaft: [24, -9, -220],
} as const satisfies Record<string, Vec3>;

/** A local box uses width X, depth Z and interior headroom Y. The top opening
 * is narrower than the hangar: a six-metre gallery runs down either side.
 * The auxiliary opening is narrower than the room for its two jambs.
 * The visor sits between the existing two armour bevels of the command pod. */
export const venatorSockets = {
  main: { width: 52, depth: 400, height: 24, clearWidth: 40 },
  aft: { width: 64, depth: 74, height: 18.5, clearWidth: 48, clearHeight: 18 },
  bridge: { width: 20, depth: 22, height: 4.6, sill: 0.8, clearHeight: 2.9 },
} as const;

// The standalone walkable layout still shares a level crew spine. The
// exterior room is a separate rigid installation: use the same translated
// origin for its mesh, floor socket, aperture, guides and clearances.
// Because the old edges are symmetric and only the upper one moved, the
// new centre of both visible flanks is exactly half that displacement.
const [waistX, , waistZ] = venatorDatums.aft;
export const waistCentreY = waistRise(waistZ) / 2;
export const mountedAft: Vec3 = [waistX, waistCentreY - venatorSockets.aft.clearHeight / 2, waistZ];

/** Drawing-space bulkhead of the exterior-only service recess. The lightweight
 * reveal ends before the wing root. It is not another occupied hangar. */
export const waistBack = venatorDatums.aft[0] + venatorSockets.aft.depth / 2 - 22;

/** Mount a metrically complete local module by scaling its axes FIRST,
 * rotating around +Y in degrees (+90 sends +Z to +X), then translating.
 * Apply the inverse transpose to normals. This transform belongs only to
 * the ship inspection model, never to the standalone walking floor plan. */
export interface VenatorMount {
  /** Finished floor centre in physical ship metres. */ readonly position: Vec3;
  /** Dimensionless local XYZ stretch relative to the reference ship. */ readonly scale: Vec3;
  /** Front bearing in degrees about +Y. */ readonly yaw: 0 | 90;
}

type Dimensions = Pick<VenatorParameters, "length" | "beam" | "bridgeHeight">;

/** @param p - Validated exterior proportions, shared with the skin writer.
 * @returns Physical mounts. The paired pylons stretch above their common
 * Y=44 shoulder, rather than stretching the entire ship about its origin.
 */
export function venatorMounts(p: Dimensions) {
  const [x, y, z] = metres(p, [1, 1, 1]);
  const [bx, by, bz] = venatorDatums.bridge;
  const k = p.bridgeHeight / 100;
  return {
    main: { position: metres(p, venatorDatums.main), scale: [x, y, z], yaw: 0 },
    aft: { position: metres(p, mountedAft), scale: [z, y, x], yaw: 90 },
    bridge: { position: metres(p, [bx, 44 + (by - 44) * k, bz]), scale: [x, y * k, z], yaw: 0 },
  } as const satisfies Record<keyof typeof venatorSockets, VenatorMount>;
}
