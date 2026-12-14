import { levelView } from "../../shared/view";
import { stationStudy } from "../shared/study";
import { checkedGalleryValues, type GalleryBuilder } from "@scenurgy/asset-sdk";
import { buildStationModule } from "./build";
import {
  planStationModule,
  stationFields,
  stationKinds,
  type StationKind,
  type StationEdits,
  type StationControls,
  type StationDetail,
} from "./plan";

/** A preset is only a starting assignment. Topology, finishes and density
 * are still independently editable after selecting it. No preset name or
 * reference-folder label is ever passed into a geometry algorithm. */
type Example = readonly [name: string, description: string, edits: StationEdits];
const examples: Record<
  StationKind,
  readonly [title: string, description: string, ...examples: Example[]]
> = {
  corridor: [
    "Side corridor",
    "Segmented lamps, service recesses and separately selectable connections.",
    ["Side passage", "Through aisle with sealed lateral hatches.", {}],
    ["Right elbow", "Turn 90 degrees through the east threshold.", { forward: false, right: true }],
    [
      "Inspection tee",
      "Cool wider west branch, worn deck plates.",
      { width: 8, depth: 10, left: true, shutters: false, wear: 0.75, warmth: 0.15, lamps: 3 },
    ],
    [
      "Four-way landing",
      "All four apertures on the same deck.",
      { width: 9, depth: 9, right: true, left: true, lamps: 1 },
    ],
  ],
  stair: [
    "Stair flight",
    "Raised back threshold with horizontal treads, real risers and sloping soffit.",
    ["Main deck steps", "Two landings and adjacent lamp bays.", {}],
    [
      "Tall flight",
      "Rise 7.2 m in an 18 m envelope.",
      { rise: 7.2, depth: 18, lamps: 4, warmth: 0.4 },
    ],
    ["Low transom", "Short, broader six-step approach.", { depth: 6, width: 8, rise: 1, lamps: 1 }],
  ],
  spine: [
    "Service spine",
    "Pillared passage with cool vertical service strips.",
    ["Maintenance route", "Low-glare white lights and smooth panels.", {}],
    [
      "Capped landing",
      "Closed far wall with a centre access hatch.",
      { forward: false, shutters: true },
    ],
    [
      "Port turn",
      "Westbound elbow with brighter perimeter.",
      { forward: false, left: true, width: 7, depth: 8, lamps: 4, warmth: 0.4 },
    ],
  ],
  briefing: [
    "Briefing room",
    "Radial instrument table with perimeter keys and a suspended light ring.",
    ["Table bay", "Briefing console and a single entrance.", { forward: false, shutters: true }],
    [
      "Side galleries",
      "Small table outside all four passage axes.",
      { left: true, right: true, radius: 1.55, width: 18, consoles: 6, lamps: 3 },
    ],
  ],
  operations: [
    "Operations room",
    "Stepped operations platform, splayed monitors and status panels.",
    ["Raised console", "Two dedicated risers and a fan of displays.", {}],
    [
      "Shift change",
      "Crossing aisles with wider monitoring bays.",
      { left: true, right: true, width: 19, depth: 21, consoles: 6, warmth: 0.95 },
    ],
  ],
  instrument: [
    "Instrument vestibule",
    "Repeated framed banks with luminous typography-free readouts.",
    ["Opposing panels", "Two independently labelled display hoods.", {}],
    [
      "Small relay",
      "Elbow with one broad display per alcove.",
      { left: true, forward: false, consoles: 1, lamps: 1, steel: 0x91634b, enamel: 0x312e36 },
    ],
  ],
  control: [
    "Control room",
    "Static lift, glazed star plate and a cyan projection table.",
    [
      "Control station",
      "Closed lift doors and a radial control desk.",
      { forward: false, shutters: true },
    ],
    [
      "Parallel readouts",
      "Six displays and a wider three-way plan.",
      { right: true, width: 18, depth: 19, radius: 2.3, consoles: 6, pipes: 1, warmth: 0 },
    ],
  ],
  service: [
    "Utility gallery",
    "Overhead conduits, riser racks, guards and a slotted walkway.",
    [
      "Distribution bay",
      "Three pipes per run and closed end hatches.",
      { forward: false, shutters: true },
    ],
    [
      "Maintenance cross",
      "Four clear thresholds around a heavy riser plant.",
      { depth: 20, width: 17, pipes: 5, left: true, right: true, lamps: 4 },
    ],
  ],
  shaft: [
    "Central light well",
    "A glazed crossing above an open well. Optional visual seats are not walking ports.",
    ["Sealed well", "Central glazed bridge with blind lower wall panels.", {}],
    [
      "Channel crossing",
      "Twin visual seats ten metres below the upper crossing. Light insert is independent.",
      { channel: true },
    ],
    [
      "High service tower",
      "Forty-metre crown and a broader inspection deck.",
      { width: 32, depth: 34, height: 40, lamps: 1, pitch: 3.4, cells: 3, warmth: 0 },
    ],
  ],
};
/** Explicit paths permit the bundler to include every pre-rendered card
 * without pulling the live geometry into the browsing process. */
const covers = {
  corridor: () => new URL("./views/corridor.jpg", import.meta.url).href,
  stair: () => new URL("./views/stair.jpg", import.meta.url).href,
  spine: () => new URL("./views/spine.jpg", import.meta.url).href,
  briefing: () => new URL("./views/briefing.jpg", import.meta.url).href,
  operations: () => new URL("./views/operations.jpg", import.meta.url).href,
  instrument: () => new URL("./views/instrument.jpg", import.meta.url).href,
  control: () => new URL("./views/control.jpg", import.meta.url).href,
  service: () => new URL("./views/service.jpg", import.meta.url).href,
  shaft: () => new URL("./views/shaft.jpg", import.meta.url).href,
};
/** @returns Independently addressable Levels cards for all pedestrian families. */
export const stationCards = stationKinds.map((kind): GalleryBuilder => {
  const [title, description, ...rows] = examples[kind],
    fields = stationFields(kind);
  return {
    id: "death-star-station-" + kind,
    name: "Death Star · " + title,
    description,
    fields,
    category: "Levels",
    tags: ["Star Wars", "Death Star", "Imperial", "architecture", kind],
    heavy: true,
    get previewImage() {
      return covers[kind]();
    },
    presets: rows.map(([name, description, edits]) => {
      const c = planStationModule(kind, { cutaway: true, ...edits }).c;
      return {
        name,
        description,
        values: checkedGalleryValues(
          { fields },
          Object.fromEntries(fields.map((f) => [f.key, c[f.key as keyof StationControls]])),
        ),
      };
    }),
    async build(values, project = levelView) {
      const c = checkedGalleryValues({ fields }, values);
      const source = await buildStationModule(kind, c.lod as StationDetail, c);
      const { meshes, facts, plan } = source;
      return project({ meshes, facts, stage: stationStudy(plan) }, source);
    },
  };
});
