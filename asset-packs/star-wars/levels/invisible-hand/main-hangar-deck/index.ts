import {
  checkedGalleryValues,
  type GalleryBuilder,
  type GalleryField,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import { deckDefaults, deckFields, type HangarDeckControls, type HangarDeckLod } from "./layout";
import { buildHangarDeck, buildHangarPiece, type HangarPiece } from "./assembly";

export * from "./layout";
export * from "./assembly";
export { hangarDeckSymbols } from "./identity";
export { appendLane, appendLanePair, appendCrossing } from "./lane";
export { appendRoundel } from "./pad";
export { ApronStock, type Rect } from "./stock";
export { verifyHangarDeck } from "./verify";

type Variant = [name: string, width: number, depth: number, edits: Partial<HangarDeckControls>];
/** Each preview is built from the same plate cuts and material slots as
 * the room. A standalone card omits the channels of the absent systems. */
function card(kind: HangarPiece | "deck", name: string, variants: Variant[]): GalleryBuilder {
  const all = kind === "deck",
    filter = kind === "pad" ? "Pad" : "Track";
  const selected = deckFields.filter(
    (f) =>
      all ||
      f.group === filter ||
      (f.group === "Palette" &&
        !(kind === "pad" ? f.key === "whiteColor" : f.key === "rimColor" || f.key === "coreColor")),
  );
  const fields: GalleryField[] = [
    {
      key: "width",
      kind: "range",
      min: all ? 46 : 4,
      max: all ? 94 : 36,
      step: 0.25,
      label: "Beam (m)",
      group: "Fit",
    },
    {
      key: "depth",
      kind: "range",
      min: all ? 55 : 4,
      max: all ? 124 : 54,
      step: 0.25,
      label: "Depth (m)",
      group: "Fit",
    },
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
  const presets = variants.map(([label, width, depth, edits]) => {
    const c = { ...deckDefaults, ...edits };
    return {
      name: label,
      description: "Edit the dimensions and finishes of this " + name.toLowerCase() + ".",
      values: {
        width,
        depth,
        ...Object.fromEntries(selected.map((f) => [f.key, c[f.key as keyof HangarDeckControls]])),
        lod: 0,
      },
    };
  });
  return {
    id: "main-hangar-" + kind,
    name: "Invisible Hand · " + name,
    category: "Levels",
    tags: ["Invisible Hand", "Main Hangar", "Star Wars", "Levels", name],
    description:
      "Flush industrial " + name.toLowerCase() + " with modular seams and editable enamel inlays.",
    fields,
    presets,
    async build(values: GalleryValues) {
      const { width, depth, lod, ...overrides } = checkedGalleryValues(this, values);
      const edits = overrides as Partial<HangarDeckControls>;
      const { meshes, facts } =
        kind === "deck"
          ? await buildHangarDeck(lod as HangarDeckLod, edits, {
              width: width as number,
              depth: depth as number,
              sockets: [],
            })
          : await buildHangarPiece(
              kind,
              lod as HangarDeckLod,
              edits,
              width as number,
              depth as number,
            );
      // These are zero-thickness spacecraft skins. The ungrounded studio
      // avoids a second depth surface beneath the active contact plane.
      return {
        meshes,
        facts,
        presentation: "space",
        stage: { profile: "interior", elevation: 0.75 },
      };
    },
  };
}
export default card("deck", "Main hangar deck", [
  ["Twin ranks", 64, 78, {}],
  [
    "Pale service bays",
    56,
    96,
    {
      rows: 4,
      keyCount: 6,
      rotation: 22,
      keySweep: -0.6,
      slateColor: 0x9cafbb,
      amberColor: 0xe7b465,
      lineColor: 0x657786,
      coreColor: 0xe9e5c8,
      railRows: 1,
      panelSeed: 63,
    },
  ],
  [
    "Worn apron",
    76,
    62,
    {
      rows: 2,
      gapWidth: 0.075,
      keyCount: 3,
      rotation: -12,
      padFill: 0.94,
      scuff: 0.92,
      amberColor: 0xb56346,
      rimColor: 0x674841,
      finishGloss: 0.26,
      tilePitch: 4.15,
      railRows: 3,
      repeatBias: 0.62,
    },
  ],
]);
export const hangarDeckCards: readonly GalleryBuilder[] = [
  card("pad", "Landing pad", [
    ["Four keys", 17, 17, {}],
    [
      "Swept bronze",
      22,
      19,
      {
        keyCount: 6,
        keySweep: -0.65,
        rotation: 24,
        bandWidth: 0.08,
        hubRatio: 0.24,
        rimColor: 0x785641,
        coreColor: 0xb99b65,
      },
    ],
    [
      "Pale service marker",
      15,
      12,
      {
        keyCount: 8,
        keySweep: 0,
        bandWidth: 0.075,
        padFill: 0.96,
        amberColor: 0xa95249,
        coreColor: 0xd3dfdf,
        slateColor: 0x617588,
      },
    ],
  ]),
  card("lane", "Apron lane", [
    ["Paired stripes", 12, 26, {}],
    [
      "Compact spine",
      5,
      17,
      { railRows: 1, corner: 0.15, whiteShare: 0.17, panelGap: 0.075, tilePitch: 4.1 },
    ],
    [
      "Broad service strip",
      19,
      31.5,
      {
        railRows: 3,
        laneSplit: 0.18,
        inkWidth: 0.055,
        repeatBias: 0.6,
        amberColor: 0xc8825c,
        scuff: 0.91,
        lineColor: 0x50595d,
      },
    ],
  ]),
];
