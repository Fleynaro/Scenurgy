import long from "./generated/long-sleeve";

/**
 * One indexed Ara proxy per cut, not per dye, body shape or LOD. The sex
 * prefixes in the original archive are source names, never admission rules.
 * The actual sleeve length sets anatomical coverage in the shared builder.
 */
export const topCuts = [
  { pack: long, name: "Ara · Long-sleeve pullover", dye: 0x344755, sleeve: "long" },
] as const;
