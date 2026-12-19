import type { PackPin } from "@scenurgy/contracts";
import { ShellBuilder, linkShell, type ShellFamily } from "../provider";
import { church } from "../church";
import { decodeSaintBasil, type SaintBasil } from "./parameters";
import { surveySaintBasil } from "./survey";
import { substances } from "./finishes";
export { decodeSaintBasil, type SaintBasil, surveySaintBasil };
export { saintBasilPalette } from "./finishes";

/** Sibling family, not a preset of the general church. Share the
 * registered masonry and bell vocabulary rather than inventing aliases. */
export const saintBasil = {
  id: "saint-basil",
  type: "IntercessionCathedral",
  label: "Saint Basil’s Cathedral",
  parts: church.parts,
  decode: decodeSaintBasil,
  survey: surveySaintBasil,
  access: (p: SaintBasil) =>
    p.interior ? { doorWidth: 1.06, doorHeight: 2, wallThickness: 0.28 } : undefined,
  substances,
  abandonment: (p: SaintBasil) => p.haze,
} satisfies ShellFamily<SaintBasil>;
export class SaintBasilBuilder extends ShellBuilder<SaintBasil> {
  /** @param digest - Installed pack fingerprint. */
  constructor(digest: string) {
    super(digest, saintBasil);
  }
}
/** @returns Fresh provider bound to the supplied content digest. */
export const linkSaintBasil = (pin: PackPin) =>
  linkShell(pin, saintBasil, () => new SaintBasilBuilder(pin.digest));
