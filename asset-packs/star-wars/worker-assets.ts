import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import type { SymbolDefinition } from "@scenurgy/contracts";
import { arclightDesign, starKey } from "./cruiser/identity";
import { symbols } from "./cruiser/materials";
import { extraSymbols as providenceSymbols } from "./invisible-hand/materials";
import { providenceDesign } from "./invisible-hand/parameters";
import { venatorDesign } from "./venator/parameters";
import { extraSymbols as venatorSymbols } from "./venator/materials";

/** Host-selected setting for the cruiser type, model family and its component vocabulary. */
export const starWarsSetting = starKey("galaxy");
const settings = [starWarsSetting] as const;
const cruiser = starKey("Cruiser");
export const provider = starKey("arclightCruiser");
export const venator = starKey("venatorCruiser");
export const providence = starKey("providenceCruiser");
/** The named flagship has its own identity within the repeatable Providence class. */
export const invisibleHand = starKey("invisible-hand");

/** Retained Arclight-only manifest. Its digest identifies existing saves and prepared recipes. */
export const starWarsManifest1_0 = {
  schemaVersion: 1,
  namespace: "star-wars",
  version: "1.0.0",
  dependencies: [],
  symbols: [
    { id: starWarsSetting, kind: "setting", label: "Star Wars" },
    { id: cruiser, kind: "type", label: "Cruiser", aliases: ["cruiser"], settings },
    {
      id: arclightDesign,
      kind: "design",
      label: "Arclight class",
      aliases: ["arclight"],
      design: { type: cruiser, edition: "v1" },
      settings,
    },
    { id: provider, kind: "provider", label: "Arclight cruiser", outputs: [cruiser], settings },
    ...symbols.map((symbol) => ({ ...symbol, settings })),
  ] satisfies readonly SymbolDefinition[],
} as const;

/** Retained edition with the original Arclight and Venator designs, vocabulary and operations. */
export const starWarsManifest1_1 = {
  ...starWarsManifest1_0,
  version: "1.1.0",
  symbols: [
    ...starWarsManifest1_0.symbols,
    {
      id: venatorDesign,
      kind: "design",
      label: "Venator-class Star Destroyer",
      aliases: ["venator"],
      design: { type: cruiser, edition: "v1" },
      settings,
    },
    { id: venator, kind: "provider", label: "Venator cruiser", outputs: [cruiser], settings },
    ...venatorSymbols.map((symbol) => ({ ...symbol, settings })),
  ] satisfies readonly SymbolDefinition[],
} as const;

/** Current edition adds a repeatable class and declares which class realizes the Invisible Hand. */
export const starWarsManifest = {
  ...starWarsManifest1_1,
  version: "1.2.0",
  symbols: [
    ...starWarsManifest1_1.symbols,
    {
      id: providenceDesign,
      kind: "design",
      label: "Providence-class carrier/destroyer",
      aliases: ["providence"],
      design: { type: cruiser, edition: "v1" },
      settings,
    },
    {
      id: invisibleHand,
      kind: "subject",
      label: "Invisible Hand",
      aliases: ["invisible-hand", "Invisible Hand"],
      subject: { design: providenceDesign },
      settings,
    },
    {
      id: providence,
      kind: "provider",
      label: "Providence cruiser",
      outputs: [cruiser],
      settings,
    },
    ...providenceSymbols.map((symbol) => ({ ...symbol, settings })),
  ] satisfies readonly SymbolDefinition[],
} as const;

/** The player can read the manifest alongside unrelated settings. Load the
 * mesh code only when a worker actually links this exact artifact. */
export default {
  current: {
    manifest: starWarsManifest,
    link: async (pin) => {
      const { linkArclight, linkVenator, linkProvidence } = await import("./index");
      return [linkArclight(pin), linkVenator(pin), linkProvidence(pin)];
    },
  },
  retained: [
    {
      manifest: starWarsManifest1_1,
      link: async (pin) => {
        const { linkArclight, linkVenator } = await import("./index");
        return [linkArclight(pin), linkVenator(pin)];
      },
    },
    {
      manifest: starWarsManifest1_0,
      link: async (pin) => {
        const { linkArclight } = await import("./index");
        return [linkArclight(pin)];
      },
    },
  ],
} satisfies AssetProviderPack;
