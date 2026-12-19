import type { Vec3 } from "@scenurgy/contracts";
import { waistRise } from "./refit-profile";
import { metres } from "../cruiser/mesh";
import type { VenatorParameters } from "./parameters";

/** Reference drawing in metres at length 1000, +Z forward, +Y up. All origins
 * are finished floor centres, not the centres of the bounding volumes. The
 * original lateral datum is the positive-X mount below the starboard tower.
 * The port room uses the opposite flank, not the stern drive bank. */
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

/** Port (-1) and starboard (+1), following the ship's transverse axis. */
export type SideHangarSide = -1 | 1;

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
  /** Front bearing in degrees about +Y. */ readonly yaw: -90 | 0 | 90 | 180;
}

type Dimensions = Pick<VenatorParameters, "length" | "beam" | "bridgeHeight">;

/** Surveyed room dimensions are independent of the ship's historical stock
 * bridge socket. The source faces -Z, and has width 16.48 m, visor at about
 * z=-4.75 and most aft closure at z=18.91. Both upper capsule centres are
 * 24 m off-axis in the nominal vessel, without parity-flipping the interior.
 * The plate face of the unmodified head is z=-146. Register the glazing
 * just inside it and reserve enough vertical clearance for the recessed pits
 * above the Y=155.7 undertray. The room occupies only the forward part of
 * each very long head: tower, aft equipment and roof remain genuine hull. */
export const pairedBridgeDatum = {
  x: 24,
  floorY: 159.88,
  z: -150.98,
  /** Local room stretch in nominal drawing space; the ship sliders apply afterwards. */
  scale: [1.5, 1.45, 1],
  /** Stern wall is z=-169.89 after the half turn; retain 2.11 m aft clearance. */
  aftLimit: -172,
  /** Pod lower structural tray below all occupied pits. */
  trayY: 155.7,
  /** Forward edge of the outer belt's old side cheeks at z=-150.8. Start the new collar
   * behind that bend so outer visor facets are also unobstructed. */
  openingAftZ: -152.65,
  /** Aft boundary of the separate side throat, 0.775 m astern of its
   * matching 5.345 m finish edge. Holds three trapezoidal sidelights. */
  sideWindowAftZ: -157.1,
} as const;

/** @param room - Point in the measured room's right-handed metre frame.
 * @param side - Port (-1) or starboard (+1) tower. Both rooms face forward.
 * @returns Nominal hull drawing point (before effective beam/length/rake). */
export function pairedBridgeDrawingPoint([x, y, z]: Vec3, side: -1 | 1): Vec3 {
  const d = pairedBridgeDatum;
  return [side * d.x - x * d.scale[0], d.floorY + y * d.scale[1], d.z - z * d.scale[2]];
}

/** @param p - Scaled ship controls.
 * @param side - Stable tower occurrence, never an interior mirror.
 * @returns World-space origin and anisotropic fit for the standalone bridge. */
export function pairedBridgeMount(p: Dimensions, side: -1 | 1): VenatorMount {
  const [x, y, z] = metres(p, pairedBridgeDatum.scale);
  const k = p.bridgeHeight / 100;
  const [cx, cy, cz] = pairedBridgeDrawingPoint([0, 0, 0], side);
  return { position: metres(p, [cx, 44 + (cy - 44) * k, cz]), scale: [x, y * k, z], yaw: 180 };
}

/** @param p - Physical hull proportions.
 * @param side - Port (-1) or starboard (+1).
 * @returns A proper right-handed side room transform, with its local +Z gate
 * facing that flank and its original markings, normals and winding intact. */
export function sideHangarMount(p: Dimensions, side: SideHangarSide): VenatorMount {
  const [x, y, z] = metres(p, [1, 1, 1]);
  const [cx, cy, cz] = mountedAft;
  // Local width is along ship Z after the quarter-turn. Apply the beam
  // factor to room depth, not width. A negative scale would mirror labels.
  return { position: metres(p, [side * cx, cy, cz]), scale: [z, y, x], yaw: side < 0 ? -90 : 90 };
}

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
    aft: sideHangarMount(p, 1),
    bridge: { position: metres(p, [bx, 44 + (by - 44) * k, bz]), scale: [x, y * k, z], yaw: 0 },
  } as const satisfies Record<keyof typeof venatorSockets, VenatorMount>;
}
