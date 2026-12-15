import { inspectFields, readPins, type Pins } from "../site-controls";
import { choice, colour, range, toggle } from "../fields";

/** Cold declarations shared by individual chimney and the larger site.
 * Distances are stylised exterior dimensions in metres. The plume controls
 * describe visual density, colour and wind response only, not a simulation. */
export const stackGroups = {
  Chimney: {
    stackHeight: range("Height", 88, 12, 196, 1, "m"),
    stackRadius: range("Base radius", 4, 1, 8, 0.1, "m"),
    stackTaper: range("Convergence", 0.65),
    stackPattern: choice("Stack skin", "striped", "concrete", "brick", "metal", "dark"),
    stackBands: range("Colour belts", 4, 1, 8, 1),
    stackStart: range("First painted height", 0.27, 0, 0.8, 0.01),
    stackColour: colour("Warning paint", 0xb54635),
    stackPale: colour("Mineral coat", 0xd5d0bf),
    stackRim: range("Crown flare", 0.28),
    platforms: range("Circular walkways", 2, 0, 4, 1),
    ladder: toggle("Access ladder", true),
    beacons: range("Marker brightness", 0.83),
  },
  Plume: {
    smoke: range("Plume strength", 0.74),
    shade: range("White to grey", 0.34),
    drift: range("Wind response", 0.64),
  },
  "Service buildings": {
    cladding: choice("Hall finish", "concrete", "brick", "metal", "plaster"),
    soviet: range("Panel and cast concrete", 0.77),
    modern: range("Contemporary detailing", 0.22),
    victorian: range("Brick-era ornament", 0.05),
    abandonment: range("Weathering", 0.21),
    glazing: range("Window coverage", 0.64),
    glassOpacity: range("Glass opacity", 0.74),
    interior: toggle("Build service rooms at Near", false),
    cutaway: range("Remove hall roofs above storey (0 = off)", 0, 0, 4, 1),
    seed: range("Layout seed", 5349, 0, 0xffffffff, 1),
  },
};

const controls = {
  ...stackGroups.Chimney,
  ...stackGroups.Plume,
  ...stackGroups["Service buildings"],
  annex: toggle("Service building", true),
};

/** A single stack can also be requested without an adjacent service shed.
 * A thermal campus invokes the same stack module without a shed per stack. */
export type ChimneyParameters = Pins<typeof controls>;
export const chimneyFields = inspectFields({ ...stackGroups, Site: { annex: controls.annex } });
/** @param input - Optional pins. @returns Complete standalone stack brief. */
export const decodeChimney = (input: unknown): ChimneyParameters => readPins(controls, input);
