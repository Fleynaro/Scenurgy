import rooms from "@scenurgy/levels-pack/world/contact-sheet.jpg?url";
import observatory from "../capabilities/levels/interiors.jpg?url";
import stair from "./turning-courts-landing.jpg?url";
import tables from "./workshop.png?url";
import city from "./results/linked-turned.png?url";
import thicket from "./results/thicket-trail.png?url";
import gallery from "./results/west-gallery.svg?url";
import lounge from "./results/native-lounge.png?url";
import ledge from "../../../../tests/integration/player/rock-section.svg?url";
import cleft from "../../../../tests/integration/player/rift-section.svg?url";
import districtSource from "./linked-turned.json?raw";
import trailSource from "./thicket-trail.json?raw";
import gallerySource from "./west-gallery.json?raw";
import loungeSource from "./native-lounge.json?raw";
import ledgeSource from "./rock-ledge.json?raw";
import cleftSource from "./metric-rift.json?raw";
import { examples, type PlayerExample } from "./catalog";

/** Display facets only. A scale concerns the subject of a picture, never the
 * solver's budget, the extent of a grant or the number of loaded pages. */
export const scenes = ["City", "Terrain", "Interior", "Mixed"] as const;
export const scales = ["Room", "Level", "Site", "Neighborhood", "Region"] as const;

export interface ResultImage {
  /** A statically imported build asset. Never resolved from a preset or fragment. */
  readonly url: string;
  readonly kind:
    | "In-engine image"
    | "CPU render"
    | "CPU detail"
    | "Measured plan"
    | "Measured section";
  readonly alt: string;
  /** Pixel frame in the shared two-column production captures. Never show
   * an adjacent World when opening or resizing a single result. */
  readonly tile?: {
    readonly width: number;
    readonly height: number;
    readonly row: number;
    readonly rows: number;
  };
}

export interface PresetCard {
  readonly example: PlayerExample;
  readonly scene: (typeof scenes)[number];
  readonly scale: (typeof scales)[number];
  readonly image?: ResultImage;
}

// These files were previously available only through Open preset file.
// Metadata adds discoverability, not a new World type or recipient.
const imported: readonly PlayerExample[] = [
  {
    id: "linked-turned",
    version: 1,
    title: "Turned district",
    description:
      "Two connected streets serve 22 buildings, including a twelve-storey office and a lower office across town.",
    source: districtSource,
  },
  {
    id: "thicket-trail",
    version: 1,
    title: "Thicket trail",
    description: "A pale trail descends through mixed woodland to the edge of a lake.",
    source: trailSource,
  },
  {
    id: "native-lounge",
    version: 1,
    title: "Native lounge",
    description:
      "Compare a yellow two-seat sofa and a violet four-seat sofa in two separate hillside homes.",
    source: loungeSource,
  },
  {
    id: "west-gallery",
    version: 1,
    title: "West-facing gallery",
    description:
      "Explore 13 rooms in two connected buildings. Climb 31 steps to a loop above the gallery.",
    source: gallerySource,
  },
  {
    id: "rock-ledge",
    version: 1,
    title: "Rock ledge",
    description:
      "Two flights rise from a street entrance to a narrow shelf and a covered rock passage.",
    source: ledgeSource,
  },
  {
    id: "metric-rift",
    version: 1,
    title: "Mountain cleft",
    description:
      "An entrance on a hillside leads to a winding cave, 4.5 metres below the path above it.",
    source: cleftSource,
  },
];

const covers = new Map<string, ResultImage>([
  ["linked-turned", { url: city, kind: "CPU render", alt: "22 buildings on two linked streets." }],
  [
    "thicket-trail",
    {
      url: thicket,
      kind: "CPU render",
      alt: "Pale trail through deciduous trees and conifers to a teal lake.",
    },
  ],
  [
    "turning-courts",
    {
      url: stair,
      kind: "In-engine image",
      alt: "View across the upper landing into the branching hall.",
    },
  ],
  [
    "level-1",
    {
      url: observatory,
      kind: "In-engine image",
      alt: "Circular observatory hall with blue light strips.",
      tile: { width: 702, height: 318, row: 0, rows: 2 },
    },
  ],
  [
    "native-lounge",
    {
      url: lounge,
      kind: "CPU detail",
      alt: "The two sofas shown separately, not the surrounding dwelling.",
    },
  ],
  [
    "west-gallery",
    {
      url: gallery,
      kind: "Measured plan",
      alt: "Floors of two buildings, a 31-step staircase and the street between them.",
    },
  ],
  [
    "metric-rift",
    { url: cleft, kind: "Measured section", alt: "Measured route and descent under the hillside." },
  ],
  [
    "rock-ledge",
    {
      url: ledge,
      kind: "Measured section",
      alt: "Three-storey climb from the entrance to a rock gallery.",
    },
  ],
  [
    "workshop",
    {
      url: tables,
      kind: "In-engine image",
      alt: "Two worktables, each with two seats, and a spare chair.",
    },
  ],
]);
[
  "Two natural passages opening into a limestone cave.",
  "Checkered floor and pointed arches in a cloister.",
  "A pale clinical hall with teal wall trim.",
  "A brick hall with exposed overhead pipes.",
].forEach((alt, row) => {
  covers.set("level-" + String(row + 6), {
    url: rooms,
    kind: "In-engine image",
    alt,
    tile: { width: 744, height: 339, row, rows: 4 },
  });
});

// Each shipped document gets two independent browse facets. Entries with
// no matching image still retain the original description and source.
const facets: ReadonlyMap<string, readonly [PresetCard["scene"], PresetCard["scale"]]> = new Map([
  ["linked-turned", ["City", "Neighborhood"]],
  ["four-districts", ["City", "Region"]],
  ["ridge", ["City", "Neighborhood"]],
  ["shift", ["City", "Neighborhood"]],
  ["market", ["City", "Neighborhood"]],
  ["commons", ["City", "Neighborhood"]],
  ["quays", ["City", "Neighborhood"]],
  ["terraces", ["City", "Neighborhood"]],
  ["west-gallery", ["Mixed", "Neighborhood"]],
  ["turning-courts", ["Interior", "Level"]],
  ["native-lounge", ["Interior", "Site"]],
  ["workshop", ["Interior", "Room"]],
  ["seated-workspace", ["Interior", "Room"]],
  ["joinery", ["Interior", "Room"]],
  ["thicket-trail", ["Terrain", "Site"]],
  ["metric-rift", ["Terrain", "Site"]],
  ["upland", ["Terrain", "Region"]],
  ["garden", ["Terrain", "Site"]],
  ["orchard", ["Terrain", "Site"]],
  ["passage", ["Terrain", "Level"]],
  ["divide", ["Terrain", "Region"]],
  ["hollows", ["Terrain", "Region"]],
  ["rock-ledge", ["Mixed", "Level"]],
  ["wet-bridge-survey", ["Mixed", "Site"]],
  ["school", ["Mixed", "Site"]],
  ["boundary", ["Mixed", "Region"]],
  ["estate", ["Mixed", "Site"]],
  ["coppice", ["Mixed", "Site"]],
  ["roofs", ["Mixed", "Site"]],
  ["current", ["Mixed", "Site"]],
  ["cove", ["Mixed", "Site"]],
  ["lanterns", ["Mixed", "Site"]],
  ["station", ["Mixed", "Site"]],
  ["makers", ["Mixed", "Site"]],
  ["port", ["Mixed", "Neighborhood"]],
  ["reach", ["Mixed", "Neighborhood"]],
]);

const featured = [...covers.keys()];
/** Image-bearing cards first. Stable sorting keeps every other legacy choice
 * in its original order and never changes the input selected by a given ID. */
export const presetCards: readonly PresetCard[] = [...examples, ...imported]
  .map((example): PresetCard => {
    const [scene, scale] =
      facets.get(example.id) ??
      (example.id.startsWith("level-") ? ["Interior", "Level"] : ["Mixed", "Site"]);
    const image = covers.get(example.id);
    return { example, scene, scale, ...(image ? { image } : {}) };
  })
  .sort(
    (a, b) =>
      (a.image ? featured.indexOf(a.example.id) : featured.length) -
      (b.image ? featured.indexOf(b.example.id) : featured.length),
  );

/** The select controls own their text. Unrecognized values match nothing;
 * a string can never encode a module, draft contents or a catalog grant. */
export interface PresetFilters {
  readonly query: string;
  readonly scene: string;
  readonly scale: string;
  readonly illustrated: boolean;
}
export const allPresets: PresetFilters = { query: "", scene: "", scale: "", illustrated: false };

// Presentation-only discovery. These terms describe what the verified examples
// contain; a search match cannot set a field or change a generation requirement.
const searchAliases = new Map<string, string>([
  ["Terrain", "природа местность рельеф"],
  ["City", "город застройка городские"],
  ["Interior", "интерьер помещение"],
  ["Neighborhood", "район квартал"],
  ["Region", "регион область"],
  ["Level", "уровень"],
  ["Room", "комната"],
  ["linked-turned", "кварталы улица высотки офис"],
  ["thicket-trail", "лес тропа озеро берег склон кусты ёлки хвоя"],
  ["metric-rift", "пещера ущелье спуск"],
  ["native-lounge", "диван диваны гостиная мебель"],
  ["west-gallery", "лестница здание галерея этаж"],
  ["turning-courts", "лестница галерея двор этаж"],
  ["wet-bridge-survey", "река мост берег"],
  ["rock-ledge", "скала уступ камни"],
  ["cove", "бухта берег озеро"],
  ["orchard", "сад роща"],
]);

/** @param text - Display text or a typed query. @returns Comparable search text,
 * treating Russian ё and е alike without changing how either is displayed. */
const searchText = (text: string) => text.normalize("NFKC").toLowerCase().replaceAll("ё", "е");

/** @param filters - Independent facets plus case-insensitive search terms.
 * @returns Ordered exact references, without reading or admitting any request. */
export function filterPresets(filters: PresetFilters): readonly PresetCard[] {
  const words = searchText(filters.query).trim().split(/\s+/);
  return presetCards.filter(({ example, scene, scale, image }) => {
    if (
      (filters.illustrated && !image) ||
      (filters.scene && filters.scene !== scene) ||
      (filters.scale && filters.scale !== scale)
    )
      return false;
    const description = searchText(
      [
        example.title,
        example.description,
        scene,
        scale,
        image?.alt,
        searchAliases.get(scene),
        searchAliases.get(scale),
        searchAliases.get(example.id),
      ].join(" "),
    );
    return words.every((word) => description.includes(word));
  });
}
