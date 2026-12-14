import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import type { SymbolDefinition } from "@scenurgy/contracts";
import { starWarsManifest, starWarsSetting } from "../../../worker-assets";
import { starKey } from "../../../spacecraft/ships/cruiser/identity";
import { finishes } from "../../../spacecraft/ships/venator/materials";
import {
  linkVenatorRefit,
  refitSymbols,
  venatorRefitDesign,
  venatorRefitProvider,
  type VenatorRefitParameters,
} from "../../../spacecraft/ships/venator/refit";

const setting = [starWarsSetting] as const;
const inspectionManifest = {
  ...starWarsManifest,
  // Models prepares and verifies the refit shell in isolation, then mounts
  // the rendered siblings. A World installation must never publish the
  // aperture-only shell as an occupied, signed flight deck.
  version: "1.17.0",
  symbols: [
    ...starWarsManifest.symbols,
    {
      id: venatorRefitDesign,
      kind: "design",
      label: "Venator class refit",
      design: { type: starKey("Cruiser"), edition: "v2" },
      settings: setting,
    },
    {
      id: venatorRefitProvider,
      kind: "provider",
      label: "Venator refit shell",
      outputs: [starKey("Cruiser")],
      settings: setting,
    },
    ...refitSymbols.map((symbol) => ({ ...symbol, settings: setting })),
  ] satisfies readonly SymbolDefinition[],
} as const;

/** Run the checked hull operation separately from architectural composition. */
export function buildVenatorInspectionHull(
  lod: 0 | 1 | 2,
  parameters: VenatorRefitParameters,
  seed: number,
) {
  const extent = parameters.length;
  return buildGalleryProvider(
    inspectionManifest,
    linkVenatorRefit,
    { ...parameters },
    lod,
    seed,
    {
      ...finishes(parameters.engineGlow, parameters.panelDensity),
      // The refit uses blue accents on the side bank and shoulder. Keep
      // both the aperture guides and the signed v1 finish table untouched.
      [starKey("vnt-signal")]: { rgb: 0x1f98f5, roughness: 0.29, emission: 1.75 },
      [starKey("vnt-window")]: { rgb: 0x23cabc, roughness: 0.35, emission: 1.4 },
    },
    { min: [-extent, -extent, -extent], max: [extent, extent, extent] },
  );
}
