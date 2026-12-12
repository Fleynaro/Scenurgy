import { choice, range, toggle } from "../fields";

/**
 * The empty building owns its access cores and fixed service platforms. A bare
 * shell keeps all its decks, including the grade slab beneath the facade.
 * Automatic rooms follow the use of the hall and the available rear frontage.
 * The gallery needs two clear head heights and is confined to the top storey.
 * Distances are finished dimensions in metres, independent of cladding relief.
 */
export const interiorControls = {
  interior: toggle("Build occupied layout (Near)", true),
  serviceRooms: choice("Service rooms per floor", "auto", "open", "single", "paired"),
  serviceDepth: range("Preferred room depth", 4, 2.4, 9, 0.1, "m"),
  openingWidth: range("Clear service doorway", 1.2, 0.95, 1.5, 0.05, "m"),
  stairSide: choice("Stair side", "left", "right"),
  stairWidth: range("Flight width", 1.15, 1.05, 1.3, 0.05, "m"),
  freightLift: toggle("Freight shaft between floors", true),
  mezzanine: toggle("Upper service gallery (height ≥ 5.2 m)", false),
  platformDepth: range("Gallery depth", 2.1, 1.4, 3, 0.1, "m"),
};
