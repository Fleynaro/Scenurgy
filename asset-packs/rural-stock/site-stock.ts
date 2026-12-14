import type { GalleryValues } from "@scenurgy/asset-sdk";
import { siteAssetPack, siteNativeGround, type SiteStyle } from "@scenurgy/settlement-pack";
import bale from "./hay-bale";
import greenhouse from "./greenhouse";
import lattice from "./trellis";
import pump from "./windpump";
import trough from "./stock-trough";
import well from "./draw-well";

const namespace = "rural-stock";
/** Source metadata selects an already supported bearing contract; it cannot
 * supply flat footing evidence or widen a record's tolerance. */
const source = (asset: Pick<typeof bale, "buildNative">) => ({
  namespace,
  supportContract: namespace + ":bearing",
  buildNative: asset.buildNative,
});

/** Independent material controls, not replacement whole-object designs. This
 * stays on the native controls' hundredth lattice and all dimensions remain
 * within the fixed parcel allowances below. */
function finish(style: SiteStyle): GalleryValues {
  return {
    wear: Math.round((0.22 + 0.5 * (1 - style.richness)) * 100) / 100,
    gloss: Math.round((0.12 + 0.46 * style.richness) * 100) / 100,
  };
}
const seededFinish = (style: SiteStyle, seed: number) => ({
  ...finish(style),
  seed: seed & 0xffff,
});
/** Gallery identity stays untouched. Standing vessels and structures may be
 * requested as placements, but no liquid supply, harvest or machine behavior
 * is inferred from the static mesh. */
export default siteAssetPack("rural-fittings", "1.0.0", {}, [
  siteNativeGround(source(bale), {
    name: "HayBale",
    label: "Hay bale",
    services: [],
    parcel: { widthM: 2.1, depthM: 1.9 },
    settings: (style, seed) => ({ ...seededFinish(style, seed), roll: false }),
  }),
  siteNativeGround(source(greenhouse), {
    name: "Glasshouse",
    label: "Glasshouse",
    services: [],
    parcel: { widthM: 3.4, depthM: 5.2 },
    settings: (style, seed) => ({
      ...seededFinish(style, seed),
      frame: style.period < 0.47 ? "wood" : "metal",
    }),
  }),
  siteNativeGround(source(lattice), {
    name: "Trellis",
    label: "Garden trellis",
    services: [],
    parcel: { widthM: 2.1, depthM: 1.2 },
    settings: (style) => ({
      ...finish(style),
      frame: style.period < 0.54 ? "wood" : "metal",
    }),
  }),
  siteNativeGround(source(pump), {
    name: "Windpump",
    label: "Standing windpump",
    services: [],
    parcel: { widthM: 4.5, depthM: 4.5 },
    settings: (style, seed) => ({
      ...seededFinish(style, seed),
      frame: style.period < 0.33 ? "wood" : "metal",
    }),
  }),
  siteNativeGround(source(trough), {
    name: "StockTrough",
    label: "Stock trough",
    services: [],
    parcel: { widthM: 2.8, depthM: 1.5 },
    settings: (style) => ({
      ...finish(style),
      basin: style.period < 0.37 ? "stone" : "metal",
      fill: Math.round((0.45 + 0.28 * style.richness) * 100) / 100,
    }),
  }),
  siteNativeGround(source(well), {
    name: "WellHead",
    label: "Static draw-well head",
    services: [],
    parcel: { widthM: 2.4, depthM: 2.4 },
    settings: (style, seed) => ({
      ...seededFinish(style, seed),
      stock: style.period < 0.6 ? "wood" : "metal",
      cover: style.period < 0.69 ? "tile" : "metal",
    }),
  }),
]);
