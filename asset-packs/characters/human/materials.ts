import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { bodyPaints } from "./body/parameters";
import { headPaints } from "./head/parameters";
import { key, type Human } from "./parameters";

/** @param paint - Stable swatch role. @returns Distinct appearance identity,
 * so choosing a colour never changes semantic or substrate vocabulary. */
export const finish = (paint: string) => key("finish." + paint);

/** @param p - Admitted recipe. @returns Opaque studio PBR finishes. Skin
 * stays dielectric. Local blush, occlusion and fibre variation are additional
 * linear vertex factors, independent of the selected base colour. */
export function palette(p: Human): Record<string, GalleryFinish> {
  const paints = {
    skin: { rgb: p.skinColor, roughness: 0.59 },
    ...bodyPaints(p),
    ...headPaints(p),
  };
  return Object.fromEntries(Object.entries(paints).map(([id, value]) => [finish(id), value]));
}

/** Map physical material separately from slot colour. Boots and trainers
 * can have the same dye even though their uppers use different substrates. */
export const substrates: Readonly<Record<string, string>> = {
  skin: "tissue",
  dressShirt: "textile",
  lapel: "textile",
  necktie: "textile",
  button: "resin",
  glove: "leather",
  gloveTrim: "leather",
  welt: "leather",
  headwear: "textile",
  hatBand: "textile",
  shirt: "textile",
  shirtTrim: "textile",
  pants: "textile",
  pantsTrim: "textile",
  footwear: "textile",
  sole: "rubber",
  lace: "textile",
  zip: "metal",
  hair: "keratin",
  stubble: "keratin",
  brows: "keratin",
  eyelashes: "keratin",
  sclera: "ocular",
  iris: "ocular",
  pupil: "ocular",
  lip: "tissue",
  recess: "tissue",
  enamel: "dental",
  tongue: "tissue",
};
