import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import type { SymbolDefinition } from "@scenurgy/contracts";
import { symbol, substances } from "./workshop/controls";
import { roles } from "./workshop/fixture";
import fountain from "./fountain";
import memorial from "./memorial";
import pergola from "./pergola";
import clock from "./street-clock";
import swing from "./swing";
import climbingFrame from "./climbing-frame";
import sportsGoal from "./sports-goal";
import basketballHoop from "./basketball-hoop";
/** Trusted catalog, independent of scene generation, host selection and placement. */
export const fixtures = [
  fountain,
  memorial,
  pergola,
  clock,
  swing,
  climbingFrame,
  sportsGoal,
  basketballHoop,
];
export const publicSpaceManifest = {
  schemaVersion: 1,
  namespace: "public-space",
  version: "1.0.0",
  dependencies: [],
  symbols: [
    ...fixtures.flatMap((f) => f.symbols),
    ...roles.map(
      (label): SymbolDefinition => ({ id: symbol("part." + label), kind: "type", label }),
    ),
    ...[
      "ground",
      "datum",
      "static-only",
      ...new Set(Object.values(substances).map((s) => "substance." + s)),
      ...Object.keys(substances).map((s) => "finish." + s),
    ].map((label): SymbolDefinition => ({ id: symbol(label), kind: "value", label })),
  ],
} as const;
/** Every operation creates fresh per-call analytical plans and owned buffers. */
export const publicSpace = {
  current: { manifest: publicSpaceManifest, link: (pin) => fixtures.map((f) => f.link(pin)) },
} satisfies AssetProviderPack;
