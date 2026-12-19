import type { Vec3 } from "@scenurgy/contracts";
import { metres } from "../cruiser/mesh";
import { bay } from "./loft";

import { shutterLeadingEdge } from "./shutter-plan";

export interface HandHangarDimensions {
  readonly length: number;
  readonly beam: number;
  readonly bayOpening: number;
}

/** One Levels deck spans the existing transverse cut; original +Z faces port,
 * original +X faces the bow. Keep the two gate faces just inside the physical
 * shutters and preserve both exterior thresholds. Datum is finished floor. */
export const handDeck = {
  sourceWidth: 90,
  sourceDepth: 120,
  sourceHeight: 18,
  halfDepth: 95.35,
  halfWidth: (bay.fore - bay.aft) / 2 - 0.3,
  floor: bay.floor + 0.16,
  top: bay.top - 0.16,
  z: (bay.fore + bay.aft) / 2,
  aperture: 0.9375,
  head: 0.7,
  bevel: 0.115,
} as const;

/** Local metre frame for physics, camera and the visual gate. Width and height
 * exclude the real sliding leaves. Four diagonal corners are conservatively
 * rounded inwards by using the larger chamfer extent. The central empty deck
 * is reserved for walking: side crew exits do not lead to other levels yet. */
export function handHangarFrame(p: HandHangarDimensions, side: -1 | 1) {
  const d = handDeck;
  const h = (d.top - d.floor) * d.head;
  const size = p.length / 1000;
  const fieldExtent = d.aperture * d.halfWidth;
  const fore = d.z + fieldExtent;
  const aft = Math.min(fore, Math.max(d.z - fieldExtent, shutterLeadingEdge(p.bayOpening)));
  const centre = (aft + fore) / 2;
  const halfWidth = (fore - aft) / 2;
  return {
    threshold: metres(p, [97 * side, d.floor + h / 2, centre]),
    outward: [side, 0, 0] as Vec3,
    halfWidth: halfWidth * size,
    halfHeight: (h / 2) * size,
    bevel:
      d.sourceHeight *
      d.head *
      d.bevel *
      Math.max((2 * d.halfWidth) / d.sourceWidth, (d.top - d.floor) / d.sourceHeight) *
      size,
    open: halfWidth > 0,
    touchdown: metres(p, [side * 48, d.floor, d.z]),
    walkMin: metres(p, [-d.halfDepth + 4, d.floor, d.z - d.halfWidth + 4]),
    walkMax: metres(p, [d.halfDepth - 4, d.floor + h, d.z + d.halfWidth - 4]),
  };
}
