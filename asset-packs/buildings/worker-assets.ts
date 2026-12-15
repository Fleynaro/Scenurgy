import { facadeTypes as industrialWalls } from "./industrial/facade";
import { interiorTypes as industrialRooms } from "./industrial/interior";
import { roofTypes as industrialRoofs } from "./industrial/roof";
import { serviceTypes } from "./industrial/services";
import { accessTypes } from "./industrial/access";
import { facadeTypes as commercialFronts } from "./commercial/facade";
import { roofTypes as commercialRoofs } from "./commercial/roof";
import { interiorTypes as commercialRooms } from "./commercial/interior";
import { linkTypes } from "./commercial/links";
import { wingTypes as commercialUses } from "./commercial/survey";
import { facadeTypes as apartmentWalls } from "./apartments/facade";
import { interiorTypes as apartmentInterior } from "./apartments/interior";
import { annexTypes as apartmentWings } from "./apartments/annex";
import { crownTypes } from "./apartments/crown";
import { frontageTypes } from "./houses/frontage";
import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import type { PackPin, SymbolDefinition } from "@scenurgy/contracts";
import { finishes } from "./houses/draft";
import { houses, legacyHouses } from "./houses/symbols";
import { wingTypes } from "./houses/annex";
import { terraceTypes } from "./houses/terraces";
import { roofTypes } from "./houses/roof";
import { facadeTypes } from "./houses/facade";
import { interiorTypes } from "./houses/interior";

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
/** @param symbols - Catalog names belonging to this edition.
 * @param version - Immutable version inside that namespace.
 * @param extended - Whether this edition includes the second set of frontage parts.
 * @returns Stable, ordered symbols. Retained manifests must still hash to their original pins. */
function manifest(symbols: typeof houses, version: string, extended: boolean) {
  const { namespace, key, paint, provider } = symbols;
  const types = (label: string): SymbolDefinition => ({ id: key(label), label, kind: "type" });
  return {
    schemaVersion: 1,
    namespace,
    version,
    dependencies: [],
    symbols: [
      {
        id: key("House"),
        label: "Residential house",
        kind: "type",
        aliases: ["house", "dwelling"],
      },
      {
        id: provider,
        label: "Residential house builder",
        kind: "provider",
        outputs: [key("House")],
      },
      ...Array.from(vocabulary, types),
      ...values.map((label): SymbolDefinition => ({ id: key(label), label, kind: "value" })),
      ...finishes.map(
        (role): SymbolDefinition => ({ id: paint(role), label: "House " + role, kind: "value" }),
      ),
      ...(extended ? frontageTypes.map(types) : []),
    ] satisfies readonly SymbolDefinition[],
  } as const;
}
export const legacyBuildingsManifest1_0 = manifest(houses, "1.0.0", true);
export const legacyHousesManifest1_0 = manifest(legacyHouses, "1.0.0", false);
export const legacyHousesManifest1_1 = manifest(legacyHouses, "1.1.0", true);

// Keep the original JSON unchanged for old saves. New families extend the current
// symbol inventory once, sharing the existing physical materials and building parts.
const shared = new Set(legacyBuildingsManifest1_0.symbols.map((s) => s.id));
const additions = new Set([
  "ResidentialSection",
  "Storey",
  "FloorSlab",
  // The current apartment facade shares shop lettering with commercial
  // frontages. These symbols first appeared in 1.2, in commercial order.
  // Reusing them in 1.1 would mutate both historical manifests.
  ...apartmentWalls.filter((type) => type !== "Sign" && type !== "SignLetter"),
  ...apartmentInterior,
  ...apartmentWings,
  ...crownTypes,
]);
const { key } = houses;
export const legacyBuildingsManifest1_1: typeof legacyBuildingsManifest1_0 = {
  ...legacyBuildingsManifest1_0,
  version: "1.1.0",
  symbols: [
    ...legacyBuildingsManifest1_0.symbols,
    {
      id: key("ApartmentBuilding"),
      kind: "type",
      label: "Apartment building",
      aliases: ["apartments", "apartment block"],
    },
    {
      id: key("apartments"),
      kind: "provider",
      label: "Apartment building builder",
      outputs: [key("ApartmentBuilding")],
    },
    { id: key("concrete"), kind: "value", label: "Concrete" },
    ...Array.from(additions)
      .filter((label) => !shared.has(key(label)))
      .map((label): SymbolDefinition => ({ id: key(label), kind: "type", label })),
  ],
};

// Retained editions are exact inventories. Add shared construction types
// only once even when a roof and a stair both contain the same handrail.
const housingSymbols = new Set(legacyBuildingsManifest1_1.symbols.map((s) => s.id));
const publicTypes = new Set([
  ...Object.values(commercialUses).filter((label) => label !== commercialUses.sports),
  "CommercialWing",
  "TerraceFascia",
  ...linkTypes,
  ...commercialFronts,
  ...commercialRooms,
  ...commercialRoofs,
]);
export const legacyBuildingsManifest1_2: typeof legacyBuildingsManifest1_1 = {
  ...legacyBuildingsManifest1_1,
  version: "1.2.0",
  symbols: [
    ...legacyBuildingsManifest1_1.symbols,
    {
      id: key("CommercialBuilding"),
      kind: "type",
      label: "Commercial and public building",
      aliases: ["commercial building", "public building"],
    },
    {
      id: key("commercial"),
      kind: "provider",
      label: "Commercial and public building builder",
      outputs: [key("CommercialBuilding")],
    },
    ...Array.from(publicTypes)
      .filter((label) => !housingSymbols.has(key(label)))
      .map((label): SymbolDefinition => ({ id: key(label), kind: "type", label })),
  ],
};

// Append, never reorder, previously published symbols. An industrial handrail
// has the same semantics as one on an apartment stair irrespective of paint.
const installed = new Set(legacyBuildingsManifest1_2.symbols.map((s) => s.id));
const industrialTypes = new Set([
  "IndustrialHall",
  ...industrialWalls,
  ...industrialRooms,
  ...industrialRoofs,
  ...serviceTypes,
  ...accessTypes,
]);
export const legacyBuildingsManifest1_3: typeof legacyBuildingsManifest1_0 = {
  ...legacyBuildingsManifest1_2,
  version: "1.3.0",
  symbols: [
    ...legacyBuildingsManifest1_2.symbols,
    {
      id: key("IndustrialBuilding"),
      kind: "type",
      label: "Industrial and technical building",
      aliases: ["factory", "warehouse", "industrial hall", "hangar", "depot"],
    },
    {
      id: key("industrial"),
      kind: "provider",
      label: "Industrial building builder",
      outputs: [key("IndustrialBuilding")],
    },
    ...Array.from(industrialTypes)
      .filter((label) => !installed.has(key(label)))
      .map((label): SymbolDefinition => ({ id: key(label), kind: "type", label })),
  ],
};

// Both new assemblies use the existing commercial operation. Only their
// dedicated vocabulary is new: keep the original industrial digest linkable.
const industrialSymbols = new Set(legacyBuildingsManifest1_3.symbols.map((s) => s.id));
const neighbourhoodTypes = new Set([
  // The single-level commercial passage has its own addressable kit.
  "MarketBank",
  "MarketFloor",
  "MarketBorder",
  "MarketStall",
  "MarketCounter",
  "StallFrame",
  "StallScreen",
  "StallCase",
  "CounterTop",
  "MarketAwning",
  "AwningHem",
  "BookLot",
  "PotteryLot",
  "ProduceCrate",
  "PottedHerbs",
  "DisplayBand",
  "ProduceLot",
  "MarketRoofLight",
  "MarketCanopy",
  "RidgeCap",
  "RoofSeam",
  "MarketTie",
  "MarketColumn",
  "PostPlinth",
  "KneeBrace",
  "MarketRafter",
  "MarketStrut",
  "TrussWeb",
  // The new commercial programmes belong to the current inventory only.
  commercialUses.sports,
  "CourtSlab",
  "AthleticCladding",
  "VaultEnd",
  "Clerestory",
  "CourtRib",
  "Clubhouse",
  "CourtMarking",
  "BasketballHoop",
  "Backboard",
  "ExerciseHall",
  "GymFacade",
  "CourtRoof",
  "RunMarker",
  "ClubCrest",
]);
export const buildingsManifest: typeof legacyBuildingsManifest1_0 = {
  ...legacyBuildingsManifest1_3,
  version: "1.4.0",
  symbols: [
    ...legacyBuildingsManifest1_3.symbols,
    ...Array.from(neighbourhoodTypes)
      .filter((label) => !industrialSymbols.has(key(label)))
      .map((label): SymbolDefinition => ({ id: key(label), kind: "type", label })),
  ],
};

/** @param pin - Exact digest verified by the worker. @returns The original operation. */
const link = async (pin: PackPin) => [(await import("./houses")).linkHouse(pin)];
/** @param pin - Verified catalog. @returns Both operations present since edition 1.1. */
const housing = async (pin: PackPin) => [
  ...(await link(pin)),
  (await import("./apartments")).linkApartment(pin),
];
/** @param pin - Exact catalog carrying both housing and public buildings. */
const civic = async (pin: PackPin) => [
  ...(await housing(pin)),
  (await import("./commercial")).linkCommercial(pin),
];
/** @param pin - Both editions since 1.3 include all four operations. */
const industry = async (pin: PackPin) => [
  ...(await civic(pin)),
  (await import("./industrial")).linkIndustrial(pin),
];
export default {
  current: { manifest: buildingsManifest, link: industry },
  retained: [
    { manifest: legacyBuildingsManifest1_3, link: industry },
    { manifest: legacyBuildingsManifest1_2, link: civic },
    { manifest: legacyBuildingsManifest1_1, link: housing },
    { manifest: legacyBuildingsManifest1_0, link },
    { manifest: legacyHousesManifest1_1, link },
    { manifest: legacyHousesManifest1_0, link },
  ],
} satisfies AssetProviderPack;
