import { charactersManifest as charactersManifest1_0 } from "./retained/worker-assets";
import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import type { SymbolDefinition } from "@scenurgy/contracts";
import { speciesOperation, speciesOutput } from "./species/parameters";
import { crownTypes, speciesBodyTypes, speciesStock } from "./species/vocabulary";
import { bodyTypes } from "./human/body/parameters";
import { headTypes } from "./human/head/parameters";
import { finish, substrates } from "./human/materials";
import { key, operation, outputType } from "./human/parameters";

/** Single setting-independent human type. Body parts and physical stock
 * are separate from the appearance selected by any particular recipe. */
export const charactersManifest1_1 = {
  schemaVersion: 1,
  namespace: "characters",
  version: "1.1.0",
  dependencies: [],
  symbols: [
    { id: outputType, kind: "type", label: "Human", aliases: ["human", "person"] },
    { id: operation, kind: "provider", label: "Parametric adult", outputs: [outputType] },
    ...Array.from(
      new Set([...bodyTypes, ...headTypes]),
      (label): SymbolDefinition => ({ id: key(label), kind: "type", label }),
    ),
    ...Array.from(
      new Set([...Object.values(substrates), "leather", "ground", "wrist", "articulated"]),
      (label): SymbolDefinition => ({ id: key(label), kind: "value", label }),
    ),
    ...Object.keys(substrates).map(
      (label): SymbolDefinition => ({
        id: finish(label),
        kind: "value",
        label: "Human finish " + label,
      }),
    ),
  ] satisfies readonly SymbolDefinition[],
} as const;

/** Extend the symbol table without changing a single byte of either
 * retained edition. The original human operation is also available here.
 * Only the new product accepts species weights. */
export const charactersManifest1_2Species = {
  ...charactersManifest1_1,
  version: "1.2.0",
  symbols: [
    ...charactersManifest1_1.symbols,
    { id: speciesOutput, kind: "type", label: "Humanoid", aliases: ["humanoid", "alien"] },
    {
      id: speciesOperation,
      kind: "provider",
      label: "Blendable humanoid species",
      outputs: [speciesOutput],
    },
    ...[...speciesBodyTypes, ...crownTypes, "marking", "whisker"].map(
      (label): SymbolDefinition => ({ id: key(label), kind: "type", label }),
    ),
    ...Object.keys(speciesStock).map(
      (paint): SymbolDefinition => ({
        id: finish(paint),
        kind: "value",
        label: "Humanoid finish " + paint,
      }),
    ),
  ] satisfies readonly SymbolDefinition[],
} as const;

/** Historical motion-only edition. Its manifest digest differs from the
 * species-only edition even though both published version 1.2.0. */
export const charactersManifest1_2Motion = { ...charactersManifest1_1, version: "1.2.0" } as const;

/** Both products on the current motion-ready palette. */
export const charactersManifest1_3 = { ...charactersManifest1_2Species, version: "1.3.0" } as const;

/** A different rest drawing changes both semantic datums and geometry;
 * the current package must not silently change any already signed pin. */
export const charactersManifest = { ...charactersManifest1_3, version: "1.4.0" } as const;

/** Defer geometry and animation code until the pinned edition is opened. */
export default {
  current: {
    manifest: charactersManifest,
    link: async (pin) => {
      const { linkHuman, linkSpecies } = await import("./index");
      return [linkHuman(pin), linkSpecies(pin)];
    },
  },
  retained: [
    {
      manifest: charactersManifest1_3,
      link: async (pin) => {
        const { linkHuman, linkSpecies } = await import("./index");
        return [linkHuman(pin, false, false), linkSpecies(pin, false, false)];
      },
    },
    {
      manifest: charactersManifest1_2Motion,
      link: async (pin) => [(await import("./index")).linkHuman(pin, false, false)],
    },
    {
      manifest: charactersManifest1_2Species,
      link: async (pin) => {
        const { linkHuman, linkSpecies } = await import("./index");
        return [linkHuman(pin, true), linkSpecies(pin, true)];
      },
    },
    {
      manifest: charactersManifest1_1,
      link: async (pin) => [(await import("./index")).linkHuman(pin, true)],
    },
    {
      manifest: charactersManifest1_0,
      link: async (pin) => [(await import("./retained")).linkHuman(pin)],
    },
  ],
} satisfies AssetProviderPack;
