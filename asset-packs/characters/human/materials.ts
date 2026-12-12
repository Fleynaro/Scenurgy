import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { bodyPaints } from "./body/parameters";
import { headPaints } from "./head/parameters";
import { key, type Human } from "./parameters";

/** @param paint - Stable swatch role. @returns Distinct appearance identity,
 * so choosing a colour never changes semantic or substrate vocabulary. */
export const finish = (paint: string) => key("finish." + paint);

/** @param p - Admitted recipe. @param level - Only near portraits resolve relief.
 * @returns Opaque studio PBR finishes. Skin
 * stays dielectric. Local blush, occlusion and fibre variation are additional
 * linear vertex factors, independent of the selected base colour. */
export function palette(p: Human, level = 0): Record<string, GalleryFinish> {
  const paints = {
    skin: { rgb: p.skinColor, roughness: 0.55 },
    pigment: { rgb: p.paintColor, roughness: 0.81 },
    accent: { rgb: p.accentColor, roughness: 0.74 },
    ...bodyPaints(p),
    ...headPaints(p),
  };
  return Object.fromEntries(
    Object.entries(paints).map(([id, value]) => {
      // The pigment remains in the vertex streams at distance. Avoid allocating
      // charts, GPU detail buffers or extra shader variants at the lower LODs.
      if (level !== 0) return [finish(id), value];
      const detail: GalleryFinish["detail"] =
        id === "skin" || id === "lip"
          ? { kind: "grain", strength: id === "skin" ? p.skinDetail : 0.27 }
          : id === "stubble"
            ? { kind: "grain", strength: 0.65 }
            : ["hair", "brows"].includes(id)
              ? { kind: "fibres", strength: 0.96 }
              : substrate(p, id) === "textile"
                ? { kind: "weave", strength: 0.39 }
                : undefined;
      return [finish(id), detail ? { ...value, detail } : value];
    }),
  );
}

/** Map physical material separately from slot colour. Boots and trainers
 * can have the same dye even though their uppers use different substrates. */
export const substrates: Readonly<Record<string, string>> = {
  skin: "tissue",
  pigment: "cosmetic",
  accent: "cosmetic",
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

/** @param p - Decoded wardrobe. @param id - Batched finish name.
 * @returns Physical material shared by the optical descriptor and the
 * relief shader. A polished toe cap cannot acquire the trainers' weave
 * merely because both leather and canvas share the footwear colour. */
export function substrate(p: Human, id: string) {
  return id === "footwear" && (p.shoes === "boots" || p.shoes === "oxfords")
    ? "leather"
    : substrates[id];
}
