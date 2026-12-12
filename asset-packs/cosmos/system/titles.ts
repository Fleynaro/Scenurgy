/** Kept independent of geometry so the landing screen need not preload builders. */
export const spaceSystemExamples = [
  {
    name: "Solar System",
    description:
      "The Sun and all eight planets. Compressed atlas, nominal orbits and illustrative phases, not today's sky.",
  },
  {
    name: "Binary dawn",
    description: "Two unequal suns straddle their barycentre above a circumbinary ocean world.",
  },
  {
    name: "Exoplanet moons",
    description:
      "A banded giant, two rocky moons and a tumbling captured fragment in tilted orbital planes.",
  },
  {
    name: "Rubble stream",
    description:
      "An irregular train of rocky fragments at true scale, viewed in a local moving-origin frame.",
  },
  {
    name: "Galactic encounter",
    description:
      "A spiral and a barred companion in close projection with a tilted satellite galaxy.",
  },
  {
    name: "Stellar nursery",
    description:
      "A young cluster emerging from an emission nebula and a cooler reflection cloud. Stars enlarged.",
  },
] as const;
