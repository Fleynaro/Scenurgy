/** Substrates are stable even if the user changes the colours. An explicit
 * finish overrides the stock for the outer skins in the material resolver. */
export const substance = {
  skin: "Alloy",
  belly: "Alloy",
  accent: "Alloy",
  stripe: "Alloy",
  tail: "Alloy",
  wing: "Alloy",
  engine: "Alloy",
  metal: "Alloy",
  chrome: "Steel",
  dark: "Polymer",
  rubber: "Rubber",
  glass: "Glass",
  seat: "Fabric",
  liner: "Polymer",
  red: "Lens",
  green: "Lens",
  light: "Lens",
  seam: "Sealant",
  cargo: "Wood",
  prop: "Composite",
  fade1: "Alloy",
  fade2: "Alloy",
  fade3: "Alloy",
} as const;
/** Artist-facing surface role. Equal colours still have independent optical identities. */
export type Paint = keyof typeof substance;
