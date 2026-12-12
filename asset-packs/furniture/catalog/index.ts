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
];
/** Semantic types are separate from recipe-local occurrence numbers. */
const roles = [
  "apron",
  "arm",
  "assembly",
  "back",
  "badge",
  "band",
  "base",
  "blanket",
  "bolster",
  "bolt",
  "brace",
  "bracket",
  "button",
  "column",
  "cord",
  "cornice",
  "crest",
  "curtain",
  "deck",
  "finial",
  "fold",
  "foot",
  "footboard",
  "fork",
  "frame",
  "guard",
  "headboard",
  "headrest",
  "hook",
  "keel",
  "kneeler",
  "ladder",
  "leg",
  "lumbar",
  "mattress",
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
  "seat",
  "slat",
  "spindle",
  "spine",
  "spoke",
  "spreader",
  "standard",
  "stile",
  "stretcher",
  "strut",
  "tray",
  "valance",
  "weave",
  "welt",
  "wheel",
  "wing",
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
