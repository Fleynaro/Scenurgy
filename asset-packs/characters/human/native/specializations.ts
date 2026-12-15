import type { Species } from "../../species/parameters";
import { profiles, type SpeciesId } from "../../species/profiles";

/** Each preset is only one assignment on the same profile sliders.
 * No detector, drawing branch or bound mesh uses a preset name. */
const studies: readonly (readonly [SpeciesId, Partial<Species>])[] = [
  ["tideborn", { femininity: 0.94, irisSize: 0.72, topColor: 0x485565 }],
  ["suncrest", { femininity: 0.66, irisSize: 0.7, eyeTilt: 0.6, topColor: 0x4a3d58 }],
  [
    "nightborne",
    {
      femininity: 0.1,
      hair: "undercut",
      hairColor: 0x212033,
      browThickness: 0.64,
      topColor: 0x343942,
    },
  ],
  ["orchid", { femininity: 0.89, irisSize: 0.63, eyeTilt: 0.75, topColor: 0x394053 }],
  ["pearl", { femininity: 0.55, irisSize: 0.76, eyeOpening: 0.39, topColor: 0x4c6b67 }],
];

/** Dense scalp crowns fit best uncovered; a custom hairstyle is still editable. */
export const forms = studies.map(
  ([id, choices]) =>
    [profiles[id].label, profiles[id].description, { hair: "bald", [id]: 1, ...choices }] as const,
);
