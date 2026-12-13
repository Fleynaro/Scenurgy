import type { SiteEditionLink } from "./editions";
import type { SiteProviderPack } from "@scenurgy/settlement-pack/specialists/input";
import type { FixtureEdition } from "../transport/sidewalk-fixtures/contract";

/** Narrow retained v1.1 walkway: a measured surplus shoulder can host a fixture.
 * Do not retarget this rule to a newer hard-clear-width edition or mutable Standard. */
export const sidewalkFixtureCatalog =
  "cdd5f81390c8f9f038426b07a82cf670ea4dd45ddf53ab81b04bb47ba72c80ee";

/** Version 1.2 retains the full original width; only a separately measured dry extra band is writable. */
export const sidewalkVergeCatalog =
  "e8e7b5b6e9e1166969ec11e1b146497c733bc97da028455cd587c6468a91033f";

/** Unchanged measurements with individually occupied off-walk footprints. */
export const sidewalkVergeGroupCatalog =
  "b3a21731056da669eaf897bcfa29c91734474bf1d61ab38b9d3b97f03da26ad6";

/** Same V3 receivers and limits, but with the additional independent dry utilities. */
export const sidewalkUtilityVergeCatalog =
  "386e8c1632806e9830dda7a576867581038e2d109b87ef93c891796fb02c322e";

/** Optional V3 native gate stock; all previous fixture wire and budgets remain exact. */
export const sidewalkFenceCatalog =
  "15907b8f5633942baeed91ad0c5807f8af641e4795938ab6aca57c21adc95ba9";

/** Optional V4 hard local style; no change to the historical palettes or writer. */
export const sidewalkStyledVergeCatalog =
  "c3044e50293ac9751522345d363c978b285b4f67ee7a10e3e91955e35169dcf3";

/** @param verge - Select true measured-width walks, never a mutable default. */
export function installSidewalkFixtureEdition(verge = false) {
  return pinnedSidewalk(verge ? 2 : 1);
}

/** @returns Exact dormant edition, not an active generation default. */
export const installSidewalkVergeGroupEdition = () => pinnedSidewalk(3);

/** @returns Optional exact V3 composition. No default writer or stock changes. */
export const installSidewalkUtilityVergeEdition = () =>
  pinnedSidewalk(3, [["utility-fixtures", "1.0.0"]]);

/** @returns The same V3 stance contract with independent native fence openings. */
export async function installSidewalkFenceEdition() {
  const { gatedFenceSiteStock } = await import("@scenurgy/streetscape-pack/site-gate");
  return pinnedSidewalk(3, [], [gatedFenceSiteStock]);
}

export async function installSidewalkStyledVergeEdition() {
  const { gatedFenceSiteStock } = await import("@scenurgy/streetscape-pack/site-gate");
  return pinnedSidewalk(4, [], [gatedFenceSiteStock]);
}

async function pinnedSidewalk(
  edition: FixtureEdition,
  additional: readonly (readonly [namespace: string, version: string])[] = [],
  packs: readonly SiteProviderPack[] = [],
) {
  const [{ installPinnedSiteProviders }, fixtures] = await Promise.all([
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
      ["urbanrims", edition > 1 ? "1.2.0" : "1.1.0"],
      ...additional,
    ],
    [
      edition === 4
        ? fixtures.sidewalkStyledVergeGroupPack
        : edition === 3
          ? fixtures.sidewalkVergeGroupPack
          : edition === 2
            ? fixtures.sidewalkVergePack
            : fixtures.sidewalkFixturePack,
      ...packs,
    ],
  );
}

const companions = () =>
  import("../transport/sidewalk-fixtures/continue").then((m) => m.readSidewalkCompanions);

const sidewalkEditions = [
  { catalog: sidewalkFixtureCatalog, load: installSidewalkFixtureEdition, companions, fixture: 1 },
  {
    catalog: sidewalkVergeCatalog,
    load: () => installSidewalkFixtureEdition(true),
    companions,
    fixture: 2,
  },
  {
    catalog: sidewalkVergeGroupCatalog,
    load: installSidewalkVergeGroupEdition,
    companions,
    fixture: 3,
  },
  {
    catalog: sidewalkUtilityVergeCatalog,
    load: installSidewalkUtilityVergeEdition,
    companions,
    fixture: 3,
  },
  { catalog: sidewalkFenceCatalog, load: installSidewalkFenceEdition, companions, fixture: 3 },
  {
    catalog: sidewalkStyledVergeCatalog,
    load: installSidewalkStyledVergeEdition,
    companions,
    fixture: 4,
  },
] satisfies readonly (SiteEditionLink & { readonly fixture: FixtureEdition })[];

/** Only exact checked-in editions bind this reviewed capability. Neither an
 * arbitrary catalog with similar types nor a newer active stock set can use it. */
export const sidewalkFixtureCatalogs = Object.freeze(
  sidewalkEditions.map(({ catalog }) => catalog),
);

export function sidewalkFixtureEdition(catalog: string): FixtureEdition | undefined {
  return sidewalkEditions.find((row) => row.catalog === catalog)?.fixture;
}

export default sidewalkEditions;
