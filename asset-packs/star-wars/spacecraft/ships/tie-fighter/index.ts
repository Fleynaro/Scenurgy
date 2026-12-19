import { tieCard } from "../../shared/tie/card";
import { tieFields, tieDefaults, type TieControls } from "../../shared/tie/parameters";
import { fighterKit } from "./builder";
export {
  buildTieFighter,
  linkTieFighter,
  tieConstruction,
  tieAnchors,
  fighterKit,
} from "./builder";
export {
  tieFields,
  tieDefaults,
  decodeTieParameters,
  type TieControls,
  type TieParameters,
} from "../../shared/tie/parameters";
export { tieDesign, tieProvider, tieSymbols } from "../../shared/tie/identity";
/** @param name - Inspector title. @param description - Visible differences.
 * @param overrides - Sparse physical changes. @param view - Inspection camera. */
const preset = (
  name: string,
  description: string,
  overrides: Partial<TieControls> = {},
  view = "hull",
) => ({
  name,
  description,
  values: { ...tieDefaults, ...overrides, lod: "near", view },
});
export const tieFighterGallery = tieCard(fighterKit, {
  id: "tie-fighter",
  description:
    "TIE/ln with six-sector solar foils, glazed forward pod, hinged dorsal hatch and adjustable pilot station.",
  tags: [
    "Star Wars",
    "TIE Fighter",
    "TIE/ln",
    "Galactic Empire",
    "Starfighter",
    "Spacecraft",
    "Cockpit",
  ],
  fields: tieFields,
  presets: [
    preset("Imperial patrol", "Classic vertical arrays and sealed pressure pod."),
    preset("Deck arrival", "Wing runners and raised dorsal hatch.", {
      parked: true,
      opening: 104,
      wear: 39,
    }),
    preset("Pilot eye", "See the starfield through the divided forward viewport.", {}, "pilot"),
    preset(
      "Live flight deck",
      "Fitted TIE/ln flight instruments.",
      { detailedCockpit: true },
      "pilot",
    ),
    preset(
      "Seat inspection",
      "Head support, step irons and split lighting.",
      { opening: 99, lamp: 74 },
      "seat",
    ),
    preset(
      "Boarding",
      "Look down through the actual aperture.",
      { parked: true, hatch: 1, opening: 110, lamp: 65 },
      "hatch",
    ),
    preset(
      "Night watch",
      "Low red instrument light against dark metal.",
      { lamp: 8, signal: 91, lampColor: 0xff5454 },
      "seat",
    ),
    preset("Depot refit", "Broad blue-grey rails with bright brass trim.", {
      height: 7.28,
      span: 7.5,
      taper: 53,
      hub: 0.68,
      edgeColor: 0xac8b60,
      hullColor: 0x6a7f97,
      parked: true,
      opening: 42,
      signalColor: 0xffb74e,
      wear: 62,
      channels: 28,
    }),
  ],
});
