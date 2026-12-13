import { siteAssetPack } from "@scenurgy/settlement-pack";
import { nativeFurniture, nativeFurnitureOffer } from "./site-stock";
import dressingTable from "./tables/dressing-table";

const snap = (n: number) => Math.round(n * 100) / 100;

// A bank of drawers is storage, not an opposing desk/seat join. Its
// freestanding silver backing must never inherit clear window optics
// merely because the surfaces share the same physical glass substrate.
const dresser = nativeFurnitureOffer(
  dressingTable,
  "DressingTable",
  "Dressing table with drawer bank",
  "site:Storage",
  [1.35, 0.8],
  (style, p) => ({
    open: 0,
    drawers: 1 + Math.round(style.richness * 5),
    metal: p.metal,
    glass: p.glass,
    mirrorWidth: snap(0.48 + style.richness * 0.32),
    turn: snap(style.richness * (1 - style.period)),
  }),
);

/** Alternate exact furniture supply, not a mutation of survey or tabletop stock. */
export const mirroredFurniture = siteAssetPack("furnish", "1.2.0", {}, [
  ...nativeFurniture,
  dresser,
]);
