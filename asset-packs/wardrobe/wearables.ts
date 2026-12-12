import { defineWearable } from "@scenurgy/asset-sdk";
import type { OutfitPreset, WearableProvider } from "@scenurgy/asset-sdk";
import { city } from "./city/builder";
import { Glasses } from "./eyewear/builder";
import { Gaiters } from "./gaiters/builder";
import { Backpack } from "./travel/builder";

/** Independent build-time discovery; the composed preset is not an atomic suit. */
const providers: readonly WearableProvider[] = [
  ...city,
  new Glasses(),
  new Backpack(),
  new Gaiters(),
].map((builder) => defineWearable(builder, ["humanoid"]));
export default providers;

/** The editor can replace any piece; no cross-pack or body implementation references. */
export const outfits: readonly OutfitPreset[] = [
  {
    name: "City commuter",
    providers: [
      "wardrobe.tee",
      "wardrobe.jacket",
      "wardrobe.trousers",
      "wardrobe.runners",
      "wardrobe.glasses",
      "wardrobe.backpack",
    ],
  },
  { name: "Off duty", providers: ["wardrobe.tee", "wardrobe.trousers", "wardrobe.runners"] },
  {
    name: "Alpine trail",
    providers: [
      "wardrobe.tee",
      "wardrobe.trousers",
      "wardrobe.runners",
      "wardrobe.gaiters",
      "wardrobe.backpack",
    ],
  },
];
