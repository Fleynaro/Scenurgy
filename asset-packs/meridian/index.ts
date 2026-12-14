import { linkAssetProvider } from "@scenurgy/asset-sdk";
import type { InstalledProvider } from "@scenurgy/asset-sdk";
import type { PackPin, SymbolDefinition } from "@scenurgy/contracts";
import { meridianKey, tidemarkArtifacts, tidemarkDesign } from "./courier/design";
import { TidemarkProvider, decodeTidemark, decodeTidemarkRecipe } from "./courier/provider";
import type { TidemarkSource } from "./courier/provider";

/** Only the authenticated host selects an active setting. */
export const meridianSetting = meridianKey("meridian");
const settings = [meridianSetting] as const;
/** Independent setting with its own courier alias, fixed edition and continuity subject. */
export const meridianManifest = {
  schemaVersion: 1,
  namespace: "meridian",
  version: "1.0.0",
  dependencies: [],
  symbols: [
    { id: meridianSetting, kind: "setting", label: "Meridian" },
    {
      id: meridianKey("Courier"),
      kind: "type",
      label: "Meridian postal courier",
      aliases: ["courier"],
      settings,
    },
    {
      id: tidemarkDesign,
      kind: "design",
      label: "Tidemark class",
      aliases: ["tidemark"],
      settings,
      design: {
        type: meridianKey("Courier"),
        edition: "v1",
        artifactDigest: tidemarkArtifacts[0].digest,
      },
    },
    {
      id: meridianKey("tidemark-one"),
      kind: "subject",
      label: "Tidemark One",
      settings,
      subject: { design: tidemarkDesign },
    },
    {
      id: meridianKey("courierModel"),
      kind: "provider",
      label: "Pinned Meridian courier",
      settings,
      outputs: [meridianKey("Courier")],
    },
    ...["BridgeDeck", "FloatRunner", "Wheelhouse", "MailCompartment"].map(
      (label): SymbolDefinition => ({ id: meridianKey(label), kind: "type", label, settings }),
    ),
    ...["lacquer", "alloy", "sealedGlass", "postal", "harbor", "landingSupport"].map(
      (label): SymbolDefinition => ({ id: meridianKey(label), kind: "value", label, settings }),
    ),
  ] satisfies readonly SymbolDefinition[],
} as const;

/** @param pin - Exact host-verified manifest. @param source - Resolves the selected immutable GLB. @returns A trusted factory, never evaluated during discovery. */
export function linkMeridianCourier(pin: PackPin, source: TidemarkSource): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: meridianKey("courierModel"),
    params: decodeTidemark,
    prepared: decodeTidemarkRecipe,
    create: () => new TidemarkProvider(pin.digest, source),
  });
}
export { meridianKey, tidemarkArtifacts, tidemarkDesign };
export type { TidemarkSource };
export { bundledTidemarkSource } from "./courier/bundled-source";
