import { linkAssetProvider } from "@scenurgy/asset-sdk";
import type { InstalledProvider } from "@scenurgy/asset-sdk";
import type { PackPin, SymbolDefinition } from "@scenurgy/contracts";
import { atlasKey, kestrelArtifacts, kestrelDesign } from "./courier/design";
import {
  AtlasCourierProvider,
  decodeKestrelParameters,
  decodeKestrelRecipe,
} from "./courier/provider";
import type { KestrelArtifactSource } from "./courier/provider";

/** Immutable setting identity used by scoped catalog selection. */
export const atlasSetting = atlasKey("atlas");
const eligibility = [atlasSetting] as const;

/** Public original setting metadata, with exact design and subject identities. */
export const atlasManifest = {
  schemaVersion: 1,
  namespace: "atlas",
  version: "1.0.0",
  dependencies: [],
  symbols: [
    { id: atlasSetting, kind: "setting", label: "Atlas" },
    {
      id: atlasKey("Courier"),
      kind: "type",
      label: "Atlas courier",
      aliases: ["courier"],
      settings: eligibility,
    },
    {
      id: kestrelDesign,
      kind: "design",
      label: "Kestrel class",
      aliases: ["kestrel"],
      settings: eligibility,
      design: {
        type: atlasKey("Courier"),
        edition: "v1",
        artifactDigest: kestrelArtifacts[0].digest,
      },
    },
    {
      id: atlasKey("kestrel-one"),
      kind: "subject",
      label: "Kestrel One",
      settings: eligibility,
      subject: { design: kestrelDesign },
    },
    {
      id: atlasKey("courierModel"),
      kind: "provider",
      label: "Pinned Atlas courier",
      settings: eligibility,
      outputs: [atlasKey("Courier")],
    },
    ...[
      "Hull",
      "Canopy",
      "CargoPod",
      "Drive",
      "Emitter",
      "LandingFoot",
      "DockingCollar",
      "DorsalFairing",
    ].map(
      (label): SymbolDefinition => ({
        id: atlasKey(label),
        kind: "type",
        label,
        settings: eligibility,
      }),
    ),
    ...[
      "enamel",
      "glass",
      "cargo",
      "alloy",
      "emitter",
      "surveyEnamel",
      "rescueEnamel",
      "ochreCargo",
      "arcticCargo",
      "landingSupport",
      "staticDocking",
    ].map(
      (label): SymbolDefinition => ({
        id: atlasKey(label),
        kind: "value",
        label,
        settings: eligibility,
      }),
    ),
  ] satisfies readonly SymbolDefinition[],
} as const;

/**
 * @param pin - Exact verified original Atlas package manifest.
 * @param source - Trusted per-level content resolver.
 * @returns Registered Courier operation that checks its approved shapes.
 */
export function linkAtlasCourier(pin: PackPin, source: KestrelArtifactSource): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: atlasKey("courierModel"),
    params: decodeKestrelParameters,
    prepared: decodeKestrelRecipe,
    create: () => new AtlasCourierProvider(pin.digest, source),
  });
}

export { atlasKey, kestrelDesign, kestrelArtifacts };
export { bundledKestrelSource } from "./courier/bundled-source";
export type { KestrelLivery } from "./courier/design";
export type { KestrelArtifactSource, KestrelParameters, KestrelRecipe } from "./courier/provider";
