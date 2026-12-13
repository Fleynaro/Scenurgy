import { freezeData, parseSymbol } from "@scenurgy/contracts";
import type { SiteInstallation, SiteProviderPack } from "@scenurgy/settlement-pack/specialists";

const namespace = "regionbearing";
const version = "1.0.0";

/** An archived road of this edition cannot be opened as a level dry Soil
 * approach. The receiver is above a retained, continuously measured slope. */
export const regionalEmbeddedEdition = "site:held-embedded-frontage/v1";
export const raisedPavementSide = parseSymbol(namespace + ":RaisedPavementSide", "");

/** Installation declares which receiver can interpret the explicit bearing
 * profile. No default authoring, visibility, or Earthworks authority. */
export const regionalEmbeddedBearingSitePack: SiteProviderPack = freezeData({
  namespace,
  version,
  recipes: [],
  symbols: [
    {
      id: raisedPavementSide,
      kind: "value",
      label: "Above-grade retained pavement side without an external access claim",
    },
  ],
});

export const hasEmbeddedBearing = (kit: SiteInstallation) =>
  kit.metadata.packPin(namespace)?.version.startsWith(version + "-") === true;
