import { tieCard } from "../../shared/tie/card";
import { bomberKit } from "./builder";
import { bomberDefaults, bomberFields, type BomberControls } from "./parameters";
export {
  buildTieBomber,
  bomberInspection,
  linkTieBomber,
  bomberConstruction,
  bomberAnchors,
  bomberKit,
} from "./builder";
export {
  decodeBomberParameters,
  bomberProvider,
  bomberDesign,
  bomberDefaults,
  bomberFields,
  type BomberParameters,
  type BomberControls,
} from "./parameters";

/** @param name - Editor label only. @param description - What the changes show.
 * @param patch - Physical edits, never a rendering branch. @param view - Camera. */
const preset = (
  name: string,
  description: string,
  patch: Partial<BomberControls> = {},
  view = "hull",
) => ({
  name,
  description,
  values: { ...bomberDefaults, ...patch, view, lod: "near" },
});
export const tieBomberGallery = tieCard(bomberKit, {
  id: "tie-bomber",
  description:
    "TIE/sa with a single forward cockpit, ribbed auxiliary cylinder, independent bent collectors and dorsal access.",
  tags: [
    "Star Wars",
    "Galactic Empire",
    "Imperial",
    "TIE/sa",
    "TIE Bomber",
    "Starfighter",
    "Cockpit",
  ],
  fields: bomberFields,
  presets: [
    preset("Imperial TIE/sa", "Twin cylindrical hulls, smoked glazing and swept solar arrays."),
    preset("Hangar inspection", "Wide-set foils and raised crew hatch on the deck.", {
      parked: true,
      opening: 104,
      gap: 0.61,
      span: 7.16,
      lowerFold: 57,
      upperFold: 94,
      wear: 59,
      hullColor: 0x8391a0,
      edgeColor: 0xa8acaf,
    }),
    preset(
      "Pilot eye",
      "Look through the only forward viewport from the common TIE seat.",
      { opacity: 37 },
      "pilot",
    ),
    preset(
      "Live flight deck",
      "Aircraft-specific live Imperial avionics.",
      { detailedCockpit: true },
      "pilot",
    ),
    preset(
      "Cabin inspection",
      "Recline, upholstery and lit instrument banks seen from the viewport.",
      { lamp: 69, opening: 98 },
      "seat",
    ),
    preset(
      "Dorsal entry",
      "Real open throat above the cushion, not a painted panel.",
      { opening: 105, hatch: 1, parked: true, lamp: 74 },
      "hatch",
    ),
    preset("Depot rebuild", "Long brushed casings, small offset cap and narrow tip chords.", {
      hullColor: 0x728893,
      metalColor: 0x665d52,
      edgeColor: 0xb09871,
      extension: 2.93,
      offset: -0.18,
      barrel: 90,
      vents: 6,
      blades: 11,
      chin: false,
      clasps: false,
      taper: 64,
      upperFold: 51,
      lowerFold: 68,
      wear: 8,
      gloss: 79,
      spine: 3,
    }),
  ],
});
