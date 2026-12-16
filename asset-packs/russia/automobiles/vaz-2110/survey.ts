import type { CoachSurvey } from "@scenurgy/vehicles-pack/automobiles/coachbuilder";

/** Millimetres measured aft of the front bumper (not of the specimen's
 * bounding box). Mirrors, roof cargo, plate bosses and tuning never change
 * wheelbase or relocate the cowl. Source: factory elevations, README. */
export const hardpoints = {
  front: 829,
  wheelbase: 2492,
  width: 1680,
  mirrors: 1875,
  frontTrack: 1400,
  rearTrack: 1370,
  cowl: 1230,
  header: 1885,
  pillar: 2310,
  // The glass foot is measured at the cowl, not at the raised C-post.
  waist: 910,
} as const;

/** Allow room for an independently deformable bumper at each end, in metres. */
export const bumperDepth = 0.055;

// Only the rear overhang and greenhouse aft of the driver change.
// Rear deck terminates before the lamp plane on all three: reserve the
// hinge return on the saloon and the steel knee below both rear screens.
export const sections = {
  sedan: {
    overhang: 944,
    height: 1420,
    screenFoot: 3668,
    cantEnd: 2990,
    waistRise: 46,
    rake: 56,
    quarter: 0.039,
    drop: 38,
  },
  wagon: {
    overhang: 964,
    height: 1460,
    screenFoot: 4028,
    cantEnd: 3805,
    waistRise: 48,
    rake: 106,
    quarter: 0.038,
    drop: 18,
  },
  hatchback: {
    overhang: 849,
    height: 1420,
    screenFoot: 3940,
    cantEnd: 3050,
    waistRise: 52,
    rake: 78,
    quarter: 0.037,
    drop: 22,
  },
} as const;
export type Shell = keyof typeof sections;

/** @param shell - Choice of rear structure.
 * @param ride - Suspension offset, mm. @param diameter - Outside tyre size, mm.
 * @param offset - Extra stance on each side in mm (positive is outboard).
 * @param doors - Two-door variants extend the leading leaf into the rear bay.
 * @returns Converted hard points in the asset frame: +Z nose, +X left.
 * Changing rear body must translate the shared stations by half the change
 * of length. Absolute Z taken from a saloon would shift both axle centres. */
export function drawings(
  shell: Shell,
  ride: number,
  diameter: number,
  offset: number,
  doors: "two" | "four",
) {
  const m = hardpoints,
    section = sections[shell];
  const pillar = m.pillar + (doors === "two" ? 190 : 0);
  const length = (m.front + m.wheelbase + section.overhang) / 1000;
  const z = (station: number) => length / 2 - station / 1000;
  // Invert the glasshouse's quadratic belt station. The same 3,200 mm
  // shut line needs a different fraction for the long and short rears.
  // Station lengths are measured from the front bumper in all cases.
  const bayAt = (station: number) => {
    const delta = section.screenFoot - m.cowl;
    const bend = 4 * (pillar - (section.screenFoot + m.cowl) / 2);
    const run = section.screenFoot - station;
    // Rationalized positive root: no cancellation for a straight waist.
    return (2 * run) / (delta - bend + Math.sqrt((delta - bend) ** 2 + 4 * bend * run));
  };
  const survey: CoachSurvey = {
    rearPost: bayAt(3200),
    frontPost: bayAt(1290),
    pressedDish: true,
    front: z(m.front),
    rear: z(m.front + m.wheelbase),
    tracks: [(m.frontTrack + 2 * offset) / 1000, (m.rearTrack + 2 * offset) / 1000],
    frontBase: z(m.cowl),
    rearBase: z(section.screenFoot),
    roofFront: z(m.header),
    roofRear: z(section.cantEnd),
    pillar: z(pillar),
    belt: (m.waist + ride) / 1000,
    // Recover the full 34 mm at the backlight. Bonnet and rear light
    // assemblies keep their original height while the cabin gains glass.
    waistRise: (section.waistRise + 34) / 1000,
    frontDrop: 0.138,
    rearDrop: section.drop / 1000,
    rearRake: section.rake / 1000,
    radius: diameter / 2000,
    glassWidth: 0.739,
    leftX: 1,
    lugCount: 4,
    quarter: true,
    quarterStart: section.quarter,
    frontHinged: false,
    plateFractions: [0.447, 0.277],
    // The sedan has a folded lid *including* the light panel. Unlike the
    // two fifth doors it hinges below the fixed backlight, not at the roof.
    liftgate: { sill: 0.514, radians: shell === "wagon" ? 1.76 : shell === "sedan" ? 1.31 : 1.17 },
  };
  return { length, width: m.width / 1000, height: (section.height + ride) / 1000, survey };
}
