import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import type { PackPin, SymbolDefinition } from "@scenurgy/contracts";
import { finishes } from "@scenurgy/buildings-pack/houses/draft";
import { key, paint } from "./architecture";
import { khrushchyovka, linkKhrushchyovka } from "./khrushchyovka";
export * from "./khrushchyovka";
import { brezhnevka, linkBrezhnevka } from "./brezhnevka";
export * from "./brezhnevka";
import { stalinka, linkStalinka } from "./stalinka";
export * from "./stalinka";
import { izba, linkIzba } from "./izba";
export * from "./izba";
import { garages, linkGarages } from "./garages";
export * from "./garages";

import { historic, linkHistoric } from "./historic";
export * from "./historic";
import { church, linkChurch } from "./church";
export * from "./church";
import { saintBasil, linkSaintBasil } from "./saint-basil";
export * from "./saint-basil";

import { shoppingCentre, linkShoppingCentre } from "./shopping-centre";
export * from "./shopping-centre";

import { tvTower, linkTvTower } from "./tv-tower";
export * from "./tv-tower";

import { theatre, linkTheatre } from "./theatre";
export * from "./theatre";

import { civic, linkCivic } from "./civic-commercial";
export * from "./civic-commercial";
import { skyscrapers, linkSkyscrapers } from "./skyscrapers";
export * from "./skyscrapers";

import { linkVaz2105, vazSymbols } from "./automobiles/vaz-2105";
export * from "./automobiles/vaz-2105";
import { linkVaz2108, samaraSymbols } from "./automobiles/vaz-2108";
export * from "./automobiles/vaz-2108";
import { linkVaz2110, tenSymbols } from "./automobiles/vaz-2110";
export * from "./automobiles/vaz-2110";
import { linkVaz2114, samaraIISymbols } from "./automobiles/vaz-2114";
export * from "./automobiles/vaz-2114";
import { linkVaz2105Survey, surveySymbols } from "./automobiles/vaz-2105-survey";
import { linkLadaNiva, nivaSymbols } from "./automobiles/lada-niva";
import { linkZil, zilSymbols } from "./automobiles/zil";
export * from "./automobiles/zil";
export * from "./automobiles/vaz-2105-survey";
export * from "./automobiles/lada-niva";

const families = [
  khrushchyovka,
  brezhnevka,
  stalinka,
  izba,
  garages,
  historic,
  church,
  saintBasil,
  shoppingCentre,
  tvTower,
  theatre,
  civic,
  skyscrapers,
];
const types = new Set(families.flatMap((f) => f.parts));
const values = [
  "levelSite",
  "fixedArchitecture",
  "wood",
  "metal",
  "glass",
  "stone",
  "concrete",
  "brick",
  "plaster",
  "ceramic",
  "diffuser",
  "weatheredStock",
];
/** Explicit catalog for hosts installing these operations. Models discovers
 * gallery.ts separately; no planner or World registration is implied. */
export const legacyRussiaManifest1_0 = {
  schemaVersion: 1,
  namespace: "russia",
  version: "1.0.0",
  dependencies: [],
  symbols: [
    ...vazSymbols,
    ...samaraSymbols,
    ...tenSymbols,
    ...samaraIISymbols,
    ...surveySymbols,
    ...nivaSymbols,
    ...zilSymbols,
    ...families.flatMap(({ type, id, label }): SymbolDefinition[] => [
      { id: key(type), kind: "type", label },
      { id: key(id), kind: "provider", label: label + " builder", outputs: [key(type)] },
    ]),
    ...Array.from(types, (label): SymbolDefinition => ({ id: key(label), kind: "type", label })),
    ...values.map((label): SymbolDefinition => ({ id: key(label), kind: "value", label })),
    ...finishes.map(
      (role): SymbolDefinition => ({
        id: paint(role),
        kind: "value",
        label: "Residential " + role,
      }),
    ),
  ],
} as const;
// Keep the exterior edition byte-for-byte available for saved catalog pins.
const additions = [
  "Apartment",
  "Stairwell",
  "OfficeSuite",
  "Partition",
  "Skirting",
  "GroundFloorGrocery",
  "ShopDoor",
  "ShopWindow",
  "ShopJoinery",
  "ShopSill",
  "ShopSign",
  "SignLetter",
  "ShopHandrail",
  "ShopHandrailPost",
  "ServiceCabinet",
  "DripCap",
  "DrainInlet",
];
export const russiaManifest = {
  ...legacyRussiaManifest1_0,
  version: "1.1.0",
  symbols: [
    ...legacyRussiaManifest1_0.symbols,
    ...additions
      .filter((label) => !types.has(label))
      .map((label): SymbolDefinition => ({ id: key(label), kind: "type", label })),
    { id: key("entry"), kind: "value", label: "Clear building entrance" } as const,
  ],
} as const;

/** @param pin - Verified housing or vehicle catalog. @returns The same operations in both editions. */
const link = (pin: PackPin) => [
  linkKhrushchyovka(pin),
  linkBrezhnevka(pin),
  linkStalinka(pin),
  linkIzba(pin),
  linkGarages(pin),
  linkHistoric(pin),
  linkChurch(pin),
  linkSaintBasil(pin),
  linkShoppingCentre(pin),
  linkTvTower(pin),
  linkTheatre(pin),
  linkCivic(pin),
  linkSkyscrapers(pin),
  linkVaz2105(pin),
  linkVaz2108(pin),
  linkVaz2110(pin),
  linkVaz2114(pin),
  linkVaz2105Survey(pin),
  linkLadaNiva(pin),
  linkZil(pin),
];
export const russiaPack = {
  current: { manifest: russiaManifest, link },
  retained: [{ manifest: legacyRussiaManifest1_0, link }],
} satisfies AssetProviderPack;
