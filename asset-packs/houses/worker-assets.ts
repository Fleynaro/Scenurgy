import { frontageTypes } from "./residential/frontage";
import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import type { SymbolDefinition } from "@scenurgy/contracts";
import { finishes } from "./residential/draft";
import { key, paint } from "./residential/materials";
import { wingTypes } from "./residential/annex";
import { terraceTypes } from "./residential/terraces";
import { roofTypes } from "./residential/roof";
import { facadeTypes } from "./residential/facade";
import { interiorTypes } from "./residential/interior";

// Shared joinery and glass vocabulary is registered once across the whole assembly.
const vocabulary = new Set([
  ...wingTypes,
  ...terraceTypes,
  ...roofTypes,
  ...facadeTypes,
  ...interiorTypes,
]);
const values = [
  "levelSite",
  "entry",
  "fixedArchitecture",
  "stone",
  "wood",
  "metal",
  "ceramic",
  "glass",
  "brick",
  "plaster",
  "diffuser",
  "weatheredStock",
];
/** Setting-independent. The host chooses an exact edition before opening the operation. */
export const housesManifest1_0 = {
  schemaVersion: 1,
  namespace: "houses",
  version: "1.0.0",
  dependencies: [],
  symbols: [
    { id: key("House"), label: "Residential house", kind: "type", aliases: ["house", "dwelling"] },
    {
      id: key("residential"),
      label: "Residential house builder",
      kind: "provider",
      outputs: [key("House")],
    },
    ...Array.from(
      vocabulary,
      (label): SymbolDefinition => ({ id: key(label), label, kind: "type" }),
    ),
    ...values.map((label): SymbolDefinition => ({ id: key(label), label, kind: "value" })),
    ...finishes.map(
      (role): SymbolDefinition => ({ id: paint(role), label: "House " + role, kind: "value" }),
    ),
  ] satisfies readonly SymbolDefinition[],
} as const;
/** Append new symbols without rewriting the digest or inventory of a saved dwelling. */
export const housesManifest = {
  ...housesManifest1_0,
  version: "1.1.0",
  symbols: [
    ...housesManifest1_0.symbols,
    ...frontageTypes.map((label): SymbolDefinition => ({ id: key(label), label, kind: "type" })),
  ],
} as const;
export default {
  current: {
    manifest: housesManifest,
    link: async (pin) => [(await import("./index")).linkHouse(pin)],
  },
  retained: [
    {
      manifest: housesManifest1_0,
      link: async (pin) => [(await import("./index")).linkHouse(pin)],
    },
  ],
} satisfies AssetProviderPack;
