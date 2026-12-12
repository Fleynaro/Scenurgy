import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import type { SymbolDefinition } from "@scenurgy/contracts";
import { roles } from "./workshop/assembly";
import { key, substances } from "./workshop/settings";
import greenhouse from "./greenhouse";
import bale from "./hay-bale";
import trough from "./stock-trough";
import jump from "./horse-jump";
import trellis from "./trellis";
import well from "./draw-well";
import barrow from "./wheelbarrow";
import wind from "./windpump";

/** Pure registrations: discovery runs neither a scene solver nor a mesh job. */
export const stock = [greenhouse, bale, trough, jump, trellis, well, barrow, wind];
const values = new Set([
  "bearing",
  "datum",
  "static-display",
  ...Object.values(substances).map((s) => "substance." + s),
  ...Object.keys(substances).map((s) => "finish." + s),
]);
export const ruralManifest = {
  schemaVersion: 1,
  namespace: "rural-stock",
  version: "1.0.0",
  dependencies: [],
  symbols: [
    ...stock.flatMap((s) => s.symbols),
    ...roles.map((label): SymbolDefinition => ({ id: key("part." + label), kind: "type", label })),
    ...Array.from(values, (label): SymbolDefinition => ({ id: key(label), kind: "value", label })),
  ],
} as const;
/** Hosts explicitly choose whether to install these independent operations. */
export const ruralStock = {
  current: { manifest: ruralManifest, link: (pin) => stock.map((s) => s.link(pin)) },
} satisfies AssetProviderPack;
