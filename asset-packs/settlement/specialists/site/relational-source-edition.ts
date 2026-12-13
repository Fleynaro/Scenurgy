import { freezeData, type Catalog } from "@scenurgy/contracts";
import type { SiteProviderPack } from "./installation";

/** Exact optional genesis proof reader. Other packs freely add ordinary typed rules;
 * the writer never interprets downloaded code or turns an input flag into proof authority. */
export const relationalSourceSitePack = freezeData({
  namespace: "relational-source",
  version: "1.0.0",
  symbols: [],
  recipes: [],
} as const satisfies SiteProviderPack);

/** An independently pinned reader for directly counted role inventories. */
export const countedRelationalSourceSitePack = freezeData({
  ...relationalSourceSitePack,
  version: "1.1.0",
} as const satisfies SiteProviderPack);

/** Direct genesis only. A qualified room uses its original typed socket
 * and native bearing instead of the legacy lattice-distance surrogate. */
export const fittedContactSourceSitePack = freezeData({
  ...relationalSourceSitePack,
  version: "1.2.0",
} as const satisfies SiteProviderPack);

const versionOf = (catalog: Catalog) =>
  catalog.packPin(relationalSourceSitePack.namespace)?.version;
const countedVersion = (version: string | undefined) =>
  version?.startsWith(countedRelationalSourceSitePack.version + "-") === true;

/** @param catalog - A Site installation whose loader reserves this marker.
 * @returns Whether the source can replay a direct counted membership roster. */
export const supportsCountedRelationalSiteSource = (catalog: Catalog) =>
  countedVersion(versionOf(catalog));

/** @param catalog - Installation from the reserved loader.
 * @returns Whether it authorizes the original typed fitted-contact proof. */
export const supportsFittedContactSource = (catalog: Catalog) =>
  versionOf(catalog)?.startsWith(fittedContactSourceSitePack.version + "-") === true;

/** @param catalog - A Site installation whose loader reserves this marker.
 * @returns Whether this installation retains and re-verifies an exact agenda selection. */
export function supportsRelationalSiteSource(catalog: Catalog) {
  const version = versionOf(catalog);
  return (
    version?.startsWith(relationalSourceSitePack.version + "-") === true ||
    countedVersion(version) ||
    supportsFittedContactSource(catalog)
  );
}
