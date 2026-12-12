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
];
/** Semantic types are separate from recipe-local occurrence numbers. */
const roles = [
  "arm",
  "assembly",
  "back",
  "badge",
  "base",
  "bolt",
  "brace",
  "bracket",
  "button",
  "column",
  "crest",
  "footboard",
  "fork",
  "frame",
  "headrest",
  "kneeler",
  "leg",
  "lumbar",
  "panel",
  "piston",
  "plank",
  "plate",
  "plinth",
  "post",
  "rail",
  "rim",
  "rocker",
  "seat",
  "spindle",
  "spine",
  "spoke",
  "standard",
  "stile",
  "stretcher",
  "tray",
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
