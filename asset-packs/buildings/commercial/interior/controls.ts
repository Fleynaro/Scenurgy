import { choice, range, toggle } from "../fields";

/**
 * Commercial floor controls, shared by the editor and recipe decoder. Changing
 * the plan selects the banks of rooms served by the public cross aisle. Every
 * occupied bank uses the same aperture, division and clearance calculations.
 * Opposite banks can have very different lengths in a tapered or drifting wing.
 */
export const interiorControls = {
  /** Off removes interior reservations as well as their visible construction. */
  interior: toggle("Build empty interiors (Near)", true),
  /** Auto resolves a circulation pattern from the declared use of the space. */
  plan: choice("Floor layout", "auto", "paired", "open", "arcade", "suites", "mixed"),
  /** Exact count per occupied bank. Empty or public areas do not count as rooms. */
  roomsPerWing: range("Rooms per bank", 2, 1, 3, 1),
  /** Distance between the finished jambs, excluding frame stock. */
  openingWidth: range("Room opening", 1.3, 0.9, 1.7, 0.05, "m"),
  /** Full thickness of partitions and shaft enclosures. */
  partitionThickness: range("Partition thickness", 0.14, 0.1, 0.18, 0.01, "m"),
  /** Distribute only spare wall length, leaving every required doorway intact. */
  roomBias: range("Larger rooms towards perimeter", 0, -1, 1),
  /** Clear transverse lobby width, including the approach to lateral links. */
  hallWidth: range("Public aisle width", 3.6, 3.6, 4.8, 0.05, "m"),
  /** Full width of each of two adjacent flights. */
  stairWidth: range("Flight width", 1.3, 1.1, 1.55, 0.05, "m"),
  /** Select the stair flank when viewed from the street. The lift uses the other. */
  stairSide: choice("Stair side", "left", "right"),
  /** One finish for both runs and the half landing. */
  stairFinish: choice("Stair finish", "stone", "tile", "wood"),
  /** Closed landings and an empty, continuous hoistway. No simulated lift car. */
  elevator: toggle("Lift shaft", true),
  /** Void through the occupied decks above the ground floor. */
  atrium: toggle("Multi-storey atrium", false),
  /** Share of the available span beyond a minimum court and protected circulation. */
  atriumSize: range("Atrium expansion", 0.5),
};
