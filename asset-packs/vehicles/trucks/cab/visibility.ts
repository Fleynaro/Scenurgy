/** A short nose still receives the full treatment, scaled to its actual run. */
const bonnet = [{ cabStyle: ["conventional", "vintage", "snub", "streamlined"] }] as const;

/** Serializable inspector dependencies. Hidden choices remain typed and survive
 * switching equipment so returning to a grille restores its previous blades. */
export const cabWhen = {
  hoodSlope: bonnet,
  hoodWidth: bonnet,
  hoodCrown: bonnet,
  hoodDetail: bonnet,
  stripeWidth: [{ livery: ["stripes", "band"] }],
  sleeperWindows: [{ sleeper: [true] }],
  grilleBars: [{ grille: ["slats", "vertical", "split", "mesh", "utility"] }],
  mirrorReach: [{ mirrors: ["single", "split", "round", "camera"] }],
  visorDepth: [{ visor: ["paint", "smoke", "chrome"] }],
  fairingHeight: [{ fairing: ["wedge", "swept"] }],
  hornPair: [{ roofGear: ["horns"] }],
  stackHeight: [{ stacks: ["twin", "left", "right"] }],
} as const;
