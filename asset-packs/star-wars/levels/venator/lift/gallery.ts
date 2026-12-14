import { liftTravel } from "./travel";
import { carStudy } from "../study";
import {
  checkedGalleryValues,
  type GalleryBuilder,
  type GalleryField,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import { venatorLiftDefaults, venatorLiftFields, type VenatorLiftControls } from "./controls";
import { survey, type Lod } from "../bridge/stock";
import { buildVenatorLift } from "./index";

const examples: readonly [string, string, Partial<VenatorLiftControls> & { cutaway: boolean }][] = [
  ["Bridge service", "Cabin at the lower landing.", { cutaway: true }],
  [
    "Upper watch",
    "Wide pass-through car, parked at the bridge.",
    {
      parkedAt: "upper",
      width: 7.5,
      depth: 6.8,
      guideRows: 4,
      portalWidth: 3,
      rise: 8.5,
      lampTint: 0xffcea9,
      cutaway: true,
    },
  ],
  ["Boarding", "Look through the open lower stop.", { cutaway: false }],
];
/** Only the visible survey drops the right skin. Gallery and assembly both
 * request an intact occurrence from the same implementation. */
class VenatorLiftBuilder implements GalleryBuilder {
  readonly heavy = true;
  readonly previewImage = new URL("./lift.jpg", import.meta.url).href;
  readonly id = "venator-turbolift";
  readonly name = "Venator · Bridge turbolift";
  readonly category = "Levels";
  readonly tags = ["Star Wars", "Venator", "Turbolift", "Lift", "Bridge"];
  readonly description = "Two opposing landings, a continuous shaft and one travelling cabin.";
  readonly fields: readonly GalleryField[] = [
    ...venatorLiftFields,
    { key: "cutaway", kind: "toggle", label: "Open side for inspection", group: "Inspection" },
  ];
  readonly presets = examples.map(([name, description, edits]) => ({
    name,
    description,
    values: {
      ...venatorLiftDefaults,
      ...edits,
    },
  }));
  async build(values: GalleryValues) {
    const { cutaway, ...c } = checkedGalleryValues(this, values);
    const r = await buildVenatorLift(c.lod as Lod, c);
    const meshes = cutaway
      ? survey(r.meshes, /^lift\.(?:shaft\.right|shaft\.band\.\d+\.1|car\.right)(?:\.|$)/u)
      : r.meshes;
    return {
      stage: carStudy(r.c, !!cutaway),
      meshes,
      mechanisms: cutaway ? liftTravel(r.c, meshes) : r.mechanisms,
      facts: { ...r.facts, "Initial cabin": r.transfer.parkedAt },
    };
  }
}
export const venatorLiftCards: readonly GalleryBuilder[] = [new VenatorLiftBuilder()];
