import {
  Car,
  body,
  defaults,
  glazedShell,
  serviceDefaults,
  wheels,
  type CarParameters,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import { transverse } from "../transverse";
import { seatsAndDoors } from "../vaz-2105/saloon";
import type { TenParameters } from "./parameters";
import { drawings, bumperDepth } from "./survey";
import { tenMirror, tenTrim } from "./trim";
import { tenFascia } from "./fascia";
import { tenCockpit } from "./cockpit";
import { gateWing } from "./gate-wing";
import { tenCargo } from "./cargo";

/** @param p - Adjustable body, running gear and trim. @param seed - Decorative serial.
 * @returns One coordinate frame used by both the renderer and the simulator. */
export function platform(p: TenParameters, seed: number) {
  const { length, width, height, survey } = drawings(
    p.bodyStyle,
    p.ride,
    p.diameter,
    p.offset,
    p.sideDoors,
  );
  const shape: CarParameters = {
    ...defaults,
    body: p.bodyStyle,
    doors: p.sideDoors,
    handles: p.handles,
    length: length - 2 * bumperDepth,
    width,
    height,
    clearance: 209 + p.ride,
    boxiness: 57,
    roofNarrowing: 38,
    aggression: 8,
    era: 35,
    haunch: 5,
    roof: p.roof,
    roofGear: p.roofGear,
    flares: p.flares,
    mirrors: p.mirrors,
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
    spoiler: p.bodyStyle === "hatchback" ? "none" : p.spoiler,
    spoilerHeight: p.spoilerHeight,
    exhaust: p.exhaust,
  };
  return new Car(shape, seed, true, {
    ...survey,
    frontRoll: 1.42,
    paintedPillars: p.windowTrim === "body",
    contrastBonnet: p.contrastBonnet,
  });
}
/** @param p - Checked parameters. @param seed - Reproducible serial.
 * @returns Metadata and lazy geometric callbacks for requested representation only. */
export function assemble(p: TenParameters, seed: number) {
  const car = platform(p, seed);
  body(car, serviceDefaults);
  glazedShell(car, true, tenMirror);
  wheels(car);
  tenTrim(car, p);
  seatsAndDoors(car, p);
  tenCockpit(car, p);
  transverse(car, p);
  tenCargo(car, p);
  gateWing(car, p);
  tenFascia(car, p);
  return car;
}
