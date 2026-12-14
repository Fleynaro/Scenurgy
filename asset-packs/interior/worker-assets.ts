import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import type { PackPin, SymbolDefinition } from "@scenurgy/contracts";
import {
  interiorManifest,
  interiorManifest1_0,
  linkInteriorChair,
  linkInteriorTable,
} from "./index";

const workSurface = "interior:WorkSurface";
const seating = "interior:Seating";
const functionalInteriorManifest = {
  ...interiorManifest,
  version: "1.2.0",
  symbols: [
    { kind: "type", id: workSurface, label: "Work surface" },
    { kind: "type", id: seating, label: "Seating" },
    ...interiorManifest.symbols.map((symbol) => {
      if (symbol.id === "interior:Table") return { ...symbol, parents: [workSurface] };
      if (symbol.id === "interior:Chair") return { ...symbol, parents: [seating] };
      return symbol;
    }),
  ] satisfies readonly SymbolDefinition[],
} as const;

const joinery = (pin: PackPin) => [linkInteriorChair(pin), linkInteriorTable(pin)];

/** Each retained edition exposes only the operations its own manifest declares. */
export default {
  current: { manifest: functionalInteriorManifest, link: joinery },
  retained: [
    { manifest: interiorManifest, link: joinery },
    { manifest: interiorManifest1_0, link: (pin) => [linkInteriorChair(pin)] },
  ],
} satisfies AssetProviderPack;
