import { siteAssetPack } from "@scenurgy/settlement-pack";
import hourglass from "./decor/hourglass";
import { siteStaticArticle } from "./site-stock";

/** Explicit display stock for new trusted compositions only. Its glass and
 * contained sand are native geometry, not a live timer or emitting source. */
export const sandglassOffer = siteStaticArticle(
  hourglass,
  "Sandglass",
  (style, paint) => ({
    body: paint.glass,
    accent: paint.cut,
    trim: paint.wood,
    height: 280,
    radius: 73,
    scale: 168,
    columns: 3 + Math.round(4 * style.richness),
    remaining: 20 + Math.round(60 * style.period),
    stream: 0,
  }),
  {
    services: [],
    parcel: { widthM: 0.42, depthM: 0.42 },
    substrateFamilies: {
      "homeware:wood": "wood",
      "homeware:glass": "glass",
      "homeware:brass": "metal",
      "homeware:sand": "earth",
    },
    passiveSubstances: new Set(["homeware:sand"]),
  },
);
export const staticDisplaySiteStock = siteAssetPack("display-props", "1.0.0", {}, [sandglassOffer]);
