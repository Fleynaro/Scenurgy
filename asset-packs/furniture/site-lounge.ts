import { siteAssetPack } from "@scenurgy/settlement-pack";
import { nativeFurnitureOffer } from "./site-stock";
import sofa from "./lounge/sofa";

const cm = (value: number) => Math.round(value * 100) / 100;
const mil = (value: number) => Math.round(value * 1000) / 1000;

const rolledSofa = nativeFurnitureOffer(
  sofa,
  "Sofa",
  "Upholstered sofa",
  "site:Rest",
  // The widest style gives a 2.81 m body. Allow room for the real rolled
  // ends and welt overhang; CAD control widths are not occupancy evidence.
  [2.95, 1.12],
  ({ period, richness }, finish) => {
    // Independent geometry axes: period controls silhouette and bay count,
    // richness controls tufting, feet and upholstering. No example or style
    // name selects a branch, and colour does not select construction.
    const earlier = 1 - period;
    return {
      width: cm(1.72 + 0.86 * period + 0.23 * richness),
      height: cm(0.83 + 0.19 * earlier + 0.09 * richness),
      depth: cm(0.78 + 0.17 * richness + 0.05 * period),
      widthArm: mil(0.055 + 0.056 * earlier + 0.02 * richness),
      roll: cm(0.82 + 0.56 * earlier + 0.12 * richness),
      rise: cm(0.43 + 0.1 * richness),
      back: cm(0.16 + 0.13 * earlier),
      seats: 2 + Math.round(2 * period),
      buttons: Math.round(6 * richness * earlier),
      loft: cm(0.1 + 0.25 * richness),
      seam: mil(0.01 + 0.027 * (1 - richness)),
      turn: cm(0.88 * richness * earlier),
      fabric: finish.cloth,
      trim: finish.accent,
    };
  },
);

/** Independent optional supply for the ordinary measured rest slot. A
 * separately pinned namespace leaves existing furniture/tabletop readers
 * unchanged and can be installed alongside either. No runtime toggles or new grant. */
export const loungeSite = siteAssetPack("furnish-lounge", "1.0.0", {}, [rolledSofa]);
