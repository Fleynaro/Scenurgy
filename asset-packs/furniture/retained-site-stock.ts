import { siteAssetPack } from "@scenurgy/settlement-pack";
import { nativeFurniture, nativeFurnitureOffer } from "./site-stock";
import workbench from "./tables/workbench";

const snap = (v: number) => Math.round(v * 100) / 100;

/** Retained optional edition. The author can nominate a measured counter,
 * not an attachment part ID. Central generation does not recognize names. */
export const tabletopFurniture = siteAssetPack(
  "furnish",
  "1.1.0",
  { Counter: "Table or worktop with an independent support reader" },
  [
    ...nativeFurniture,
    {
      ...nativeFurnitureOffer(
        workbench,
        "Workbench",
        "Joiner's workbench",
        "site:Work",
        [2.1, 1.22],
        (s, p) => ({
          width: snap(1.42 + s.richness * 0.45),
          height: snap(0.84 + s.period * 0.08),
          depth: snap(0.76 + s.richness * 0.12),
          metal: p.metal,
          pegs: Math.round(s.richness * 7),
          rack: Math.round(2 + s.richness * 4),
          vice: snap(s.period * 0.12),
        }),
        { datum: "datum.work", surface: "top.block", contract: "furniture:datum", version: 1 },
      ),
      parents: ["furnish:Counter"],
    },
  ],
);
export default tabletopFurniture;
