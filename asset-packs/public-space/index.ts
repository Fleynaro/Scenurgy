import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import type { SymbolDefinition } from "@scenurgy/contracts";
import { symbol, substances, playSubstances } from "./workshop/controls";
import { roles, sculptureRoles, rideRoles, carouselRoles } from "./workshop/fixture";
import sandpit from "./sandpit";
import slide from "./slide";
import carousel from "./carousel";
import bumperCars, { bumperRoles, bumperSubstances } from "./bumper-cars";
import observationWheel from "./observation-wheel";
import rideEntry from "./ride-entry";
import statue from "./statue";
import fountain from "./fountain";
import memorial from "./memorial";
import pergola from "./pergola";
import clock from "./street-clock";
import swing from "./swing";
import climbingFrame from "./climbing-frame";
import sportsGoal from "./sports-goal";
import basketballHoop from "./basketball-hoop";
/** Trusted catalog, independent of scene generation, host selection and placement. */
const civic10 = [
  fountain,
  memorial,
  pergola,
  clock,
  swing,
  climbingFrame,
  sportsGoal,
  basketballHoop,
];
const civic11 = [...civic10, statue];
const civic12 = [...civic11, observationWheel, rideEntry];
const civic13 = [...civic12, carousel];
const civic14 = [...civic13, sandpit, slide];
export const fixtures = [...civic14, bumperCars];
/** @param version - A pinned descriptor inventory; existing hosts retain
 * the same eight links. @param supply - Operations in manifest order.
 * @param vocabulary - Semantic parts emitted by exactly this edition. */
function edition(version: string, supply: typeof fixtures, vocabulary: readonly string[], finishes: Readonly<Record<string, string>> = substances) {
  const manifest = {
    schemaVersion: 1,
    namespace: "public-space",
    version,
    dependencies: [],
    symbols: [
      ...supply.flatMap((f) => f.symbols),
      ...vocabulary.map(
        (label): SymbolDefinition => ({ id: symbol("part." + label), kind: "type", label }),
      ),
      ...[
        "ground",
        "datum",
        "static-only",
        ...new Set(Object.values(finishes).map((s) => "substance." + s)),
        ...Object.keys(finishes).map((s) => "finish." + s),
      ].map((label): SymbolDefinition => ({ id: symbol(label), kind: "value", label })),
    ],
  } as const;
  return {
    manifest,
    link: (pin) => supply.map((f) => f.link(pin)),
  } satisfies AssetProviderPack["current"];
}
export const publicSpace = {
  current: edition("1.5.0", fixtures, [...roles, ...sculptureRoles, ...rideRoles, ...carouselRoles, ...bumperRoles], bumperSubstances),
  retained: [
    edition("1.0.0", civic10, roles),
    edition("1.1.0", civic11, [...roles, ...sculptureRoles]),
    edition("1.2.0", civic12, [...roles, ...sculptureRoles, ...rideRoles]),
    edition("1.3.0", civic13, [...roles, ...sculptureRoles, ...rideRoles, ...carouselRoles]),
    edition("1.4.0", civic14, [...roles, ...sculptureRoles, ...rideRoles, ...carouselRoles], playSubstances),
  ],
} satisfies AssetProviderPack;
export const publicSpaceManifest = publicSpace.current.manifest;
