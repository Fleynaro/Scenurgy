import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import type { SymbolDefinition } from "@scenurgy/contracts";
import { roles } from "./construction/fixture";
import { stock, symbol } from "./construction/controls";
import grate from "./drain-grate";
import cover from "./access-cover";
import pole from "./service-pole";
import cabinet from "./service-cabinet";
import hydrant from "./hydrant";
import pipe from "./pipe-section";
import stand from "./water-stand";
import condenser from "./condenser";

/** Inert descriptors; imports install no scene, jobs, networks or live systems. */
export const fixtures = [grate, cover, pole, cabinet, hydrant, pipe, stand, condenser];
const values = [
  "ground",
  "datum",
  "static-shell",
  ...new Set(Object.values(stock).map((s) => "substance." + s)),
  ...Object.keys(stock).map((k) => "finish." + k),
];
/** All slot, port and part symbols belong to this edition. */
export const utilitiesManifest = {
  schemaVersion: 1,
  namespace: "utilities",
  version: "1.0.0",
  dependencies: [],
  symbols: [
    ...fixtures.flatMap((f) => f.symbols),
    ...roles.map(
      (label): SymbolDefinition => ({ id: symbol("part." + label), kind: "type", label }),
    ),
    ...values.map((label): SymbolDefinition => ({ id: symbol(label), kind: "value", label })),
  ],
} as const;
/** Opt-in SDK installation; the host decides whether to link this edition. */
export const utilities = {
  current: { manifest: utilitiesManifest, link: (pin) => fixtures.map((f) => f.link(pin)) },
} satisfies AssetProviderPack;
