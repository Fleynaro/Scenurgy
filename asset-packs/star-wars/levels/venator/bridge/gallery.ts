import { bridgeStudy } from "../study";
import {
  checkedGalleryValues,
  type GalleryBuilder,
  type GalleryField,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import { venatorBridgeDefaults, venatorBridgeFields, type VenatorBridgeControls } from "./controls";
import { survey, type Lod } from "./stock";
import { buildVenatorBridge } from "./index";

/** Presets change independent numeric controls, never the fabrication path.
 * The inspection cutaway excludes exactly the overhead and its services. */
const examples: readonly [string, string, Partial<VenatorBridgeControls> & { cutaway: boolean }][] =
  [
    [
      "Command watch",
      "Starboard pod; twin recessed galleries and a centre walkway.",
      { cutaway: true },
    ],
    [
      "Night watch",
      "Full roof, cool panels and a dark, unobstructed watch aisle.",
      {
        cutaway: false,
        chartPlinth: false,
        shellTint: 0x4c586a,
        deckTint: 0x454b57,
        glow: 0.7,
        lampTint: 0xaddbff,
        panes: 7,
        ribs: 3,
      },
    ],
    [
      "Flag bridge",
      "Broad red-trimmed cassette, four frames and extended stations.",
      {
        cutaway: true,
        width: 25.6,
        depth: 28,
        height: 5.1,
        panes: 12,
        aisle: 3.8,
        wellWidth: 4.15,
        wellDepth: 2.35,
        stairCount: 15,
        stations: 8,
        flankBays: 7,
        ribs: 4,
        plinthRadius: 1.35,
        trimTint: 0xa34631,
        lampTint: 0xffdfb4,
      },
    ],
    ["Pressure shell", "Installed appearance, seen from inside or outside.", { cutaway: false }],
  ];
class VenatorBridgeBuilder implements GalleryBuilder {
  readonly heavy = true;
  readonly previewImage = new URL("./bridge.jpg", import.meta.url).href;
  readonly id = "venator-command-bridge";
  readonly name = "Venator · Command bridge";
  readonly category = "Levels";
  readonly tags = ["Star Wars", "Venator", "Command bridge", "Interior"];
  readonly description = "Forward panoramic visor, split crew pits and an aft Levels passage.";
  readonly fields: readonly GalleryField[] = [
    ...venatorBridgeFields,
    {
      key: "cutaway",
      kind: "toggle",
      label: "Remove overhead for inspection",
      group: "Inspection",
    },
  ];
  readonly presets = examples.map(([name, description, edits]) => ({
    name,
    description,
    values: { ...venatorBridgeDefaults, ...edits },
  }));
  async build(values: GalleryValues) {
    const { cutaway, ...c } = checkedGalleryValues(this, values);
    const r = await buildVenatorBridge(c.lod as Lod, c);
    return {
      stage: bridgeStudy(r.c, !!cutaway),
      meshes: cutaway ? survey(r.meshes, /^bridge\.roof(?:\.|$)/u) : r.meshes,
      facts: r.facts,
    };
  }
}
export const venatorBridgeCards: readonly GalleryBuilder[] = [new VenatorBridgeBuilder()];
