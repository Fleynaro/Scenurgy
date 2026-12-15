import { wagonCargo, wagonSurvey } from "./wagon";
import {
  Car,
  body,
  defaults,
  glazedShell,
  serviceDefaults,
  wheels,
  type CarParameters,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import type { VazParameters } from "./parameters";
import { outerTrim, doorMirror } from "./bodywork";
import { fascia } from "./fascia";
import { furnish } from "./saloon";
import { classicFittings } from "./classic-fittings";
import { powerUnit, luggage } from "./service";

/** @param p - Checked owner settings. @param seed - Decorative serial only.
 * @returns The shared live car frame fitted to figure 50 in the factory manual.
 * The shell is 4.004 m long. With projecting bumpers the envelope is
 * 4.145 m; from the bumper to the front wheel the drawing gives 664 mm.
 * The suspension offset is a vertical translation, not a cabin stretch.
 * Rims and tyres are specified in inches and millimetres respectively. */
export function platform(p: VazParameters, seed: number) {
  const lift = p.ride / 1000;
  const parameters: CarParameters = {
    ...defaults,
    body: p.bodyStyle,
    length: 4.004,
    width: 1.62,
    height: 1.446 + lift,
    boxiness: 99,
    roofNarrowing: 11,
    aggression: 3,
    era: 0,
    haunch: 0,
    doors: "four",
    handles: "hidden",
    clearance: 213 + p.ride,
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
    track: p.track,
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
    front: 1.4085,
    rear: -1.0155,
    radius: p.diameter / 2000,
    glassWidth: 0.714,
    frontBase: 1.033,
    rearBase: -1.325,
    roofFront: 0.598,
    roofRear: -0.934,
    pillar: -0.057,
    belt: 0.927 + lift,
    frontDrop: 0.074,
    rearDrop: p.bodyStyle === "wagon" ? 0.071 : 0.035,
    // The boot floor climbs behind the rear wheels. Only the rectangular
    // light bank shares the deep transverse stamping with the rear plate.
    ...(p.bodyStyle === "sedan" && {
      // A fitted air dam replaces the factory chin. Keep its original
      // sheet and mounts; do not shorten the optional spoiler itself.
      ...(!p.splitter && { frontPress: { rise: 0.061, tuck: 0.038 } }),
      rearPress: { rise: 0.102, tuck: 0.123, recess: p.tailLenses === "blocks" ? 0.031 : 0 },
    }),
    quarter: false,
    leftX: 1,
    frontHinged: true,
    lugCount: 4,
    stampedVent: 0.407,
    contrastBonnet: p.contrastBonnet,
    plateFractions: [
      p.bumperSection === "rolled" ? 0.13 : 0.165,
      p.tailLenses === "inset"
        ? 0.665
        : p.bodyStyle === "sedan" && p.tailLenses === "blocks"
          ? 0.636
          : 0.681,
    ],
    ...(p.bodyStyle === "wagon" && wagonSurvey),
  });
}
/** @param p - Resolved pins. @param seed - Stable serial.
 * @returns Pure declarations. None of the callbacks execute for metadata-only requests. */
export function assemble(p: VazParameters, seed: number) {
  const car = platform(p, seed);
  body(car, serviceDefaults);
  glazedShell(car, true, (vehicle, at, s) => {
    doorMirror(vehicle, at, s, p);
  });
  wheels(car);
  outerTrim(car, p);
  classicFittings(car, p);
  fascia(car, p);
  furnish(car, p);
  powerUnit(car, p);
  if (car.p.body === "wagon") wagonCargo(car, p);
  else luggage(car, p);
  return car;
}
