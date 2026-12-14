import { churchPalette, substances as stock } from "../church/finishes";
import { stonePins, type SaintBasil } from "./parameters";

/** @returns The same physical stocks as the shared stone and metal kit. */
export const substances = (p: SaintBasil) => stock(stonePins(p));
/** @returns Real enamel on the raised coloured gores, not gilded paint.
 * Only gilded surfaces carry the adjustable gold response. */
export function saintBasilPalette(p: SaintBasil) {
  const palette = churchPalette(stonePins(p));
  return {
    ...palette,
    beam: { ...palette.roof, rgb: p.cobalt },
    panel: { ...palette.roof, rgb: p.white },
    rail: { ...palette.roof, rgb: p.scarlet },
  };
}
