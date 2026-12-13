import { interiorStage } from "../../shared/interior-stage";
import { checkedGalleryValues, type GalleryBuilder, type GalleryField } from "@scenurgy/asset-sdk";
import { bridgeSky } from "../bridge-sky";
import { broadsideFields, broadsideDefaults, type BroadsideEdits } from "./plan";
import { buildBroadsideGunDeck, buildBroadsideWindow } from "./build";

export { broadsideSymbols } from "./identity";
export {
  broadsideFields,
  broadsideDefaults,
  planBroadsideGunDeck,
  type BroadsideControls,
  type BroadsideEdits,
} from "./plan";
export {
  buildBroadsideGunDeck,
  buildBroadsideWindow,
  broadsideBudget,
  type BroadsideOptions,
} from "./build";
const examples: readonly [string, string, BroadsideEdits][] = [
  ["Broadside gallery", "Inspection cut of four ribbed bays with red trim and storage racks.", {}],
  [
    "Enclosed row",
    "Uncut interior with a matching transfer passage and a sky outside the glazing.",
    { cutaway: false, stars: true, approach: true, turn: -51 },
  ],
  [
    "Cold refit",
    "Two wide bays, taller windows, a pale fascia and blue light spines.",
    {
      bays: 2,
      pitch: 12.9,
      width: 24.9,
      height: 10.4,
      red: 0x50cefa,
      armour: 0x395f71,
      display: 0x98a4aa,
      deck: 0x455c68,
      pane: 0x358a9d,
      warm: 0xc4f5ff,
      casePaint: 0xc79136,
      wear: 0.28,
      crown: 5.05,
      markers: 11,
      rows: 1,
      stack: 1,
      loose: 1,
      rails: 4,
      pipes: 7,
      gloss: 0.73,
      portalX: 7.9,
      approach: true,
      turn: 25,
    },
  ],
  [
    "Unfitted bay",
    "The closed structural kit without display objects. Native entrance stays open.",
    {
      stations: false,
      racks: false,
      loose: 0,
      bays: 1,
      sill: 0.92,
      bevel: 0.23,
      reveal: 0.59,
      approach: true,
    },
  ],
];
const bays: typeof examples = [
  ["Splayed opening", "Dark side glazing with a pitched head and chamfered sill.", {}],
  [
    "High observation slit",
    "Higher sill, amber finish and heavy upper lintel.",
    { pitch: 10.5, sill: 1.88, lintel: 2.15, armour: 0x68543a, tint: 0.47, rake: 0.24, lamps: 2 },
  ],
  [
    "Flared return",
    "Wide open view with a deep crown and narrow trim.",
    { height: 10.7, pitch: 12.5, reveal: 0.78, bevel: 0.26, rake: 0.07, pane: 0x1b8bac, lamps: 7 },
  ],
];
const modes = ["near", "mid", "far"] as const;
const detail: GalleryField = {
  kind: "select",
  key: "lod",
  group: "Preview",
  label: "Geometry detail",
  options: modes.map((value) => ({ value, label: value })),
};
const windowFields = new Set([
  "pitch",
  "height",
  "width",
  "tint",
  "reveal",
  "sill",
  "lintel",
  "rake",
  "bevel",
  "armour",
  "rim",
  "band",
  "pane",
  "warm",
  "red",
  "gain",
  "fill",
  "wear",
  "gloss",
  "lamps",
  "seed",
]);
/** The camera-relative starfield belongs to the preview only. External
 * scenery, picking and collision remain under the host's control. */
export function broadsideCards(manifest: {
  readonly namespace: string;
  readonly version: string;
}): GalleryBuilder[] {
  if (!manifest.namespace || !manifest.version) throw RangeError("Missing broadside pack identity");
  return [false, true].map((bay): GalleryBuilder => {
    const fields = [detail, ...broadsideFields.filter((f) => !bay || windowFields.has(f.key))];
    const variants = bay ? bays : examples;
    return {
      id: bay ? "invisible-hand-broadside-window" : "invisible-hand-broadside-gun-deck",
      name: bay ? "Broadside · glazed bay" : "Invisible Hand · Broadside Gun Deck",
      description: bay
        ? "Raked window reveal, structural knees and closed glazing."
        : "Connected port-side deck with curved illuminated silhouettes and a clear inboard aisle.",
      category: "Levels",
      tags: ["Star Wars", "Invisible Hand", "Broadside", bay ? "window" : "room"],
      fields,
      presets: variants.map(([name, description, edits]) => {
        const merged = { ...broadsideDefaults, ...edits };
        return {
          name,
          description,
          values: {
            ...Object.fromEntries(
              Object.entries(merged).filter(([k]) => !bay || windowFields.has(k)),
            ),
            lod: "near",
          },
        };
      }),
      presetSheet: {
        url: bay
          ? new URL("./windows.jpg", import.meta.url).href
          : new URL("./decks.jpg", import.meta.url).href,
        columns: variants.length,
        aspect: 1.25,
      },
      async build(values) {
        const { lod, ...v } = checkedGalleryValues({ fields }, values);
        const level = lod === "near" ? 0 : lod === "mid" ? 1 : 2;
        if (bay) return { ...buildBroadsideWindow(level, v), stage: { profile: "deck" as const } };
        const result = await buildBroadsideGunDeck(level, v);
        const c = result.plan.c;
        return {
          stage: interiorStage({
            width: c.width,
            height: c.height,
            depth: c.pitch * c.bays,
            tint: c.warm,
            glow: c.lights ? c.gain : 0,
            heading: Math.PI,
            cutaway: c.cutaway,
          }),
          ...(c.stars ? { presentation: "space" as const } : {}),
          meshes: c.stars ? [...result.meshes, bridgeSky(level, c.seed)] : result.meshes,
          facts: result.facts,
        };
      },
    };
  });
}
