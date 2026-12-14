import { defineWearable, type OutfitPreset, type WearableProvider } from "@scenurgy/asset-sdk";
import { patrol, crestCarrier } from "./equipment/patrol/builder";
import { classic } from "./equipment/classic/builder";

/** Independent of the ship catalog, character anatomy and renderer. */
const providers: readonly WearableProvider[] = [...patrol, ...classic, crestCarrier].map(
  (builder) => defineWearable(builder, ["humanoid"]),
);
export default providers;

/** All pieces remain separate when this editor shortcut is applied. */
export const outfits: readonly OutfitPreset[] = [
  { name: "Polar patrol • segmented armor", providers: patrol.map(({ id }) => id) },
  {
    name: "Patrol • flight deck",
    providers: [
      "star-wars.patrol.undersuit",
      "star-wars.patrol.gloves",
      "star-wars.patrol.belt",
      "star-wars.patrol.boots",
    ],
  },
  { name: "Classic stormtrooper", providers: classic.map(({ id }) => id) },
  {
    name: "Patrol • crest carrier",
    providers: patrol.map(({ id }) => (id === "star-wars.patrol.helmet" ? crestCarrier.id : id)),
  },
];
