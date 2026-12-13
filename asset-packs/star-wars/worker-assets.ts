import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import type { PackPin, SymbolDefinition } from "@scenurgy/contracts";
import { parseSymbol } from "@scenurgy/contracts";
import type * as Providers from "./index";
import { templeCorridorSymbols } from "./levels/jedi-temple/corridors/identity";
import { jediHallSymbols } from "./levels/jedi-temple/halls/identity";
import { templeHangarSymbols } from "./levels/jedi-temple/hangar/identity";
import { jediTowerSymbols } from "./levels/jedi-temple/towers/identity";
import { shipLayoutSymbols } from "./levels/invisible-hand/ship-layout/identity";
import { broadsideSymbols } from "./levels/invisible-hand/broadside-gun-deck/identity";
import { expressTurboliftSymbols } from "./levels/invisible-hand/turbolift-shaft/identity";
import { broadsidePropSymbols } from "./props/invisible-hand/broadside-deck/identity";
import { escapeGallerySymbols } from "./levels/invisible-hand/escape-pod-gallery/identity";
import { escapePodRouteSymbols } from "./levels/invisible-hand/escape-pod-gallery/scene/identity";
import { escapePodSymbols } from "./props/invisible-hand/escape-pod-hatch/identity";
import {
  bridgeRampSymbols,
  bridgeShellSymbols,
} from "./levels/invisible-hand/command-bridge/identity";
import { commandBridgeSceneSymbols } from "./levels/invisible-hand/command-bridge/scene/identity";
import { bridgeFittingSymbols } from "./props/invisible-hand/command-bridge-fittings/identity";
import { mainHangarSymbols } from "./levels/invisible-hand/main-hangar/identity";
import { hangarDeckSymbols } from "./levels/invisible-hand/main-hangar-deck/identity";
import { mainHangarSceneSymbols } from "./levels/invisible-hand/main-hangar-scene/identity";
import { hangarEquipmentSymbols } from "./props/invisible-hand/hangar-equipment/identity";
import { eta2Symbols } from "./spacecraft/ships/eta-2-jedi-starfighter/identity";
import { vultureDroidSymbols } from "./spacecraft/ships/vulture-droid/identity";
import { mttSymbols } from "./vehicles/ground/mtt/identity";
import { droidSymbols } from "./props/droids/identity";
import { observationDeckSymbols } from "./levels/invisible-hand/kit/identity";
import { observationRouteSymbols } from "./levels/invisible-hand/observation-route/identity";
import { transferCorridorSymbols } from "./levels/invisible-hand/transfer-corridors/identity";
import { turboliftSymbols } from "./levels/invisible-hand/turbolifts/identity";
import { quartersSymbols } from "./levels/invisible-hand/generals-quarters/identity";
import { walkInConsoleSymbols } from "./props/invisible-hand/walk-in-console/identity";
import { handSymbols } from "./props/invisible-hand/identity";
import { palaceInteriorSymbols } from "./levels/naboo/theed-palace/interiors/identity";
import { terminalSymbols } from "./levels/naboo/theed-palace/terminal-identity";
import { palaceSymbols } from "./props/theed-palace/identity";
import { nabooArchitectureSymbols } from "./levels/naboo/theed-palace/hangar/identity";
import { nabooN1Symbols } from "./spacecraft/ships/naboo-n1-starfighter/identity";
import { royalSymbols } from "./spacecraft/ships/naboo-royal-starship/identity";
import { hallSymbols } from "./levels/naboo/theed-palace/power-core/identity";
import { walkwaySymbols } from "./levels/walkway/identity";
import { consoleSymbols } from "./props/console/identity";
import { arclightDesign, starKey } from "./spacecraft/ships/cruiser/identity";
import { symbols } from "./spacecraft/ships/cruiser/materials";
import { extraSymbols as deathStarSymbols } from "./spacecraft/stations/death-star/materials";
import { deathStarDesign } from "./spacecraft/stations/death-star/parameters";
import { extraSymbols as providenceSymbols } from "./spacecraft/ships/invisible-hand/materials";
import { providenceDesign } from "./spacecraft/ships/invisible-hand/parameters";
import { extraSymbols as laatSymbols } from "./spacecraft/ships/laat/materials";
import { laatDesign, laatProvider } from "./spacecraft/ships/laat/parameters";
import { extraSymbols as falconSymbols } from "./spacecraft/ships/millennium-falcon/materials";
import { falconDesign } from "./spacecraft/ships/millennium-falcon/parameters";
import { extraSymbols as munificentSymbols } from "./spacecraft/ships/munificent/materials";
import { munificentDesign, munificentProvider } from "./spacecraft/ships/munificent/parameters";
import { extraSymbols as imperialSymbols } from "./spacecraft/ships/star-destroyer/materials";
import { imperialDesign, imperialProvider } from "./spacecraft/ships/star-destroyer/parameters";
import { venatorDesign } from "./spacecraft/ships/venator/parameters";
import { extraSymbols as venatorSymbols } from "./spacecraft/ships/venator/materials";

/** Shared setting for the pack's designs, named subjects and component vocabulary. */
export const starWarsSetting = starKey("galaxy");
const settings = [starWarsSetting] as const;
const cruiser = starKey("Cruiser");
const gunship = starKey("Gunship");
const frigate = starKey("Frigate");
const freighter = starKey("Freighter");
const battleStation = starKey("BattleStation");
export const provider = starKey("arclightCruiser");
export const venator = starKey("venatorCruiser");
export const providence = starKey("providenceCruiser");
export const falcon = starKey("yt1300Freighter");
export const deathStarStation = starKey("deathStarStation");
/** The named flagship has its own identity within the repeatable Providence class. */
export const invisibleHand = starKey("invisible-hand");
/** A second YT-1300 instance does not acquire this named subject by sharing its design. */
export const millenniumFalcon = starKey("millennium-falcon");

/** The host binds this station's subject independently of its visual design. */
export const deathStar = starKey("death-star");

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

/** Retained edition with the Providence class and the named Invisible Hand. */
export const starWarsManifest1_2 = {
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

/** The light freighter adds a distinct output type. Cruiser searches must retain their original candidates. */
export const starWarsManifest1_3 = {
  ...starWarsManifest1_2,
  version: "1.3.0",
  symbols: [
    ...starWarsManifest1_2.symbols,
    { id: freighter, kind: "type", label: "Freighter", aliases: ["freighter"], settings },
    {
      id: falconDesign,
      kind: "design",
      label: "YT-1300 light freighter",
      aliases: ["yt-1300", "YT-1300"],
      design: { type: freighter, edition: "v1" },
      settings,
    },
    {
      id: millenniumFalcon,
      kind: "subject",
      label: "Millennium Falcon",
      aliases: ["millennium-falcon", "Millennium Falcon"],
      subject: { design: falconDesign },
      settings,
    },
    { id: falcon, kind: "provider", label: "YT-1300 freighter", outputs: [freighter], settings },
    ...falconSymbols.map((symbol) => ({ ...symbol, settings })),
  ] satisfies readonly SymbolDefinition[],
} as const;

/** The station is a separate output type. A ship request must never offer it as a substitute. */
export const starWarsManifest1_4 = {
  ...starWarsManifest1_3,
  version: "1.4.0",
  symbols: [
    ...starWarsManifest1_3.symbols,
    {
      id: battleStation,
      kind: "type",
      label: "Battle station",
      aliases: ["battle station"],
      settings,
    },
    {
      id: deathStarDesign,
      kind: "design",
      label: "Death Star battle station",
      aliases: ["death-star-station"],
      design: { type: battleStation, edition: "v1" },
      settings,
    },
    {
      id: deathStar,
      kind: "subject",
      label: "Death Star",
      aliases: ["death-star", "Death Star"],
      subject: { design: deathStarDesign },
      settings,
    },
    {
      id: deathStarStation,
      kind: "provider",
      label: "Death Star exterior",
      outputs: [battleStation],
      settings,
    },
    ...deathStarSymbols.map((symbol) => ({ ...symbol, settings })),
  ] satisfies readonly SymbolDefinition[],
} as const;

/** This edition adds the independently discoverable gunship type and the repeatable LAAT/i design. */
export const starWarsManifest1_5 = {
  ...starWarsManifest1_4,
  version: "1.5.0",
  symbols: [
    ...starWarsManifest1_4.symbols,
    { id: gunship, kind: "type", label: "Gunship", aliases: ["gunship"], settings },
    {
      id: laatDesign,
      kind: "design",
      label: "Republic Gunship LAAT/i",
      aliases: ["laat/i", "LAAT/i", "Republic Gunship LAAT/i"],
      design: { type: gunship, edition: "v1" },
      settings,
    },
    {
      id: laatProvider,
      kind: "provider",
      label: "Republic Gunship LAAT/i",
      outputs: [gunship],
      settings,
    },
    ...laatSymbols.map((symbol) => ({ ...symbol, settings })),
  ] satisfies readonly SymbolDefinition[],
} as const;

/**
 * Extend the catalog without changing the digest of an earlier installation.
 * A Munificent identifies a repeatable design, so this edition introduces no
 * named subject. The host can bind independent instances of the same class.
 */
export const starWarsManifest1_6 = {
  ...starWarsManifest1_5,
  version: "1.6.0",
  symbols: [
    ...starWarsManifest1_5.symbols,
    { id: frigate, kind: "type", label: "Frigate", aliases: ["frigate"], settings },
    {
      id: munificentDesign,
      kind: "design",
      label: "Munificent-class star frigate",
      aliases: ["munificent", "Munificent", "Munificent-class star frigate"],
      design: { type: frigate, edition: "v1" },
      settings,
    },
    {
      id: munificentProvider,
      kind: "provider",
      label: "Munificent frigate",
      outputs: [frigate],
      settings,
    },
    ...munificentSymbols.map((symbol) => ({ ...symbol, settings })),
  ] satisfies readonly SymbolDefinition[],
} as const;

/** Imperial and Venator are separate repeatable designs of the same cruiser type.
 * Keep the aliases specific because both classes are Star Destroyers.
 */
export const starWarsManifest1_7 = {
  ...starWarsManifest1_6,
  version: "1.7.0",
  symbols: [
    ...starWarsManifest1_6.symbols,
    {
      id: imperialDesign,
      kind: "design",
      label: "Imperial Star Destroyer",
      aliases: ["imperial", "imperial-star-destroyer", "Imperial Star Destroyer"],
      design: { type: cruiser, edition: "v1" },
      settings,
    },
    {
      id: imperialProvider,
      kind: "provider",
      label: "Imperial Star Destroyer",
      outputs: [cruiser],
      settings,
    },
    ...imperialSymbols.map((symbol) => ({ ...symbol, settings })),
  ] satisfies readonly SymbolDefinition[],
} as const;

/** The current setting includes reusable walkway and console operations.
 * The complete power-hall preview composes those parts with the Levels
 * passage kernel; it is not a new World-generation provider.
 */
export const starWarsManifest1_8 = {
  ...starWarsManifest1_7,
  version: "1.8.0",
  symbols: [...starWarsManifest1_7.symbols, ...walkwaySymbols, ...consoleSymbols, ...hallSymbols],
} as const;

/** Add the canonical Theed docked fleet without changing any earlier installation. */
export const starWarsManifest1_9 = {
  ...starWarsManifest1_8,
  version: "1.9.0",
  symbols: [
    ...starWarsManifest1_8.symbols,
    ...royalSymbols,
    ...nabooN1Symbols,
    ...nabooArchitectureSymbols,
  ],
} as const;

/** Furnish and assemble Theed without changing the fixtures in retained Star Wars editions. */
export const starWarsManifest1_10 = {
  ...starWarsManifest1_9,
  version: "1.10.0",
  symbols: [
    ...starWarsManifest1_9.symbols,
    ...palaceInteriorSymbols,
    ...terminalSymbols,
    {
      id: parseSymbol("star-wars:palace.resident", ""),
      kind: "value",
      label: "Theed Palace assembly audit",
      settings,
    },
    ...palaceSymbols,
  ],
} as const;

/** Independent furnishing providers and deck vocabulary in the first published kit. */
export const starWarsManifest1_11 = {
  ...starWarsManifest1_10,
  version: "1.11.0",
  symbols: [...starWarsManifest1_10.symbols, ...handSymbols, ...observationDeckSymbols],
} as const;

/** Add room, corridor and lift vocabulary without changing retained executables. */
export const starWarsManifest1_12 = {
  ...starWarsManifest1_11,
  version: "1.12.0",
  symbols: [
    ...starWarsManifest1_11.symbols,
    ...quartersSymbols,
    ...walkInConsoleSymbols,
    ...observationRouteSymbols,
    ...transferCorridorSymbols,
    ...turboliftSymbols,
  ],
} as const;

/** Main Hangar adds independent linked props and the Eta-2, while
 * the static Vulture and MTT previews contribute only vocabulary. */
export const starWarsManifest1_13 = {
  ...starWarsManifest1_12,
  version: "1.13.0",
  symbols: [
    ...starWarsManifest1_12.symbols,
    ...mainHangarSymbols,
    ...hangarDeckSymbols,
    ...mainHangarSceneSymbols,
    ...hangarEquipmentSymbols,
    ...eta2Symbols,
    ...vultureDroidSymbols,
    ...mttSymbols,
    ...droidSymbols,
  ],
} as const;

/** Forward bridge finishes and standalone instrument fittings. */
export const starWarsManifest1_14 = {
  ...starWarsManifest1_13,
  version: "1.14.0",
  symbols: [
    ...starWarsManifest1_13.symbols,
    ...bridgeShellSymbols,
    ...commandBridgeSceneSymbols,
    ...bridgeFittingSymbols,
  ],
} as const;

/** Escape gallery architecture and separately installed pressure hatches. */
export const starWarsManifest1_15 = {
  ...starWarsManifest1_14,
  version: "1.15.0",
  symbols: [
    ...starWarsManifest1_14.symbols,
    ...escapeGallerySymbols,
    ...escapePodRouteSymbols,
    ...escapePodSymbols,
  ],
} as const;

/** Express shaft and independently installed static broadside scenery. */
export const starWarsManifest1_16 = {
  ...starWarsManifest1_15,
  version: "1.16.0",
  symbols: [
    ...starWarsManifest1_15.symbols,
    ...broadsideSymbols,
    ...broadsidePropSymbols,
    ...expressTurboliftSymbols,
    ...shipLayoutSymbols,
    ...bridgeRampSymbols,
  ],
} as const;

/** Coruscant room and corridor semantics; the layouts stay independently built. */
export const starWarsManifest = {
  ...starWarsManifest1_16,
  version: "1.17.0",
  symbols: [
    ...starWarsManifest1_16.symbols,
    ...templeCorridorSymbols,
    ...jediHallSymbols,
    ...jediTowerSymbols,
    ...templeHangarSymbols,
  ],
} as const;

/** @param pin - Exact installation approved by the worker, including its manifest digest.
 * @param pack - Trusted module loaded only after the pin matches.
 * @returns The seven operations shared by editions 1.6 and 1.7, sealed to the selected edition.
 */
function operations1_6(pin: PackPin, pack: typeof Providers) {
  return [
    pack.linkArclight(pin),
    pack.linkVenator(pin),
    pack.linkProvidence(pin),
    pack.linkFalcon(pin),
    pack.linkDeathStar(pin),
    pack.linkLaat(pin),
    pack.linkMunificent(pin),
  ];
}

/** Shared executable operations for the isolated Power Core and original fleet edition. */
function operations1_8(pin: PackPin, pack: typeof Providers) {
  return [
    ...operations1_6(pin, pack),
    pack.linkImperial(pin),
    pack.linkWalkway(pin),
    pack.linkConsole(pin),
  ];
}

/** Retained fleet and control systems of the complete Naboo hangar edition. */
function operations1_9(pin: PackPin, pack: typeof Providers) {
  return [...operations1_8(pin, pack), pack.linkNabooRoyalStarship(pin), pack.linkNabooN1(pin)];
}

/** Preserve the precise provider set for saved Theed Palace recipes. */
function operations1_10(pin: PackPin, pack: typeof Providers) {
  return [...operations1_9(pin, pack), ...pack.linkPalaceProps(pin)];
}

/** Keep both exact furnishing editions linkable by their respective pins. */
function operations1_11(pin: PackPin, pack: typeof Providers) {
  return [...operations1_10(pin, pack), ...pack.linkHandProps(pin)];
}

/** Existing walk-in console recipes must reopen under their original pin. */
function operations1_12(pin: PackPin, pack: typeof Providers) {
  return [...operations1_11(pin, pack), pack.linkWalkInConsole(pin)];
}

/** Preserve the Hangar and all earlier recipes with their original pin. */
function operations1_13(pin: PackPin, pack: typeof Providers) {
  return [
    ...operations1_12(pin, pack),
    ...pack.linkHangarEquipmentProviders(pin),
    ...pack.linkDroids(pin),
    pack.linkEta2(pin),
  ];
}

/** Keep the complete command bridge and separately linked fittings under their exact pin. */
function operations1_14(pin: PackPin, pack: typeof Providers) {
  return [...operations1_13(pin, pack), ...pack.linkBridgeFittingProviders(pin)];
}

/** Keep independent escape pod fittings linked to the exact original edition. */
function operations1_15(pin: PackPin, pack: typeof Providers) {
  return [...operations1_14(pin, pack), ...pack.linkEscapePodProviders(pin)];
}

/** The current and retained broadside editions share these executable operations.
 * Temple architectural modules do not change any persistent provider recipe. */
function operations1_16(pin: PackPin, pack: typeof Providers) {
  return [...operations1_15(pin, pack), ...pack.linkBroadsideProps(pin)];
}

/** The player can read the manifest alongside unrelated settings. Load the
 * mesh code only when a worker actually links this exact artifact. */
export default {
  current: {
    manifest: starWarsManifest,
    link: async (pin) => operations1_16(pin, await import("./index")),
  },
  retained: [
    {
      manifest: starWarsManifest1_16,
      link: async (pin) => operations1_16(pin, await import("./index")),
    },
    {
      manifest: starWarsManifest1_15,
      link: async (pin) => operations1_15(pin, await import("./index")),
    },
    {
      manifest: starWarsManifest1_14,
      link: async (pin) => operations1_14(pin, await import("./index")),
    },
    {
      manifest: starWarsManifest1_13,
      link: async (pin) => operations1_13(pin, await import("./index")),
    },
    {
      manifest: starWarsManifest1_12,
      link: async (pin) => operations1_12(pin, await import("./index")),
    },
    {
      manifest: starWarsManifest1_11,
      link: async (pin) => operations1_11(pin, await import("./index")),
    },
    {
      manifest: starWarsManifest1_10,
      link: async (pin) => operations1_10(pin, await import("./index")),
    },
    {
      manifest: starWarsManifest1_9,
      link: async (pin) => operations1_9(pin, await import("./index")),
    },
    {
      manifest: starWarsManifest1_8,
      link: async (pin) => operations1_8(pin, await import("./index")),
    },
    {
      manifest: starWarsManifest1_7,
      link: async (pin) => {
        const pack = await import("./index");
        return [...operations1_6(pin, pack), pack.linkImperial(pin)];
      },
    },
    {
      manifest: starWarsManifest1_6,
      link: async (pin) => operations1_6(pin, await import("./index")),
    },
    {
      manifest: starWarsManifest1_5,
      link: async (pin) => {
        const { linkArclight, linkVenator, linkProvidence, linkFalcon, linkDeathStar, linkLaat } =
          await import("./index");
        return [
          linkArclight(pin),
          linkVenator(pin),
          linkProvidence(pin),
          linkFalcon(pin),
          linkDeathStar(pin),
          linkLaat(pin),
        ];
      },
    },
    {
      manifest: starWarsManifest1_4,
      link: async (pin) => {
        const { linkArclight, linkVenator, linkProvidence, linkFalcon, linkDeathStar } =
          await import("./index");
        return [
          linkArclight(pin),
          linkVenator(pin),
          linkProvidence(pin),
          linkFalcon(pin),
          linkDeathStar(pin),
        ];
      },
    },

    {
      manifest: starWarsManifest1_3,
      link: async (pin) => {
        const { linkArclight, linkVenator, linkProvidence, linkFalcon } = await import("./index");
        return [linkArclight(pin), linkVenator(pin), linkProvidence(pin), linkFalcon(pin)];
      },
    },
    {
      manifest: starWarsManifest1_2,
      link: async (pin) => {
        const { linkArclight, linkVenator, linkProvidence } = await import("./index");
        return [linkArclight(pin), linkVenator(pin), linkProvidence(pin)];
      },
    },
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
