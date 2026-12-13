import {
  checkedGalleryValues,
  type GalleryBuilder,
  type GalleryField,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import { deckDefaults, deckFields, type DeckControls, type DeckLod } from "./layout";
import { buildObservationDeck, buildDeckComponent, type DeckComponent } from "./assembly";
export { observationDeckSymbols } from "./identity";
export {
  deckFootprint,
  planObservationDeck,
  deckDefaults,
  deckFields,
  deckDomains,
  defaultDeckLayout,
  type DeckPlan,
  type DeckLod,
  type DeckLayout,
  type DeckControls,
} from "./layout";
export {
  buildObservationDeck,
  buildDeckComponent,
  deckBudget,
  type DeckComponent,
} from "./assembly";
export { appendSeatDais } from "./dais";
export { appendTransfer } from "./transfer";
export { appendStation, appendTableCourt } from "./station";
export { appendLightLane } from "./runway";
export { DeckStock } from "./stock";
type Variant = [string, Partial<DeckControls>];
/** Cards are projections of the same parameter domains. A component never
 * asks the user to tune parameters that only affect another builder. */
function card(
  kind: DeckComponent | "deck",
  name: string,
  groups: string[],
  variants: Variant[],
): GalleryBuilder {
  const selected = deckFields.filter(
    (f) => kind === "deck" || groups.includes(f.group ?? "") || f.group === "Deck finish",
  );
  const fields: GalleryField[] = [
    ...selected,
    {
      key: "lod",
      kind: "range",
      min: 0,
      max: 2,
      step: 1,
      label: "LOD · near to far",
      group: "Inspection",
    },
  ];
  const presets = variants.map(([label, overrides]) => {
    const c = { ...deckDefaults, ...overrides };
    return {
      name: label,
      description: "Adjust individual channels of the " + name.toLowerCase() + ".",
      values: {
        ...Object.fromEntries(selected.map((f) => [f.key, c[f.key as keyof DeckControls]])),
        lod: 0,
      },
    };
  });
  return {
    id: "observation-" + kind,
    name: "Invisible Hand · " + name,
    category: "Levels",
    tags: ["Invisible Hand", "Observation Deck", "Star Wars", "Levels", name],
    description:
      "Independent " +
      name.toLowerCase() +
      " with measured surfaces and modular attachment points.",
    fields,
    presets,
    async build(values: GalleryValues) {
      const { lod, ...c } = checkedGalleryValues(this, values);
      const { meshes, facts } =
        kind === "deck"
          ? await buildObservationDeck(lod as DeckLod, c as Partial<DeckControls>)
          : await buildDeckComponent(kind, lod as DeckLod, c as Partial<DeckControls>);
      return { meshes, facts, stage: { profile: "deck" as const, elevation: 0.73 } };
    },
  };
}
export default card(
  "deck",
  "Observation deck",
  [],
  [
    ["General’s quarters", {}],
    [
      "Cool watch",
      {
        deckAccents: 0,
        plateTint: 0x627387,
        deckPitch: 1.65,
        walkBars: 10,
        daisLamps: 38,
        stairCount: 18,
      },
    ],
    [
      "Bronze watch",
      {
        plateTint: 0x73645a,
        frameTint: 0x282225,
        laneTint: 0xffab64,
        walkRows: 2,
        deckAccents: 0.17,
        daisStep: 0.18,
      },
    ],
  ],
);
export const deckComponentCards: readonly GalleryBuilder[] = [
  card(
    "dais",
    "Observation dais",
    ["Dais"],
    [
      ["Chair platform", {}],
      ["Low landing", { daisStep: 0.08, daisRatio: 0.85, daisLamps: 42 }],
    ],
  ),
  card(
    "station",
    "Observation station",
    ["Stations"],
    [
      ["Pillar and terminal pad", {}],
      ["Raised island", { wellDepth: 0.19, padRadius: 1.39, padSlots: 32, padLift: 0.36 }],
    ],
  ),
  card(
    "transfer",
    "Observation transfer",
    ["Transfer"],
    [
      ["Twin gallery flights", {}],
      [
        "Close stringers",
        { stairLength: 3.55, stairWidth: 3.1, stairCount: 17, stairSkirt: 0.83, guardHeight: 1.12 },
      ],
    ],
  ),
  card(
    "runway",
    "Observation light lane",
    ["Light lanes"],
    [
      ["Cold grilles", {}],
      ["Amber bars", { walkRows: 2, walkBars: 9, walkSlots: 24, laneTint: 0xffba65 }],
    ],
  ),
];

export { verifyObservationDeck } from "./verify";
