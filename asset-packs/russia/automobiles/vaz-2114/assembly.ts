import {
  Car,
  body,
  defaults,
  glazedShell,
  serviceDefaults,
  wheels,
  type CarParameters,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import { doorMirror } from "../vaz-2105/bodywork";
import { seatsAndDoors } from "../vaz-2105/saloon";
import { hatch } from "../vaz-2108/hatch";
import { transverse } from "../transverse";
import { samaraDashboard } from "./dashboard";
import { flank } from "./flank";
import { fascia } from "./fascia";
import { saloonBoot, tailFurniture } from "./tail";
import type { SamaraIIParameters } from "./parameters";

// The end mouldings project beyond the steel at each end. Drawings locate
// *both* axles from the leading bumper. Never stretch the wheelbase to make
// a boot: the entire 208 mm of extra length is behind the rear axle.
export const bumperDepth = 0.068;
const drawings = {
  hatchback: {
    length: 4.122,
    width: 1.65,
    height: 1.402,
    back: 3.943,
    header: 3.268,
    waistRise: 0.035,
    rearDrop: 0.003,
    sill: 0.716,
    radians: 1.31,
    post: 0.204,
    quarter: 0.088,
  },
  sedan: {
    length: 4.33,
    width: 1.62,
    height: 1.42,
    back: 3.772,
    header: 3.246,
    waistRise: 0.043,
    rearDrop: -0.05,
    sill: 0.449,
    radians: 1.16,
    post: 0.18,
    quarter: 0.071,
  },
} as const;
/** @param p - Complete build assignment. @param seed - Plate only.
 * @returns Right-handed (+Z forward, +X driver side) survey in metres.
 * The drawing's 1.40 and 1.37 m tracks are hub-to-hub. Extra-wide
 * aftermarket tyres pull the stations inboard rather than poke through
 * metal. A ride change moves the cabin and service hardware together. */
export function platform(p: SamaraIIParameters, seed: number) {
  const survey = drawings[p.bodyStyle],
    half = survey.length / 2,
    lift = p.ride / 1000;
  const offset = Math.min(p.offset, survey.width * 500 - 700 - p.tyreWidth * 0.5 - 9) / 1000;
  const parameters: CarParameters = {
    ...defaults,
    body: p.bodyStyle,
    doors: "four",
    handles: "hidden",
    length: survey.length - 2 * bumperDepth,
    width: survey.width,
    height: survey.height + lift,
    clearance: 221 + p.ride,
    boxiness: 86,
    roofNarrowing: 36,
    aggression: 10,
    era: 14,
    haunch: 0,
    roof: p.roof,
    flares: p.flares,
    roofGear: p.roofGear,
    mirrors: p.mirrors === "factory" ? "normal" : p.mirrors,
    windowTrim: p.windowTrim,
    tint: p.tint,
    paint: p.paint,
    secondary: p.secondary,
    livery: p.livery,
    stripeWidth: p.stripeWidth,
    trim: p.trim,
    finish: p.finish,
    plate: p.plate,
    fogLights: p.fogLights,
    powered: p.powered,
    temperature: p.temperature,
    spokes: p.spokes,
    tyreWidth: p.tyreWidth,
    brakes: p.brakes,
    caliperColor: p.caliperColor,
    tread: p.tread,
    rimStyle: p.rimStyle,
    rimFinish: p.rimFinish,
    rimSize: (p.rimInches * 2540) / p.diameter,
    hoodDetail: p.hoodDetail,
    sideSkirts: p.sideSkirts,
    spoiler: "none",
  };
  return new Car(parameters, seed, true, {
    front: half - 0.86,
    rear: half - 3.32,
    tracks: [1.4 + 2 * offset, 1.37 + 2 * offset],
    radius: p.diameter / 2000,
    glassWidth: survey.width / 2 - 0.087,
    frontBase: half - 1.208,
    roofFront: half - 1.778,
    pillar: half - 2.3,
    rearBase: half - survey.back,
    roofRear: half - survey.header,
    waistRise: survey.waistRise,
    belt: 0.932 + lift,
    frontDrop: 0.219,
    rearDrop: survey.rearDrop,
    rearRake: p.bodyStyle === "sedan" ? 0.014 : 0.032,
    quarter: true,
    quarterStart: survey.quarter,
    rearPost: survey.post,
    leftX: 1,
    lugCount: 4,
    stampedVent: 0.316,
    pressedDish: true,
    paintedPillars: p.bodyStyle === "sedan",
    contrastBonnet: p.contrastBonnet,
    plateFractions: [0.438, p.bodyStyle === "sedan" ? 0.221 : 0.569],
    liftgate: { sill: survey.sill, radians: survey.radians },
  });
}
/** @param p - Orthogonal recipe, never a model-number switch. @param seed - Serial.
 * @returns Dry construction plan; geometry is emitted only by the requested Pen. */
export function assemble(p: SamaraIIParameters, seed: number) {
  const car = platform(p, seed);
  body(car, serviceDefaults);
  glazedShell(car, true, (c, at, s) => {
    doorMirror(c, at, s, p);
  });
  wheels(car);
  flank(car, p);
  fascia(car, p, bumperDepth);
  seatsAndDoors(car, p);
  samaraDashboard(car, p);
  transverse(car, p);
  if (p.bodyStyle === "hatchback") hatch(car, p);
  else saloonBoot(car, p);
  tailFurniture(car, p);
  return car;
}
