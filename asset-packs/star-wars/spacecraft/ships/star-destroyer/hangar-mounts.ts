import type { AssetBounds } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { hangar } from "./layout";
import { mb2EmbeddedHangarSize as room } from "../../../levels/mb2-sdestroyer/embedded-hangar-frame";

/** Drawing metres at the 1,600 m reference hull. Two equal Levels rooms enter
 * the aft bulkhead of the large keel well, not its floor or the forward shuttle
 * recess. Original width/height/depth are kept; the only allowed rescaling is
 * the existing uniform class-length setting. */
export const mb2Dock = {
  halfWidth: room.openingWidth / 2,
  clearHeight: room.openingHeight,
  floor: -28,
  centerX: 26,
  z: hangar.aft,
  roomWidth: room.width,
  roomHeight: room.height,
  roomDepth: room.depth,
} as const;
export type DockSide = -1 | 1;
export const dockSides = [-1, 1] as const;

/** @param side - ISO view: port is negative X. @returns Independent instance prefix. */
export const dockOwner = (side: DockSide) => "mb2Hangar." + (side < 0 ? "port" : "starboard");

/** @param side - Installed room occurrence. @param v - Room-local metres, +Z inward.
 * @param scale - Positive class-length / reference-length. @returns Hull-space metres.
 * A half-turn, not a reflection, keeps triangle winding and both chair rows intact. */
export const dockPoint = (side: DockSide, v: Vec3, scale = 1): Vec3 => [
  (side * mb2Dock.centerX - v[0]) * scale,
  (mb2Dock.floor + v[1]) * scale,
  (mb2Dock.z - v[2]) * scale,
];

/** @param scale - Hull length divided by 1,600. @returns Protected air envelopes behind
 * both mouths. Outside these envelopes original hull stock remains on every side. */
export const mb2DockAir = (scale: number): AssetBounds[] =>
  dockSides.map((side) => ({
    min: dockPoint(side, [mb2Dock.roomWidth / 2, 0, mb2Dock.roomDepth], scale),
    max: dockPoint(side, [-mb2Dock.roomWidth / 2, mb2Dock.roomHeight, 0], scale),
  }));

/** @param box - One stock contact prism. @param voidBox - Room exclusion.
 * @returns Up to six disjoint prisms that cover the exact difference. The two
 * transverse slabs precede the floor/ceiling slabs; depth caps only cover the
 * residual cross-section, so no remaining cell can intrude into the room. */
export function subtractDockAir(box: AssetBounds, voidBox: AssetBounds): AssetBounds[] {
  const [x0, y0, z0] = box.min,
    [x1, y1, z1] = box.max;
  const a = Math.max(x0, voidBox.min[0]),
    b = Math.min(x1, voidBox.max[0]);
  const c = Math.max(y0, voidBox.min[1]),
    d = Math.min(y1, voidBox.max[1]);
  const e = Math.max(z0, voidBox.min[2]),
    f = Math.min(z1, voidBox.max[2]);
  if (a >= b || c >= d || e >= f) return [box];
  const pieces: AssetBounds[] = [];
  const keep = (min: Vec3, max: Vec3) => {
    if (min[0] < max[0] && min[1] < max[1] && min[2] < max[2]) pieces.push({ min, max });
  };
  keep([x0, y0, z0], [a, y1, z1]);
  keep([b, y0, z0], [x1, y1, z1]);
  keep([a, y0, z0], [b, c, z1]);
  keep([a, d, z0], [b, y1, z1]);
  keep([a, c, z0], [b, d, e]);
  keep([a, c, f], [b, d, z1]);
  return pieces;
}
