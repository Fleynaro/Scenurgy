import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import type {
  GalleryBuilder,
  GalleryField,
  GalleryModel,
  GalleryPreset,
  GalleryValues,
} from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import { railDomains } from "../parameters";
import { buildLevelCrossing } from "./assembly";
export { buildLevelCrossing } from "./assembly";
export type { LevelCrossingInput } from "./assembly";
export { verifyLevelCrossing } from "./survey";
export type { CrossingSurvey } from "./survey";

/** [min, max, step, default, label, group]. Keep the common track controls
 * literally shared rather than deriving special rail stock for crossings. */
export const crossingDomains = {
  length: railDomains.length,
  gauge: railDomains.gauge,
  railHeight: railDomains.railHeight,
  headWidth: railDomains.headWidth,
  footRatio: railDomains.footRatio,
  flangeway: railDomains.flangeway,
  pitch: railDomains.pitch,
  rust: railDomains.rust,
  grit: railDomains.grit,
  lighting: railDomains.lighting,
  plank: railDomains.plank,
  boardColor: railDomains.boardColor,
  tieColor: railDomains.tieColor,
  markerColor: railDomains.markerColor,
  weathering: railDomains.weathering,
  seed: railDomains.seed,
  lod: railDomains.lod,
  position: [0.1, 0.9, 0.01, 0.5, "Crossing station / length", "Placement"],
  west: [2, 60, 0.1, 8, "First approach (m)", "Placement"],
  east: [2, 60, 0.1, 8, "Second approach (m)", "Placement"],
  lanes: [1, 12, 1, 2, "Traffic lanes", "Carriageway"],
  laneWidth: [1.8, 6, 0.05, 3.25, "Lane width (m)", "Carriageway"],
  margin: [0, 2, 0.05, 0.25, "Road shoulder (m)", "Carriageway"],
  left: [0, 6, 0.05, 1.5, "Left sidewalk (m)", "Carriageway"],
  right: [0, 6, 0.05, 1.5, "Right sidewalk (m)", "Carriageway"],
  stripe: [0, 0.35, 0.01, 0.12, "Road stripe (m)", "Carriageway"],
  paving: [0, 0xffffff, 1, 0x4c5057, "Approach colour", "Finishes"],
  paths: [0.5, 10, 0.01, 2.4, "Clear width (m)", "Footpath"],
  block: [0.12, 4, 0.01, 0.45, "Paver width (m)", "Footpath"],
  course: [0.14, 1.2, 0.01, 0.39, "Course pitch (m)", "Footpath"],
  band: [0, 12, 1, 3, "Accent row interval", "Footpath"],
} as const;
const fields: GalleryField[] = [
  {
    key: "approach",
    label: "Transverse surface",
    kind: "select",
    group: "Placement",
    options: [
      { value: "road", label: "Road with optional sidewalks" },
      { value: "walk", label: "Footpath" },
    ],
  },
  {
    key: "stock",
    label: "Insert material",
    kind: "select",
    group: "Finishes",
    options: ["timber", "steel", "rubber"].map((value) => ({ value, label: value })),
  },
  ...Object.entries(crossingDomains).map(
    ([key, [min, max, step, , label, group]]): GalleryField => ({
      key,
      min,
      max,
      step,
      label,
      group,
      kind: "range",
      ...(max === 0xffffff ? { display: "color" } : {}),
      ...(group === "Carriageway" || group === "Footpath"
        ? { visibleWhen: [{ approach: [group === "Carriageway" ? "road" : "walk"] }] }
        : {}),
    }),
  ),
];
const defaults = {
  ...Object.fromEntries(Object.entries(crossingDomains).map(([key, row]) => [key, row[3]])),
  approach: "road",
  stock: "timber",
};
/** @param name - Card label. @param description - Inspectable choices.
 * @param edits - Sparse numeric controls. @returns Complete re-editable values. */
const sample = (name: string, description: string, edits: GalleryValues): GalleryPreset => ({
  name,
  description,
  values: { ...defaults, ...edits },
});
/** The Gallery is a projection of the four verified products. Prefix both
 * surface and part addresses so the same lane on two arms cannot alias in
 * optical inspection. Per-member SDK recipes remain unchanged. */
export class LevelCrossingBuilder implements GalleryBuilder {
  readonly id = "level-crossing";
  readonly name = "Rail, road & path crossing";
  readonly category = "Routes";
  readonly tags = ["rail", "crossing", "track", "road", "footpath", "flangeway"];
  readonly description =
    "Meet a real roadway or footpath at a cut insert, retaining the running heads and clear flange openings.";
  readonly heavy = true;
  readonly previewImage = new URL("./landings.jpg", import.meta.url).href;
  readonly fields = fields;
  readonly presets = [
    sample("Town crossing", "Two lanes and two flush footways meet timber panels.", {}),
    sample("Towpath", "Narrow-gauge rails cut through a banded walking path.", {
      approach: "walk",
      length: 14,
      paths: 2.95,
      west: 6,
      east: 7,
      gauge: 0.762,
      paving: 0xbd9d72,
      position: 0.44,
      block: 0.66,
      course: 0.31,
      rust: 0.79,
    }),
    sample("Yard transfer", "One service lane, offset, no markings or sidewalks.", {
      length: 15,
      lanes: 1,
      laneWidth: 3.55,
      stripe: 0,
      left: 0,
      right: 0,
      west: 4,
      east: 9,
      stock: "steel",
      boardColor: 0x657681,
      paving: 0x826e58,
      position: 0.63,
      weathering: 0.69,
    }),
    sample("Freight avenue", "Three traffic lanes, asymmetric footways and rubber panels.", {
      length: 29,
      lanes: 3,
      left: 2.45,
      right: 1.15,
      stock: "rubber",
      boardColor: 0x313336,
      tieColor: 0x666052,
      lighting: 1.4,
      grit: 0.27,
      gauge: 1.52,
      east: 13,
      west: 10,
    }),
  ];
  /** @param values - Exact, inspector-validated scalar record.
   * @returns Batched draws from all four verified local residents. */
  async build(values: GalleryValues): Promise<GalleryModel> {
    const v = checkedGalleryValues(this, values);
    const n = (k: string) => Number(v[k]);
    const { members, report, ports } = await buildLevelCrossing({
      rail: {
        length: n("length"),
        gauge: n("gauge"),
        railHeight: n("railHeight"),
        headWidth: n("headWidth"),
        footRatio: n("footRatio"),
        flangeway: n("flangeway"),
        pitch: n("pitch"),
        rust: n("rust"),
        grit: n("grit"),
        lighting: n("lighting"),
        plank: n("plank"),
        boardColor: n("boardColor"),
        tieColor: n("tieColor"),
        markerColor: n("markerColor"),
        weathering: n("weathering"),
        seed: n("seed"),
        lod: n("lod"),
      },
      station: n("position") * n("length"),
      lengths: [n("west"), n("east")],
      panel: v.stock === "steel" ? "steel" : v.stock === "rubber" ? "rubber" : "timber",
      approach:
        v.approach === "walk"
          ? {
              kind: "walk",
              section: {
                width: n("paths"),
                block: n("block"),
                course: n("course"),
                band: n("band"),
                surface: n("paving"),
                seed: n("seed"),
              },
            }
          : {
              kind: "road",
              section: {
                lanes: n("lanes"),
                laneWidth: n("laneWidth"),
                walkLeft: n("left"),
                walkRight: n("right"),
                shoulder: n("margin"),
                stripe: n("stripe"),
                edgeLine: n("stripe") ? 1 : 0,
                pavement: n("paving"),
                seed: n("seed"),
              },
            },
    });
    const meshes = Object.entries(members).flatMap(([id, resident]) =>
      resident.meshes.map((mesh) => {
        if (!mesh.surfaces) throw new RangeError("Missing crossing ownership");
        const address = (name: string) => parseLocalId(id + "." + name, "/crossing");
        return {
          ...mesh,
          part: address(mesh.part),
          surfaces: mesh.surfaces.map((s) => ({
            ...s,
            part: address(s.part),
            slot: address(s.slot),
          })),
        };
      }),
    );
    return {
      meshes,
      facts: {
        LOD: n("lod"),
        "Outer ports": ports.length,
        "Slot clearance (mm)": report.clearance * 1000,
        "Edge gap (µm)": Math.ceil(report.edgeGap * 1e6),
      },
    };
  }
}
export const levelCrossingBuilder = new LevelCrossingBuilder();
