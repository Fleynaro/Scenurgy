import type { Values } from "../model";

/** Metric measurements apply before the original independent XYZ scales.
 * No control below identifies an R-unit. A single new key opts an in-pack
 * caller into the entire refinement schema; the other keys remain editable. */
export const refinements = {
  rules: {
    roundness: [1, 0, 1, 0.01, "Cone to elliptical cap"],
    capFlat: [0.095, 0.06, 0.94, 0.005, "Flat top / barrel radius"],
    collarRise: [0.051, 0.026, 0.09, 0.001, "Bearing stack height (m)"],
    neckPinch: [0, 0, 0.24, 0.005, "Bearing inset fraction"],
    separation: [0, 0, 0.028, 0.001, "Flared lower cap (m)"],
    collarRivets: [0, 0, 32, 1, "Bearing sockets"],
    stripes: [0, 0, 16, 1, "Vertical head stripes"],
    stripeWidth: [0.32, 0.05, 0.85, 0.01, "Stripe pitch fraction"],
    tallSlots: [0, 0, 6, 1, "Tall access recesses"],
    topBand: [0, 0, 0.42, 0.01, "Upper bezel fraction"],
    bands: [11, 3, 20, 1, "Face band sectors"],
    bandWidth: [0.9, 0.2, 0.98, 0.01, "Painted sector fraction"],
    bandHeight: [0.275, 0, 0.4, 0.005, "Face band height fraction"],
    petalLength: [0.42, 0, 0.68, 0.01, "Crown wedge length fraction"],
    grooves: [0, 0, 5, 1, "Crown seam rings"],
    transmission: [0, 0, 0.9, 0.01, "Canopy transmission"],
    circuits: [0, 0, 18, 1, "Logic card racks under canopy"],
    radar: [true, "Main radar housing"],
    triangle: [false, "Triangular radar insert"],
    paleMask: [false, "Match radar housing to shell"],
    eyeLevel: [0.52, 0.25, 0.62, 0.01, "Radar height fraction"],
    sensorCount: [0, 0, 8, 1, "Auxiliary lens count"],
    aerial: [0, 0, 0.04, 0.001, "Top antenna length within height (m)"],
    readouts: [2, 0, 4, 1, "Indicator rows"],
    status: [true, "Front status lamp"],
    projector: [true, "Front projector"],
    crownOptic: [false, "Upward projector"],
    aftSignal: [true, "Rear logic display and indicator"],
    rearDoors: [3, 2, 5, 1, "Rear maintenance bays"],
    rearSlats: [5, 2, 8, 1, "Slats per aft grille"],
    sideInlay: [false, "Enamel side doors"],
    paddles: [true, "Twin front utility arms"],
    panelSlats: [0, 0, 9, 1, "Upper panel grille ribs"],
    shoulderMark: [false, "Paint shoulder plates"],
    shoulderWidth: [0.55, 0.15, 0.9, 0.01, "Painted shoulder fraction"],
    armLines: [1, 0, 3, 1, "Leg back ribs"],
    cuff: [0.045, 0, 0.16, 0.005, "Ankle cuff fraction"],
    leadLoops: [2, 1, 3, 1, "Ankle leads per foot"],
    leadRadius: [0.006, 0.003, 0.009, 0.001, "Ankle cable radius (m)"],
  },
  paint: {
    shellPaint: 0xb5bec5,
    capPaint: 0x203889,
    crownPaint: 0x192c71,
    enamel: 0x203889,
    canopy: 0x9eb4c2,
    beacon: 0x46e372,
  },
} as const;

export type Refinement = Values<typeof refinements.rules>;
