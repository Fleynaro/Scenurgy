import type { Human } from "../human/parameters";

/** Dimensionless responses shared by the head, body and attachment charts.
 * Each channel has a zero human endpoint and a unit sculpt endpoint. The
 * descriptions are also the independent controls in the gallery. */
export const traitLabels = {
  pointedEars: "Elongated ears",
  catEars: "High feline ears",
  finEars: "Ear fins",
  muzzle: "Muzzle projection",
  feline: "Feline nose and whisker pads",
  reptile: "Reptilian snout",
  brow: "Brow ridge",
  cranium: "Cranial vault",
  largeEyes: "Orbital expansion",
  slit: "Slit pupils",
  stripes: "Stripes",
  spots: "Spots",
  scales: "Scales",
  fur: "Fur",
  horns: "Swept horns",
  spikes: "Crown spikes",
  crest: "Cranial crest",
  tendrils: "Scalp tendrils",
  antennae: "Antennae",
  tusks: "Lower tusks",
  barbels: "Facial barbels",
  tail: "Tail length",
  tailFin: "Tail fin",
  dorsal: "Dorsal fin",
  claws: "Claws",
  longNeck: "Extra neck length",
  longArms: "Extra arm reach",
  broadFrame: "Extra frame breadth",
} as const;

/** Unit coefficients after ancestry blending and individual adjustments. */
export type Traits = Readonly<Record<keyof typeof traitLabels, number>>;

/** Job-local metadata cannot collide with a JSON field. Only admitted
 * species recipes attach a chart. The legacy human path remains identical. */
export const morphology = Symbol("morphology");

/** @param p - Resolved proportions supplied to the shared anatomical charts.
 * @returns The optional job-local channel vector. Never cache it by identity
 * or copy derived data into the durable record. */
export function traitsOf(p: Human & { readonly [morphology]?: Traits }): Traits | undefined {
  return p[morphology];
}
