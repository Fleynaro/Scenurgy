import { levelView } from "../../shared/view";
import { fittingStudy, towerStudy } from "../study";
import {
  checkedGalleryValues,
  type GalleryBuilder,
  type GalleryField,
  type GalleryModel,
  type GalleryPreset,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import { horizon } from "./horizon";
import {
  councilDefaults,
  rotundaDefaults,
  seatDefaults,
  seatFields,
  towerFields,
  type SeatSettings,
  type TowerLod,
  type TowerSettings,
} from "./controls";
import { buildHighCouncilChamber } from "./council";
import { buildStarMapRotunda } from "./rotunda";
import { buildCouncilSeat } from "./seat";

/** The sky uses the gallery's existing camera-relative presentation; not
 * a plane in either window, or part of the room's static collision hull. */
class TowerCard implements GalleryBuilder {
  readonly category = "Levels";
  readonly tags = ["Star Wars", "Coruscant", "Jedi Temple", "Tower", "Rooms"];
  readonly heavy = true;
  readonly fields = towerFields;
  readonly presets: readonly GalleryPreset[];
  readonly presetSheet;
  /** @param id - Stable link. @param name - UI heading. @param description -
   * Architectural purpose. @param defaults - First complete settings table.
   * @param buildRoom - Independent public builder. @param url - Real exposures.
   * @param examples - Sparse deltas, expanded before gallery serialization. */
  constructor(
    readonly id: string,
    readonly name: string,
    readonly description: string,
    defaults: TowerSettings,
    private readonly buildRoom: typeof buildHighCouncilChamber,
    url: string,
    examples: readonly (readonly [string, string, Partial<TowerSettings>])[],
  ) {
    this.presets = examples.map(([name, description, patch]) => ({
      name,
      description,
      values: checkedGalleryValues(this, { ...defaults, ...patch }),
    }));
    this.presetSheet = { url, columns: examples.length, aspect: 16 / 9 };
  }
  /** @param values - Validated gallery draft. @returns Direct projection without World writes. */
  async build(values: GalleryValues, project = levelView): Promise<GalleryModel> {
    const c = checkedGalleryValues(this, values) as TowerSettings,
      lod = c.lod as TowerLod;
    const m = await this.buildRoom(lod, c);
    const stage = towerStudy(c);
    return project(
      c.starfield && !c.cutaway
        ? { meshes: [...m.meshes, horizon(lod, c)], presentation: "space", facts: m.facts, stage }
        : { meshes: m.meshes, facts: m.facts, stage },
      m,
    );
  }
}
const chairExamples: readonly (readonly [string, string, Partial<SeatSettings>])[] = [
  ["Council seat", "Tall, sloping back with raised upholstered arms.", {}],
  [
    "Wing seat",
    "Squat flared shoulders and broad arms.",
    { armFlare: 0.28, seatCurve: 0.07, seatBack: 1.11 },
  ],
  [
    "Low cradle",
    "Rounded shell with a lower seat and no arms.",
    { armRise: 0, seatCurve: 1, seatBack: 0.75 },
  ],
];
class ChairCard implements GalleryBuilder {
  readonly category = "Furniture";
  readonly tags = ["Star Wars", "Council", "Jedi Temple", "Seat"];
  readonly id = "jedi-temple-council-seat";
  readonly name = "Jedi Temple · Council Seat";
  readonly description =
    "An independently mountable chair, from a low cradle to a tall, flared back.";
  readonly fields: readonly GalleryField[] = seatFields;
  readonly presets = chairExamples.map(([name, description, edits]) => ({
    name,
    description,
    values: checkedGalleryValues(this, { ...seatDefaults, ...edits }),
  }));
  readonly presetSheet = {
    url: new URL("./seat/presets.jpg", import.meta.url).href,
    columns: 3,
    aspect: 16 / 9,
  };
  /** @param values - Independent chair sizes and finishes. @returns Gallery buffers. */
  async build(values: GalleryValues) {
    const c = checkedGalleryValues(this, values) as SeatSettings;
    const { meshes, facts } = await buildCouncilSeat(c.lod as TowerLod, c);
    return { meshes, facts, stage: fittingStudy(c.seatWidth, c.seatBack, c.seatDepth) };
  }
}
export const jediTowerCards: readonly GalleryBuilder[] = [
  new TowerCard(
    "jedi-temple-high-council-chamber",
    "Jedi Temple · High Council Chamber",
    "A double-height glazed rotunda with a floral stone pavement and individual seats.",
    councilDefaults,
    buildHighCouncilChamber,
    new URL("./council/presets.jpg", import.meta.url).href,
    [
      ["Council ring", "Twelve mixed seats, divided clerestory, quatrefoil light.", {}],
      [
        "Hearing",
        "Six wide wing chairs and an open centre.",
        {
          seats: 6,
          seatWidth: 1.34,
          seatBack: 1.49,
          setback: 1.62,
          breakAngle: 72,
          wideEvery: 1,
          lowEvery: 0,
          petals: 9,
          field: 0x8e9caa,
          armRise: 0.26,
          bays: 7,
        },
      ],
      [
        "Empty chamber",
        "Intact enclosure, camera-relative display sky, no chairs.",
        { seats: 0, cutaway: false },
      ],
    ],
  ),
  new TowerCard(
    "jedi-temple-star-map-rotunda",
    "Jedi Temple · Star Map Rotunda",
    "A lower tower with a floating luminous field, black flutes and a brass rosette.",
    rotundaDefaults,
    buildStarMapRotunda,
    new URL("./rotunda/presets.jpg", import.meta.url).href,
    [
      ["Star map", "Single-height panoramic windows and a suspended projection.", {}],
      [
        "Seminar",
        "Wide drum with an asymmetric seating gap and a denser projection.",
        {
          seats: 9,
          radius: 7.2,
          height: 5.85,
          breakAngle: 72,
          bays: 10,
          flutes: 5,
          projection: 262,
          spread: 0.39,
          starlight: 0xffdd81,
          petals: 11,
        },
      ],
      [
        "Still room",
        "Intact shell, ambient starfield, overhead light and no internal projection.",
        { projection: 0, arms: 6, cutaway: false },
      ],
    ],
  ),
  new ChairCard(),
];
