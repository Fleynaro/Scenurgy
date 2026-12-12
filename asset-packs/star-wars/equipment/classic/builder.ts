import type { WearableBuilder } from "@scenurgy/asset-sdk";
import { patrolCuts, PatrolPiece, Undersuit, type Cut } from "../patrol/builder";
import { amount, paint, toggle } from "../patrol/finish";
import { classicHelmet } from "./helmet";
import { classicBelt, breastplate, classicLimbs } from "./armor";

const series = {
  prefix: "star-wars.classic.",
  title: "Classic stormtrooper",
  description: "White segmented enamel over black knit. Select or remove this part independently.",
  finish: { panels: 0xf4f6f9, accent: 0xe0e5ea, liner: 0x101116, gloss: 85, wear: 1 },
};

/** @param cut - Existing, separately owned slots and fit contract. @returns A
 * new cut, never mutating the patrol definitions or their historical defaults.
 * The boot rig, finger bindings and fitted sleeves are deliberately shared. */
function tailor(cut: Cut): Cut {
  switch (cut.key) {
    case "helmet":
      return {
        ...cut,
        title: "helmet",
        draw: classicHelmet,
        scratched: false,
        fields: [
          paint("visor", "Lens tint"),
          amount("lensTilt", "Lens cant", 0, 16, "°"),
          amount("teeth", "Grille bars per side", 2, 6, ""),
          amount("slots", "Cheek vents per side", 4, 12, ""),
        ],
        defaults: { visor: 0x0b1016, lensTilt: 7, teeth: 4, slots: 9 },
      };
    case "cuirass":
      return {
        ...cut,
        title: "breastplate and abdominal bands",
        draw: breastplate,
        scratched: false,
        occupied: { region: "chest", required: ["carapace"], roles: {} },
        fields: [
          amount("bands", "Abdominal bands", 2, 5, ""),
          amount("depth", "Chest relief", 100, 125),
          toggle("controls", "Abdominal switches"),
        ],
        defaults: { bands: 3, depth: 109, controls: true },
      };
    case "belt":
      return {
        ...cut,
        title: "segmented belt",
        draw: classicBelt,
        scratched: false,
        fields: [
          amount("height", "Belt width", 42, 95, "mm"),
          amount("tiles", "Belt tiles", 6, 14, ""),
          toggle("drops", "Hip tabs"),
        ],
        defaults: { height: 74, tiles: 9, drops: true },
      };
    case "greaves":
      return {
        ...cut,
        title: "leg plates and asymmetric knees",
        anchors: [...(cut.anchors ?? []), "hips"],
        draw: classicLimbs,
        defaults: { ...cut.defaults, length: 99, fullness: 102, band: false },
      };
    case "pauldrons":
    case "gauntlets":
      return {
        ...cut,
        draw: classicLimbs,
        defaults: { ...cut.defaults, length: 96, fullness: 104, band: false },
      };
    default:
      return cut;
  }
}

/** The editor preset simply pins these nine offers. The head never belongs
 * to the knit, so clearing the one helmet pin restores the complete face. */
export const classic: readonly WearableBuilder[] = [
  new Undersuit(
    series.prefix + "undersuit",
    series.title + " • black undersuit",
    0x0b0c11,
    0x0d0e13,
  ),
  ...patrolCuts.map((cut) => new PatrolPiece(tailor(cut), series)),
];
