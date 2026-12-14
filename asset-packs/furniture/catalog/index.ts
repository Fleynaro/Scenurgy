import type { GalleryValues } from "@scenurgy/asset-sdk";
import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import type { SymbolDefinition } from "@scenurgy/contracts";
import { key, substrates } from "./stock";
import spindleChair from "../seating/spindle-chair";
import armchair from "../seating/armchair";
import rockingChair from "../seating/rocking-chair";
import taskChair from "../seating/task-chair";
import highChair from "../seating/high-chair";
import barStool from "../seating/bar-stool";
import milkingStool from "../seating/milking-stool";
import footstool from "../seating/footstool";
import hallBench from "../seating/hall-bench";
import pew from "../seating/pew";
import sofa from "../lounge/sofa";
import sectional from "../lounge/sectional";
import chaise from "../lounge/chaise";
import daybed from "../lounge/daybed";
import bed from "../lounge/bed";
import canopyBed from "../lounge/canopy-bed";
import bunkBed from "../lounge/bunk-bed";
import crib from "../lounge/crib";
import rockingCradle from "../lounge/rocking-cradle";
import hammock from "../lounge/hammock";
import leafTable from "../tables/leaf-table";
import pedestalTable from "../tables/pedestal-table";
import coffeeTable from "../tables/coffee-table";
import console from "../tables/console";
import writingDesk from "../tables/writing-desk";
import rolltop from "../tables/rolltop";
import draftingTable from "../tables/drafting-table";
import dressingTable from "../tables/dressing-table";
import workbench from "../tables/workbench";
import lectern from "../tables/lectern";
import bookcase from "../storage/bookcase";
import wardrobe from "../storage/wardrobe";
import dresser from "../storage/dresser";
import nightstand from "../storage/nightstand";
import linenChest from "../storage/linen-chest";
import sideboard from "../storage/sideboard";
import chinaCabinet from "../storage/china-cabinet";
import filingCabinet from "../storage/filing-cabinet";
import shoeRack from "../storage/shoe-rack";
import wineRack from "../storage/wine-rack";
import coatTree from "../fittings/coat-tree";
import coatRail from "../fittings/coat-rail";
import roomDivider from "../fittings/room-divider";
import chevalMirror from "../fittings/cheval-mirror";
import wallShelf from "../fittings/wall-shelf";
import towelStand from "../fittings/towel-stand";
import clothesValet from "../fittings/clothes-valet";
import kitchenIsland from "../fittings/kitchen-island";
import servingTrolley from "../fittings/serving-trolley";
import plantStand from "../fittings/plant-stand";
/** Providers are discovered statically. No mesh or preset needs to be
 * constructed in order to discover the semantic capability of the pack. */
export const designs = [
  spindleChair,
  armchair,
  rockingChair,
  taskChair,
  highChair,
  barStool,
  milkingStool,
  footstool,
  hallBench,
  pew,
  sofa,
  sectional,
  chaise,
  daybed,
  bed,
  canopyBed,
  bunkBed,
  crib,
  rockingCradle,
  hammock,
  leafTable,
  pedestalTable,
  coffeeTable,
  console,
  writingDesk,
  rolltop,
  draftingTable,
  dressingTable,
  workbench,
  lectern,
  bookcase,
  wardrobe,
  dresser,
  nightstand,
  linenChest,
  sideboard,
  chinaCabinet,
  filingCabinet,
  shoeRack,
  wineRack,
  coatTree,
  coatRail,
  roomDivider,
  chevalMirror,
  wallShelf,
  towelStand,
  clothesValet,
  kitchenIsland,
  servingTrolley,
  plantStand,
];
/** Semantic types are separate from recipe-local occurrence numbers. */
const roles = [
  "apron",
  "arm",
  "assembly",
  "axle",
  "back",
  "badge",
  "band",
  "base",
  "batten",
  "bearer",
  "blanket",
  "blotter",
  "board",
  "bolster",
  "bolt",
  "boss",
  "bottom",
  "brace",
  "bracket",
  "button",
  "cap",
  "capital",
  "cheek",
  "column",
  "cord",
  "cornice",
  "crest",
  "curtain",
  "deck",
  "divider",
  "dog",
  "door",
  "drawer",
  "finial",
  "flute",
  "fold",
  "foot",
  "footboard",
  "fork",
  "frame",
  "grip",
  "guard",
  "guide",
  "handle",
  "headboard",
  "headrest",
  "hinge",
  "holder",
  "hook",
  "hoop",
  "hub",
  "inlay",
  "insert",
  "jaw",
  "keel",
  "kneeler",
  "knob",
  "label",
  "ladder",
  "leaf",
  "leg",
  "lid",
  "liner",
  "lip",
  "lock",
  "lumbar",
  "mattress",
  "mirror",
  "moulding",
  "muntin",
  "neck",
  "pane",
  "panel",
  "pillow",
  "piston",
  "pivot",
  "plank",
  "plate",
  "plinth",
  "post",
  "rail",
  "rim",
  "rocker",
  "rung",
  "screen",
  "screw",
  "seat",
  "separator",
  "shelf",
  "shutter",
  "slat",
  "sled",
  "slide",
  "spindle",
  "spine",
  "spoke",
  "spreader",
  "standard",
  "stay",
  "stile",
  "stretcher",
  "strut",
  "support",
  "top",
  "track",
  "tray",
  "valance",
  "weave",
  "welt",
  "wheel",
  "wing",
  "yoke",
];
export const furnitureManifest = {
  schemaVersion: 1,
  namespace: "furniture",
  version: "1.0.0",
  dependencies: [],
  symbols: [
    ...designs.flatMap((item) => item.symbols),
    ...roles.map(
      (role): SymbolDefinition => ({ id: key("part." + role), kind: "type", label: role }),
    ),
    ...Array.from(
      new Set([
        "wall",
        "floor",
        "datum",
        "static.display",
        ...Object.values(substrates).map((name) => "stock." + name),
        ...Object.keys(substrates).map((name) => "finish." + name),
      ]),
      (label): SymbolDefinition => ({ id: key(label), kind: "value", label }),
    ),
  ],
} as const;
/** The same checked operations serve isolated inspection and host linking. */
export const furniture = {
  current: { manifest: furnitureManifest, link: (pin) => designs.map((item) => item.link(pin)) },
} satisfies AssetProviderPack;

/** @param id - Installed furniture builder ID. @param values - Sparse item controls.
 * @param level - Display detail. @returns The pack-owned constant finish factors.
 * Studio can resolve recipe colours without building a second copy of the geometry. */
export function furnitureFinishes(id: string, values: GalleryValues, level: 0 | 1 | 2) {
  const design = designs.find((item) => item.id === id);
  if (design === undefined) throw new RangeError("Unknown furniture builder");
  return design.finishes(values, level);
}
