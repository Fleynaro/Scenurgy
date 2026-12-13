import type { GalleryStage, GalleryValues } from "@scenurgy/asset-sdk";
import { venatorDatums } from "../../spacecraft/ships/venator/mounts";
import { interiorStage } from "../shared/interior-stage";
import type { VenatorBridgeControls } from "./bridge/controls";
import type { VenatorLiftControls } from "./lift/controls";
import type { HangarPlan } from "./hangars/plan";

/** @param c - Admitted controls for one crew run or a full connected plan.
 * @returns One human-scale inspection volume, not a fleet of lights per room.
 * The connected deck opens at the forward junction looking through a *real*
 * side passage into the relay hall. The threshold moves with the edits. */
export function crewStudy(c: GalleryValues): GalleryStage {
  const cutaway = !!c.cutaway,
    tint = Number(c.lamp),
    glow = Number(c.gain) * 0.68;
  if (typeof c.forward === "number") {
    const [x, y] = venatorDatums.main,
      z = c.forward,
      offset = Number(c.offset);
    return interiorStage({
      width: Number(c.width),
      height: 4,
      depth: offset + 8,
      center: [x + offset / 2, y, z],
      heading: Math.PI / 2,
      cutaway,
      tint,
      glow,
      camera: [x + 0.6, y + 1.54, z - 0.55, x + offset + 7, y + 1.82, z + 0.36, 1.04],
    });
  }
  const width = Number(c.width),
    height = Number(c.height),
    depth = Number(c.length),
    rise = Number(c.rise ?? 0);
  const glass = !!(c.displayGlass || c.portGlass || c.starboardGlass);
  return interiorStage({
    width,
    height,
    depth,
    rise,
    tint,
    glow,
    cutaway,
    sky: glass ? "stars" : "none",
    ...(width > 11 && {
      camera: [
        // Rising routes have guard posts just outside the tread edges. Stay
        // inside that clear span instead of looking at the stairs through a post.
        rise > 0 ? -Number(c.spread) * 0.18 : -width * 0.216,
        1.86,
        -depth * (rise > 0 ? 0.438 : 0.374),
        width * 0.05,
        1.64 + rise * 0.7,
        depth * 0.08,
        1.13,
      ] as const,
    }),
  });
}

/** @param c - Physical bridge opening, aisle and current bank colours.
 * @param cutaway - Keep full survey framing while inspecting a peeled roof.
 * @returns Forward view from the centre walkway, independent of the ship scale. */
export function bridgeStudy(c: VenatorBridgeControls, cutaway: boolean): GalleryStage {
  return interiorStage({
    width: c.width,
    height: c.height,
    depth: c.depth,
    tint: c.lampTint,
    accent: c.screenTint,
    glow: c.glow * 0.51,
    cutaway,
    sky: "stars",
    camera: [-0.27 * c.aisle, 1.71, -0.39 * c.depth, 0.26 * c.aisle, 1.37, c.depth * 0.23, 1.02],
  });
}

/** @param c - Parking selector and actual cabin dimensions.
 * @param cutaway - True for the external shaft inspection.
 * @returns Match the occupied door. The unoccupied landing remains closed. */
export function carStudy(c: VenatorLiftControls, cutaway: boolean): GalleryStage {
  const upper = c.parkedAt === "upper",
    y = upper ? c.rise : 0,
    s = upper ? 1 : -1;
  return interiorStage({
    width: c.width,
    height: c.cabinHeight,
    depth: c.depth,
    center: [0, y, 0],
    heading: upper ? Math.PI : 0,
    cutaway,
    tint: c.lampTint,
    accent: c.screenTint,
    glow: c.glow * 0.47,
    camera: [
      0.17 * c.portalWidth,
      y + 1.61,
      s * (c.depth / 2 - 0.12),
      -0.24,
      y + 1.53,
      -s * c.depth * 0.23,
      1.12,
    ],
  });
}

/** @param p - Physical planning record shared by the two flight bays.
 * @returns Only the inspected group of bays gets local light: the four
 * hundred metre flight deck never produces a four hundred metre bulb. */
export function flightStudy(p: HangarPlan): GalleryStage {
  const { c } = p,
    depth = Math.min(c.length, 2 * c.width),
    z = -c.length / 2 + depth / 2;
  // The aft bay already supplies its own single preview backdrop.
  return interiorStage({
    width: c.width,
    height: c.height,
    depth,
    center: [0, 0, z],
    sky: p.main ? "stars" : "none",
    tint: c.lamp,
    accent: c.line,
    glow: c.gain * 0.77,
    cutaway: c.cutaway,
    camera: [
      -0.237 * c.width,
      c.height * 0.169,
      z - 0.41 * depth,
      0.11 * c.width,
      c.height * (p.main ? 0.4 : 0.295),
      z + 0.102 * depth,
      1.01,
    ],
  });
}
