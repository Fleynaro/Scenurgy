import type { SiteEditionLink } from "./editions";
import { installContinuationProfile } from "./regional-continuation.edition";
import { regionalSequenceCatalog, regionalSequencePack } from "./regional-sequence-contract";

export { regionalSequenceCatalog } from "./regional-sequence-contract";

export const loadRegionalSequenceSite = () =>
  // Keep the provider cap unchanged; an unrelated village fixture pack
  // isn't required by this narrow dry-ground authoring edition.
  installContinuationProfile([regionalSequencePack], ["rural-fittings"]);

export default [
  {
    catalog: regionalSequenceCatalog,
    load: loadRegionalSequenceSite,
    companions: () =>
      import("./regional-sequence-companion").then((m) => m.readSequentialRegionCompanions),
  },
] satisfies readonly SiteEditionLink[];
