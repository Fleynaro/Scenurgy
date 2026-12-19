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
  ["saurian", { femininity: 0.34, irisSize: 0.62, eyeOpening: 0.4, topColor: 0x323e3a }],
  ["lynx", { femininity: 0.8, irisSize: 0.68, eyeOpening: 0.42, topColor: 0x27353d }],
  ["tundra", { femininity: 0.14, irisSize: 0.61, eyeOpening: 0.44, topColor: 0x514842 }],
  ["duneHound", { femininity: 0.27, irisSize: 0.65, eyeOpening: 0.43, topColor: 0x675449 }],
  ["drake", { femininity: 0.08, irisSize: 0.6, eyeOpening: 0.4, topColor: 0x444541 }],
  ["viper", { femininity: 0.81, irisSize: 0.7, eyeOpening: 0.5, topColor: 0x39334a }],
  ["copperfin", { femininity: 0.54, irisSize: 0.71, eyeOpening: 0.37, topColor: 0x343332 }],
  ["snowcat", { femininity: 0.96, irisSize: 0.74, eyeOpening: 0.39, topColor: 0x414553 }],
];

/** Dense scalp crowns fit best uncovered; a custom hairstyle is still editable. */
export const forms = studies.map(
  ([id, choices]) =>
    [profiles[id].label, profiles[id].description, { hair: "bald", [id]: 1, ...choices }] as const,
);
