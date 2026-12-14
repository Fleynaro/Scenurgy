import { range, flag, choice } from "./fields";
/** Platform targets are in metres before the common presentation scale.
 * The effective station solver expands insufficient stock and prioritizes
 * a legal wheel opening, stair headroom and egress over stylistic targets. */
export const platformGroups = {
  "Body envelope": {
    length: range(
      "Lead section length",
      12,
      4.8,
      15,
      0.05,
      "m",
      "Minimum stock before axle and driving clearances",
    ),
    width: range("Body width", 2.55, 1.88, 3.5, 0.01, "m"),
    height: range(
      "Roof height",
      3.04,
      2.2,
      4.8,
      0.01,
      "m",
      "Automatically raised to preserve headroom",
    ),
    scale: range("Model scale", 1, 0.5, 1.5, 0.01, "×"),
    decks: range("Passenger decks", 1, 1, 2, 1, ""),
    floorHeight: range("Entrance floor", 0.34, 0.24, 1.55, 0.01, "m"),
    clearance: range("Skirt clearance", 0.17, 0.12, 0.5, 0.01, "m"),
    hoodLength: range(
      "Bonnet projection",
      0,
      0,
      2.6,
      0.05,
      "m",
      "Zero for forward control. A bonnet must contain the steering wheels",
    ),
    noseDepth: range("Front wrap", 0.36, 0.2, 0.66, 0.01, "m"),
    tailDepth: range("Rear wrap", 0.28, 0.2, 0.66, 0.01, "m"),
    windowSill: range(
      "Window sill height",
      0.78,
      0.5,
      1.15,
      0.01,
      "m",
      "Measured from deck. Kept above the crown of every wheel opening",
    ),
    windowHeight: range("Glazing height", 1.35, 0.62, 1.8, 0.01, "m"),
  },
  Entrances: {
    driverCab: flag("Driver station", true),
    driveSide: choice("Driving position", "left", "right"),
    doorSide: choice("Boarding side", "curb", "driver", "both"),
    doorCount: range(
      "Requested doors per side",
      3,
      1,
      9,
      1,
      "",
      "Distributed across all sections where clear bays exist",
    ),
    doorWidth: range("Door module width", 1.28, 0.68, 1.75, 0.01, "m"),
    doorHeight: range("Entrance headroom", 2.13, 1.62, 2.5, 0.01, "m"),
    doorLayout: choice("Entrance placement", "distributed", "front", "rear", "central"),
  },
  "Axles and ride": {
    radius: range("Wheel radius", 0.48, 0.29, 0.62, 0.01, "m"),
    tyreWidth: range("Single tyre width", 0.27, 0.17, 0.35, 0.01, "m"),
    dual: flag("Paired rear tyres", true),
    axles: range("Lead axles", 2, 2, 4, 1, ""),
    frontOverhang: range("Steering axle setback", 2.68, 0.65, 3.8, 0.01, "m"),
    rearOverhang: range("Rear overhang", 3.1, 0.65, 4, 0.01, "m"),
    axleSpacing: range("Bogie pitch", 1.36, 0.85, 2.1, 0.01, "m"),
    wheelbase: range("Available axle spread", 100, 45, 100),
  },
  Articulation: {
    sections: range("Section count", 1, 1, 3, 1, ""),
    secondLength: range("Second section", 7.2, 3.8, 11, 0.05, "m"),
    thirdLength: range("Third section", 6.6, 3.8, 11, 0.05, "m"),
    trailerAxles: range("Axles per follower", 1, 1, 2, 1, ""),
    firstAngle: range("First yaw", 0, -38, 38, 1, "°"),
    secondAngle: range("Second yaw", 0, -38, 38, 1, "°"),
    jointLength: range(
      "Bellows span",
      0.86,
      0.5,
      1.75,
      0.01,
      "m",
      "Can grow to clear the inner sweep",
    ),
    folds: range("Pleats per joint", 14, 5, 24, 1, ""),
    foldDepth: range("Pleat depth", 0.065, 0.025, 0.11, 0.005, "m"),
    jointStyle: choice("Bellows profile", "arched", "square", "octagonal"),
    jointRibs: flag("Bright reinforcing bands", true),
  },
} as const;
/** A union of group records is converted into one record via the
 * contravariant parameter of a function. Only the initial value is read. */
export type Values<G> = { readonly [K in keyof G]: G[K] extends { initial: infer T } ? T : never };
type Intersection<U> = (U extends unknown ? (value: U) => void : never) extends (
  value: infer R,
) => void
  ? R
  : never;
/** Retains each select's precise option union without a second schema. */
export type Assignment<G> = Values<Intersection<G[keyof G]>>;
export type Platform = Assignment<typeof platformGroups>;
