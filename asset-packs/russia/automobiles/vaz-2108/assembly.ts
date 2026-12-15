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
import { furnish } from "../vaz-2105/saloon";
import { transverse } from "../transverse";
import { fittings, type SamaraParameters } from "./parameters";
import { frontAndRear } from "./fascia";
import { trimBody } from "./flank";
import { hatch } from "./hatch";

/** @param p - Equipment. @param seed - Decorative serial.
 * @returns A measured, front-drive frame. The front overhang of 785 mm and
 * rear overhang of 761 mm put the axles 12 mm behind the bumper midpoint.
 * Keep the rear track 30 mm narrower. If a wide tyre would leave the wing,
 * pull both centres in equally; never rescale the sidewalls or wheelbase. */
export function platform(p: SamaraParameters, seed: number) {
  const lift = p.ride / 1000,
    // Keep 3 mm beside the rear footwell and 5 mm inside the front
    // wing. Both limits meet on the widest admitted 215 mm tyre.
    offset =
      Math.max(p.tyreWidth / 2 - 95, Math.min(p.offset, 825 - p.tyreWidth / 2 - 700 - 5)) / 1000;
  const parameters: CarParameters = {
    ...defaults,
    body: "hatchback",
    doors: "two",
    handles: "hidden",
    length: 3.826,
    width: 1.65,
    height: 1.402 + lift,
    clearance: 224 + p.ride,
    boxiness: 92,
    roofNarrowing: 25,
    aggression: 5,
    era: 10,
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
    rimSize: (p.rimInches * 25.4 * 100) / p.diameter,
    hoodDetail: p.hoodDetail,
    sideSkirts: p.sideSkirts,
    spoiler: p.spoiler,
    spoilerHeight: p.spoilerHeight,
  };
  return new Car(parameters, seed, true, {
    front: 1.218,
    rear: -1.242,
    tracks: [1.4 + 2 * offset, 1.37 + 2 * offset],
    radius: p.diameter / 2000,
    glassWidth: 0.735,
    frontBase: 0.931,
    rearBase: -1.834,
    roofFront: 0.215,
    roofRear: -1.115,
    pillar: -0.524,
    belt: 0.915 + lift,
    waistRise: 0.094,
    frontDrop: 0.207,
    rearDrop: 0.018,
    rearRake: 0.032,
    quarter: false,
    leftX: 1,
    lugCount: 4,
    stampedVent: 0.33,
    pressedDish: true,
    contrastBonnet: p.contrastBonnet,
    plateFractions: [0.395, 0.563],
    liftgate: { sill: 0.69, radians: 1.34 },
  });
}
/** @param p - Checked owner pins. @param seed - Registration.
 * @returns Plan with two long doors, the stationary quarter and a high-sill hatch. */
export function assemble(p: SamaraParameters, seed: number) {
  const car = platform(p, seed),
    options = fittings(p);
  body(car, serviceDefaults);
  glazedShell(car, true, (c, a, s) => {
    doorMirror(c, a, s, options);
  });
  wheels(car);
  trimBody(car, p);
  frontAndRear(car, p);
  furnish(car, options);
  transverse(car, p);
  hatch(car, p);
  return car;
}
