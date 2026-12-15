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
  ["ironCrown", { femininity: 0.22, irisSize: 0.61, topColor: 0x383741 }],
  ["mossling", { femininity: 0.6, irisSize: 0.66, topColor: 0x654e3e }],
  ["emberkin", { femininity: 0.84, irisSize: 0.6, eyeOpening: 0.36, topColor: 0x363240 }],
  ["reef", { femininity: 0.4, irisSize: 0.66, topColor: 0x344659 }],
  ["abyssal", { femininity: 0.1, eyeOpening: 0.32, topColor: 0x443743 }],
  ["mantid", { femininity: 0.76, irisSize: 0.7, topColor: 0x3e4d52 }],
  ["frostGiant", { femininity: 0.07, irisSize: 0.68, topColor: 0x485c74 }],
  ["boar", { femininity: 0.19, irisSize: 0.57, eyeOpening: 0.38, topColor: 0x49413c }],
  ["cobalt", { femininity: 0.94, irisSize: 0.67, eyeOpening: 0.45, topColor: 0x27415f }],
  ["nightwing", { femininity: 0.67, irisSize: 0.66, topColor: 0x372a46 }],
  ["kelp", { femininity: 0.8, irisSize: 0.69, topColor: 0x354e52 }],
];

/** Dense scalp crowns fit best uncovered; a custom hairstyle is still editable. */
export const forms = studies.map(
  ([id, choices]) =>
    [profiles[id].label, profiles[id].description, { hair: "bald", [id]: 1, ...choices }] as const,
);
