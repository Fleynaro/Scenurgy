import type { SiteEditionLink } from "./editions";

/** Narrow retained v1.1 walkway: a measured surplus shoulder can host a fixture.
 * Do not retarget this rule to a newer hard-clear-width edition or mutable Standard. */
export const sidewalkFixtureCatalog =
  "cdd5f81390c8f9f038426b07a82cf670ea4dd45ddf53ab81b04bb47ba72c80ee";

/** Version 1.2 retains the full original width; only a separately measured dry extra band is writable. */
export const sidewalkVergeCatalog =
  "e8e7b5b6e9e1166969ec11e1b146497c733bc97da028455cd587c6468a91033f";

/** @param verge - Select true measured-width walks, never a mutable default. @returns Exact linked stock. */
export async function installSidewalkFixtureEdition(verge = false) {
  const [{ installPinnedSiteProviders }, { sidewalkFixturePack, sidewalkVergePack }] =
    await Promise.all([
      import("../site-installation"),
      import("../transport/sidewalk-fixtures/contract"),
    ]);
  return installPinnedSiteProviders(
    [
      ["blockstreet", "1.0.0"],
      ["built", "1.0.0"],
      ["civic-fixtures", "1.0.0"],
      ["district", "1.0.0"],
      ["feeder", "1.0.0"],
      ["feederbranches", "1.0.0"],
      ["habitat", "1.8.0"],
      ["move", "1.0.0"],
      ["parcelinfill", "1.0.0"],
      ["regional", "1.0.0"],
      ["street-fixtures", "1.1.0"],
      ["streetfronts", "1.0.0"],
      ["streetjunctions", "1.0.0"],
      ["streetlanes", "1.0.0"],
      ["streetribbons", "1.0.0"],
      ["streetsections", "1.0.0"],
      ["urbanblocks", "1.0.0"],
      ["urbanpairs", "1.0.0"],
      ["urbanrims", verge ? "1.2.0" : "1.1.0"],
    ],
    [verge ? sidewalkVergePack : sidewalkFixturePack],
  );
}

const companions = () =>
  import("../transport/sidewalk-fixtures/continue").then((m) => m.readSidewalkCompanions);

export default [
  { catalog: sidewalkFixtureCatalog, load: installSidewalkFixtureEdition, companions },
  { catalog: sidewalkVergeCatalog, load: () => installSidewalkFixtureEdition(true), companions },
] satisfies readonly SiteEditionLink[];
