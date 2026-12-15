import {
  Car,
  curveSamples,
  defaults,
  numberPlate,
  wheels,
  type V,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import { addStock } from "./stock";
import type { SurveyParameters } from "./parameters";

/** @param p - Survey variant. @param seed - Decorative serial.
 * @returns Unfabricated common chassis (+Z nose, +X driver's side).
 * Original station radii are 300 mm; preserve the ground plane when the
 * spring seat is moved, and do not move the body when offsetting a wheel. */
export function platform(p: SurveyParameters, seed: number) {
  const lift = p.ride / 1000,
    track = 1.352 + p.offset / 500;
  return new Car(
    {
      ...defaults,
      body: "sedan",
      length: 4.04,
      width: 1.62,
      height: 1.446 + lift,
      boxiness: 99,
      roofNarrowing: 11,
      aggression: 3,
      era: 0,
      haunch: 0,
      doors: "four",
      handles: "hidden",
      clearance: 220 + p.ride,
      paint: p.paint,
      secondary: p.secondary,
      livery: p.livery,
      trim: p.trim,
      finish: p.finish,
      tint: p.tint,
      plate: p.plate,
      powered: p.powered,
      temperature: p.temperature,
      tyreWidth: p.tyreWidth,
      rimStyle: "steel",
      rimFinish: p.rimFinish,
      rimSize: 61.7,
      brakes: p.brakes,
      caliperColor: p.caliperColor,
    },
    seed,
    true,
    {
      front: 1.4085,
      rear: -1.0155,
      tracks: [track, track],
      radius: p.diameter / 2000,
      glassWidth: 0.706,
      frontBase: 1.004,
      rearBase: -1.3417,
      roofFront: 0.608,
      roofRear: -0.9783,
      pillar: -0.062,
      belt: 0.94 + lift,
      frontDrop: 0.105,
      rearDrop: 0.04,
      quarter: false,
      frontPost: 0.941,
      leftX: 1,
      frontHinged: true,
      lugCount: 4,
      contrastBonnet: p.contrastBonnet,
      plateFractions: [0.4, 0.6],
    },
  );
}

/** @param car - Registered dashboard shell. @param lift - Spring-seat translation.
 * The photograph printed on the donor instrument cluster is not a material.
 * Rebuild two bezels, ticks and needles in the measured 66 mm apertures.
 * The panel leans 14.5 mm over 63.9 mm: all discs share its normal. */
function instruments(car: Car, lift: number) {
  for (const [name, x, fraction] of [
    ["speed", 0.3957, 0.03],
    ["combination", 0.2799, 0.61],
  ] as const) {
    const at = (a: number, r: number, h: number): V => [
      x + r * Math.cos(a),
      0.91555 + lift + 0.9752 * r * Math.sin(a) + 0.2213 * h,
      0.72425 + 0.2213 * r * Math.sin(a) - 0.9752 * h,
    ];
    car.add(
      "cabin.dash." + name,
      "InstrumentDial",
      at(0, 0, 0),
      ["chrome", "black", "white", "brake"],
      (m) => {
        const n = curveSamples(m, [12, 20, 28, 40], [12, 12, 16, 20], 8);
        m.rod("chrome", at(0, 0, 0.0005), at(0, 0, 0.0025), 0.032, n);
        m.rod("black", at(0, 0, 0.00245), at(0, 0, 0.003), 0.0296, n);
        const arc = (t: number) => Math.PI * (1.22 - 1.44 * t);
        for (let i = 0; i <= 12; i++) {
          const a = arc(i / 12);
          m.rod(
            "white",
            at(a, i % 3 ? 0.025 : 0.022, 0.0036),
            at(a, 0.028, 0.0036),
            0.00058,
            4,
            false,
          );
        }
        m.rod("brake", at(0, 0, 0.0045), at(arc(fraction), 0.023, 0.0045), 0.00085, 6);
        m.rod("chrome", at(0, 0, 0.003), at(0, 0, 0.0058), 0.0036, Math.max(6, n / 2));
      },
      0,
    );
  }
}

/** @param car - Fitted cargo and engine wells. @param p - Optional equipment.
 * The welded cargo trough is supplied by the survey. The removable mat
 * follows the central pressed depression (470.2 mm), not the lid hinge. */
function equipment(car: Car, p: SurveyParameters) {
  const lift = p.ride / 1000;
  const at = (x: number, y: number, z: number): V => [x, y + lift, z];
  if (p.bootMat)
    car.add(
      "cargoWell.mat",
      "CargoLiner",
      at(0, 0.4742, -1.521),
      ["rubber", "black"],
      (m) => {
        m.box("rubber", at(0, 0.4742, -1.521), [0.64, 0.008, 0.668]);
        if (!m.level)
          for (let j = -9; j <= 9; j++)
            m.box("black", at(j * 0.032, 0.479, -1.521), [0.003, 0.002, 0.648]);
      },
      1,
    );
  if (p.toolkit) {
    const y = 0.4702 + (p.bootMat ? 0.008 : 0) + 0.051;
    car.add(
      "cargoWell.tools",
      "ToolRoll",
      at(0.1, y, -1.735),
      ["plastic", "rubber", "trim"],
      (m) => {
        const sides = curveSamples(m, [8, 12, 16, 24], [8, 8, 8, 12], 6);
        m.rod("plastic", at(-0.072, y, -1.735), at(0.272, y, -1.735), 0.051, sides);
        for (const x of [-0.013, 0.213]) {
          m.rod("rubber", at(x - 0.012, y, -1.735), at(x + 0.012, y, -1.735), 0.053, sides, false);
          if (!m.level) m.box("trim", at(x, y + 0.052, -1.735), [0.029, 0.006, 0.019]);
        }
      },
      1,
    );
  }
  if (p.strutBrace)
    car.add(
      "engineBay.brace",
      "StrutBrace",
      at(0, 0.863, 1.178),
      ["accent", "disc"],
      (m) => {
        const n = curveSamples(m, [8, 12, 16, 24], [6, 8, 10, 12], 6);
        m.rod("accent", at(-0.501, 0.861, 1.178), at(0.501, 0.861, 1.178), 0.012, n);
        for (const s of [-1, 1]) {
          m.rod("disc", at(s * 0.503, 0.746, 1.178), at(s * 0.503, 0.861, 1.178), 0.024, n);
          m.rod("disc", at(s * 0.503, 0.855, 1.178), at(s * 0.503, 0.867, 1.178), 0.044, n);
          if (!m.level)
            for (const z of [1.15, 1.206])
              m.rod("disc", at(s * 0.503, 0.866, z), at(s * 0.503, 0.873, z), 0.007, 6);
        }
      },
      1,
    );
  // A separate filler neck stays in the quarter when the hinged flap opens.
  car.add(
    "body.filler",
    "RadiatorCap",
    at(-0.758, 0.746, -1.375),
    ["black", "gunmetal"],
    (m) => {
      const n = curveSamples(m, [8, 12, 16, 24], [6, 8, 10, 12], 6);
      m.rod("gunmetal", at(-0.699, 0.746, -1.375), at(-0.754, 0.746, -1.375), 0.041, n);
      m.rod("black", at(-0.754, 0.746, -1.375), at(-0.767, 0.746, -1.375), 0.034, n);
      m.box("black", at(-0.769, 0.746, -1.375), [0.004, 0.009, 0.054]);
    },
    1,
  );
  instruments(car, lift);
}

/** @param p - Regional model settings. @param seed - Plate serial.
 * @returns One coherent, data-only declaration for the selected coachwork.
 * Use only native mechanical internals of the running-gear module. Keeping
 * its generic outer wheels would draw two coincident rotating tyre sets. */
export function assemble(p: SurveyParameters, seed: number) {
  const car = platform(p, seed);
  wheels(car);
  const axles = car.parts
    .splice(0)
    .filter((part) =>
      /^[^.]+(?:$|\.(?:spindle|forwardArm|trailingArm|rotor|caliper)$)/u.test(part.id),
    );
  car.parts.push(...axles);
  addStock(car, p);
  equipment(car, p);
  if (p.plate) {
    numberPlate(car, 1, "front");
    numberPlate(car, -1, "rear");
  }
  return car;
}
