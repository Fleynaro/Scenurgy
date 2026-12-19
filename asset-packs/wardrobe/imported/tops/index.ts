import sport from "./generated/sport-crop";
import crew from "./generated/crew-tee";
import long from "./generated/long-sleeve";

/**
 * One indexed Ara proxy per cut, not per dye, body shape or LOD. The sex
 * prefixes in the original archive are source names, never admission rules.
 * The actual sleeve length sets anatomical coverage in the shared builder.
 */
export const topCuts = [
  { pack: long, name: "Ara · Long-sleeve pullover", dye: 0x344755, sleeve: "long" },
  { pack: crew, name: "Ara · Crew-neck T-shirt", dye: 0x984831, sleeve: "short" },
  { pack: sport, name: "Ara · Cropped sport top", dye: 0x16706e, sleeve: "short" },
] as const;
