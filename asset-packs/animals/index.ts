import { ruminants } from "./ruminants";
export { RuminantBuilder, ruminant } from "./ruminants";
import { felids } from "./felids";
export { FelidBuilder, felid } from "./felids";
import { crocodilians } from "./crocodilians";
export { CrocodilianBuilder, crocodilian } from "./crocodilians";
import { snakes } from "./snakes";
export { SnakeBuilder, snake } from "./snakes";
import { birds } from "./birds";
export { BirdBuilder, bird } from "./birds";
import { horses } from "./horses";
// Expose the procedural inspection revision for A/B checks without registering a second card.
export { HorseBuilder, horse, horseInspection as proceduralHorseInspection } from "./horses";
import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import type { SymbolDefinition } from "@scenurgy/contracts";
import { key, materials, finish } from "./anatomy/shape";
import { dogs } from "./dogs";
export { DogBuilder, dog } from "./dogs";
export const families = [ruminants, felids, crocodilians, snakes, birds, horses, dogs];
/** Part meanings are independent of the spelling of left/right occurrences. */
const types =
  "body trunk neck head cheek muzzle jaw lip tooth tongue nose nostril eye iris pupil eyelid eyebrow ear pinna foreleg hindleg upper lower ankle paw digit claw tail tuft collar harness coat buckle patch tine horn antler whisker scute rattle wing primary secondary crest beak mane saddle stirrup bridle".split(
    " ",
  );
export const animalsManifest = {
  schemaVersion: 1,
  namespace: "animals",
  version: "1.0.0",
  dependencies: [],
  symbols: [
    ...families.flatMap((f) => f.symbols),
    ...types.map((label): SymbolDefinition => ({ id: key("part." + label), kind: "type", label })),
    ...Array.from(
      new Set([
        "ground",
        "mount",
        "articulated",
        ...materials.map(({ substance }) => "stock." + substance),
      ]),
      (label): SymbolDefinition => ({ id: key(label), kind: "value", label }),
    ),
    ...materials.map(
      ({ id }): SymbolDefinition => ({ id: finish(id), kind: "value", label: "Animal " + id }),
    ),
  ],
} as const;
export const animals = {
  current: { manifest: animalsManifest, link: (pin) => families.map((f) => f.link(pin)) },
} satisfies AssetProviderPack;
