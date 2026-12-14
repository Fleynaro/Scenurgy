import { levelView } from "../shared/view";
import { bayStudy, channelStudy, overlookStudy } from "./shared/study";
import {
  checkedGalleryValues,
  type GalleryBuilder,
  type GalleryField,
  type GalleryValues,
  type GalleryModel,
} from "@scenurgy/asset-sdk";
import { buildFlightBay, bayProfile } from "./hangar";
import { buildFlightOverlook, overlookProfile } from "./overlook";
import { buildLightGallery, fieldProfile } from "./channel";
import { buildDeathStarDeck, deckProfile } from "./assembly";
import type { Detail } from "./shared/casting";

export {
  buildFlightBay,
  bayProfile,
  buildFlightOverlook,
  overlookProfile,
  buildLightGallery,
  fieldProfile,
  buildDeathStarDeck,
  deckProfile,
};
export { verifyStation } from "./station/seal";
export { stationFinish } from "./shared/finish";
type Form = { fields: readonly GalleryField[]; defaults: GalleryValues };
type RecordRow = readonly [name: string, description: string, edits: GalleryValues];
type Draw = (lod: Detail, edits: GalleryValues) => Promise<GalleryModel>;
/** A camera-relative preview sky belongs only to the Gallery. Never stamp
 * pixel lighting into the physical plates or close the air opening with it.
 * The old flat chart pointed towards −Z while both flight openings face
 * +Z. Use one omnidirectional context instead of an extra bitmap per
 * card. It follows the eye through the eastern overlook as well. */
function card(
  id: string,
  name: string,
  profile: Form,
  draw: Draw,
  inspect: typeof bayStudy,
  sheet: string,
  rows: readonly RecordRow[],
  sky = false,
): GalleryBuilder {
  const fields = profile.fields;
  return {
    id: "death-star-" + id,
    name: "Death Star · " + name,
    category: "Levels",
    heavy: true,
    tags: ["Star Wars", "Death Star", "Architecture", "mb2_deathstar", "Levels"],
    description: rows[0]?.[1] ?? name,
    fields,
    presetSheet: { url: sheet, columns: rows.length, aspect: 16 / 9 },
    presets: rows.map(([name, description, edits]) => ({
      name,
      description,
      values: checkedGalleryValues({ fields }, { ...profile.defaults, ...edits }),
    })),
    async build(values, project = levelView) {
      const checked = checkedGalleryValues({ fields }, values),
        lod = checked.lod as Detail;
      const source = await draw(lod, checked);
      const { meshes, facts = {} } = source;
      const stage = inspect(checked);
      return project(
        sky
          ? {
              meshes,
              facts,
              stage: { ...stage, sky: checked.cutaway ? "none" : "stars" },
              presentation: "space",
            }
          : { meshes, facts, stage },
        source,
      );
    },
  };
}
/** Each card is a static component or a composition of those same public
 * builders. No World generation rule, external media fetch or parked model. */
export const deathStarFlightCards = [
  card(
    "flight-bay",
    "Hangar",
    bayProfile,
    buildFlightBay,
    bayStudy,
    new URL("./hangar/presets.jpg", import.meta.url).href,
    [
      [
        "Twin thresholds",
        "Flight apron, inspection dais, viewing aperture and empty overhead saddles.",
        {},
      ],
      [
        "Service berth",
        "A narrower mirrored berth with an unobstructed work floor.",
        {
          west: false,
          width: 46,
          depth: 51,
          height: 18,
          bridges: 4,
          seats: 2,
          stripes: 7,
          platform: false,
          enamel: 0x595654,
          deck: 0x393c3f,
          corner: 3,
          panes: 7,
          polish: 0.18,
        },
      ],
    ],
    true,
  ),
  card(
    "flight-overlook",
    "Hangar overlook",
    overlookProfile,
    buildFlightOverlook,
    bayStudy,
    new URL("./overlook/presets.jpg", import.meta.url).href,
    [
      ["Observation gallery", "Raised walkway with its own glass and offset service cases.", {}],
      [
        "Open inspection floor",
        "Reversed glazing, wider floor and fewer ribs.",
        {
          west: false,
          panes: 3,
          width: 8,
          depth: 36,
          boxes: 0,
          posts: 8,
          conduit: 1,
          steel: 0x97928a,
          window: 0.82,
          deck: 0x373543,
        },
      ],
    ],
  ),
  card(
    "light-gallery",
    "Light gallery",
    fieldProfile,
    buildLightGallery,
    channelStudy,
    new URL("./channel/presets.jpg", import.meta.url).href,
    [
      ["Service catwalk", "A guarded passage beside a static luminous installation.", {}],
      [
        "Narrow ribbon",
        "Reversed shorter gallery with denser ribs and a thinner core.",
        {
          span: 31,
          east: false,
          radius: 0.19,
          rings: 13,
          projection: 0.675,
          haze: 1.7,
          stations: 10,
          strips: 4,
          enamel: 0x565964,
        },
      ],
    ],
  ),
  card(
    "deck",
    "Hangar sector",
    deckProfile,
    buildDeathStarDeck,
    overlookStudy,
    new URL("./assembly/presets.jpg", import.meta.url).href,
    [
      [
        "Twin bays",
        "Two wings, paired hangars and overlooks, upper bridges and a lower light gallery.",
        { cutaway: true },
      ],
      [
        "Inspection shift",
        "Taller bays, a raised overlook and a wider clear apron.",
        {
          cutaway: true,
          width: 59,
          height: 23,
          depth: 54,
          upper: 8.4,
          panes: 7,
          platform: false,
          lamps: 3,
          rings: 14,
          bridges: 4,
          seats: 2,
          pattern: 17,
          enamel: 0x63626b,
          deck: 0x31333d,
        },
      ],
    ],
    true,
  ),
] satisfies readonly GalleryBuilder[];
