import { Car, defaults, wheels } from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import { addStock } from "./stock";
import { underBonnet, cabin } from "./interior";
import { frontAndRear, equipment } from "./exterior";
import type { NivaParameters } from "./parameters";

/** @param p - Validated equipment. @param seed - Plate serial.
 * @returns Drawing frame common to fabrication, collision and drive. Register
 * both axles at the measured stations, never at symmetric half-wheelbase.
 * A larger tyre changes the wheel radius, not the location of the sill. */
export function platform(p: NivaParameters, seed: number) {
  const lift = p.ride / 1000,
    track = 1.406 + p.offset / 500;
  return new Car(
    {
      ...defaults,
      body: "offroad",
      doors: "two",
      handles: "hidden",
      length: 3.711,
      width: 1.684,
      height: 1.589 + lift,
      clearance: 255 + p.ride,
      era: 10,
      boxiness: 95,
      haunch: 0,
      aggression: 3,
      roofNarrowing: 26,
      paint: p.paint,
      secondary: p.secondary,
      finish: p.finish,
      trim: p.trim,
      tint: p.tint,
      plate: p.plate,
      temperature: p.temperature,
      powered: p.powered,
      fogLights: p.fogLights,
      tyreWidth: p.tyreWidth,
      tread: p.tread,
      rimStyle: p.rimStyle,
      rimFinish: p.rimFinish,
      rimSize: (p.rimInches * 2540) / p.diameter,
      brakes: p.brakes,
      caliperColor: p.caliperColor,
      spokes: p.spokes,
    },
    seed,
    true,
    {
      front: 1.1835,
      rear: -1.0165,
      tracks: [track, track],
      radius: p.diameter / 2000,
      belt: 1.055 + lift,
      frontDrop: 0.071,
      rearDrop: 0.022,
      frontBase: 0.636,
      rearBase: -1.678,
      roofFront: 0.249,
      roofRear: -1.32,
      pillar: -0.442,
      frontPost: 0.965,
      leftX: 1,
      frontHinged: true,
      glassWidth: 0.733,
      quarter: false,
      lugCount: 5,
      stampedVent: 0.32,
      pressedDish: true,
      contrastBonnet: p.contrastBonnet,
      plateFractions: [0.335, 0.56],
      liftgate: { sill: p.tail === "low" ? 0.503 : 0.713, radians: 1.34 },
    },
  );
}
/** @param p - Normalised owner controls. @param seed - Registration seed.
 * @returns A semantic plan. Wheels include native swing arms, brake
 * rotors, rolling rubber and a stationary caliper on each carrier. */
export function assemble(p: NivaParameters, seed: number) {
  const car = platform(p, seed);
  addStock(car, p);
  wheels(car);
  frontAndRear(car, p);
  equipment(car, p);
  underBonnet(car, p);
  cabin(car, p);
  return car;
}
