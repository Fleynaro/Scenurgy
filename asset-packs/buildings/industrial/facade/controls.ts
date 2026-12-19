import { choice, range, toggle } from "../fields";

/**
 * Envelope preferences shared by every hall. Physical sizes are in metres.
 * The fitted post pitch changes with available run and assembly size. Neither
 * pitch nor decoration may displace a loading portal or a bridge landing.
 * Open sheds retain upper cladding, skeletons expose the entire frame.
 */
export const facadeControls = {
  enclosure: choice("Wall enclosure", "closed", "open", "skeleton"),
  bayPitch: range("Preferred column spacing", 6, 3, 12, 0.1, "m"),
  columnSize: range("Post width", 0.32, 0.16, 0.66, 0.01, "m"),
  bracing: range("Cross-braced bays", 0.24),
  glazing: range("Window area", 0.55),
  clerestory: range("Raise window sill", 0.21),
  windowSystem: choice(
    "Window profile",
    "auto",
    "grid",
    "strip",
    "lancet",
    "arched",
    "curtain",
    "porthole",
  ),
  mullions: range("Sash subdivision", 0.54),
  reveal: range("Recess in wall", 0.43),
  ornament: range("Architectural relief", 0.62),
  ribs: range("Cladding ribs and seams", 0.48),
  brokenGlass: range("Missing panes", 0),
  panelLoss: range("Missing wall bays", 0),
};

/**
 * Target number and clear dimensions must fit the actual straight frontage.
 * Zero vehicle gates still leaves a pedestrian entrance. The primary opening
 * stays clear, independent of the initial pose of the secondary shutters.
 * Dock controls concern fixed fabric only. Trucks and cargo are separate assets.
 */
export const gateControls = {
  gates: range("Target front gates", 1, 0, 12, 1),
  gateWidth: range("Preferred clear width", 4.8, 2.4, 16, 0.1, "m"),
  gateHeight: range("Preferred clear height", 4.2, 2.6, 10, 0.1, "m"),
  gateSystem: choice("Gate leaves", "roller", "sectional", "folding"),
  openGates: range("Open secondary gates", 0.5),
  docks: range("Target loading docks", 0, 0, 8, 1),
  dockHeight: range("Platform height", 0.84, 0.4, 1.35, 0.01, "m"),
  canopy: range("Entrance canopy", 0.42),
  bollards: toggle("Gate guards", true),
  hazardStripes: range("Warning bands", 0.76),
};

/** A grade personnel opening is separate from the freight inventory. */
export const staffEntryControl = choice("Separate staff door", "none", "left", "right");
export type StaffEntry = "left" | "right";
export const staffDoorWidth = 1.6;
// Keep the hinge return and at least 0.8 m of ordinary corner wall.
const staffCornerInset = 1.85;

/** @param width - Straight inner frontage in metres.
 * @param side - Lower or higher local X, seen in the hall's grade chart.
 * @returns Grade door centre relative to the vehicle centreline. */
export function staffDoorX(width: number, side: StaffEntry): number {
  return (side === "left" ? -1 : 1) * (width / 2 - staffCornerInset);
}
