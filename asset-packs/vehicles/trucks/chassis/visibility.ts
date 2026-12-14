/** Plain wire predicates for the shared gallery. Hidden values survive toggling.
 * Trailer equipment can only make a rail count relevant when a trailer exists. */
const withFuelTank = [{ fuelTanks: ["round", "square", "both"] }] as const;

export const chassisWhen = {
  rimVents: [{ rimStyle: ["dish", "vented", "spoke"] }],
  flapStripe: [{ mudflaps: [true] }],
  tankLength: withFuelTank,
  tankDiameter: withFuelTank,
  fuelFinish: withFuelTank,
  tankStraps: withFuelTank,
  trailerGuard: [{ trailerCount: [1, 2] }],
  guardRails: [{ sideGuard: ["rails"] }, { trailerCount: [1, 2], trailerGuard: ["rails"] }],
} as const;
