import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import type { SymbolDefinition } from "@scenurgy/contracts";
import { roles } from "./construction/assembly";
import { key } from "./construction/frame";
import { stock } from "./construction/surface";
import fence from "./fence";
export { curbMount, type StreetFrame } from "./construction/frame";

/** Discovery is data only: no worker starts, materials or meshes until demand. */
export const fixtures = [fence];
/** Registered logical kinds and optical pigments are independent of part IDs. */
export const streetscapeManifest = {
  schemaVersion: 1,
  namespace: "streetscape",
  version: "1.0.0",
  dependencies: [],
  symbols: [
    ...fixtures.flatMap((f) => f.symbols),
    ...roles.map((label): SymbolDefinition => ({ id: key("part." + label), kind: "type", label })),
    ...Array.from(
      new Set([
        "ground",
        "datum",
        "static-survey",
        ...Object.values(stock).map((s) => "substance." + s),
        ...Object.keys(stock).map((s) => "finish." + s),
      ]),
      (label): SymbolDefinition => ({ id: key(label), kind: "value", label }),
    ),
  ],
} as const;
/** Hosts control installation, residency and world placement. */
export const streetscape = {
  current: { manifest: streetscapeManifest, link: (pin) => fixtures.map((f) => f.link(pin)) },
} satisfies AssetProviderPack;
