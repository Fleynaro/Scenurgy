import { installation } from "./installed-packs";
import { linkSiteEditions, type SiteEditionLink } from "./site/editions";
import {
  districtCaveCatalog,
  layeredCatalog,
  roadPageCatalog,
  routeCatalog,
} from "./site/settlement.edition";

import { densePageAuthorCatalog, mixedFrontageCatalog } from "./site/dense-page.edition";
import { walkNetworkCatalog } from "./site/walk-network.edition";

export { districtCaveCatalog, layeredCatalog, roadPageCatalog, routeCatalog, walkNetworkCatalog };
import type {
  SiteInstallation,
  SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists/input";

/** Build-time registration points. One package can distribute several independently
 * pinned contracts. Archive, Director and prompt data never reach these module paths. */
type Contribution = SiteProviderPack | readonly SiteProviderPack[];
const modules = Object.values(
  import.meta.glob<Contribution>("../../../asset-packs/*/site-stock.ts", { import: "default" }),
);
// A replaced provider can remain a trusted reader without sharing an active
// namespace with its successor or becoming available for fresh discovery.
const retiredModules = Object.values(
  import.meta.glob<Contribution>("../../../asset-packs/*/retained-site-stock.ts", {
    import: "default",
  }),
);
let stock: Promise<readonly SiteProviderPack[]> | undefined;
const suppliers = () =>
  (stock ??= Promise.all(modules.map((load) => load())).then((items) => items.flat()));

type ExactSuppliers = ReadonlyMap<string, ReadonlyMap<string, SiteProviderPack | null>>;
let exactStock: Promise<ExactSuppliers> | undefined;

/** Resolve only exact compiled supplier addresses. Never rank installed versions.
 * A collision at one address must not bind either competing implementation. */
function availableSiteVersions(): Promise<ExactSuppliers> {
  return (exactStock ??= Promise.all([
    suppliers(),
    Promise.all(retiredModules.map((load) => load())),
  ]).then(([active, archived]) => {
    const index = new Map<string, Map<string, SiteProviderPack | null>>();
    for (const pack of new Set([...active, ...archived.flat()])) {
      let releases = index.get(pack.namespace);
      if (!releases)
        index.set(pack.namespace, (releases = new Map<string, SiteProviderPack | null>()));
      releases.set(pack.version, releases.has(pack.version) ? null : pack);
    }
    return index;
  }));
}

let current: Promise<SiteInstallation> | undefined;
/** @returns The completely linked, verified edition for this deployment. */
export function bundledSite(): Promise<SiteInstallation> {
  return (current ??= (async () => {
    const { installedSite, installSiteProviders, siteContext } = await import(
      "@scenurgy/settlement-pack/specialists/input"
    );
    const [packs, programs] = await Promise.all([
      suppliers(),
      installation.semantics(siteContext.setting),
    ]);
    return packs.length || programs.length
      ? installSiteProviders(packs, programs)
      : installedSite();
  })());
}

/** @param pins - Checked-in exact namespace and provider-version pairs.
 * @param extra - Only this opt-in edition's compiled additions.
 * @returns A reproducible provider set from current and retained implementations.
 * The outer edition linker still validates the entire catalog digest. */
export async function installPinnedSiteProviders(
  pins: readonly (readonly [namespace: string, version: string])[],
  extra: readonly SiteProviderPack[] = [],
) {
  const [known, { installSiteProviders }] = await Promise.all([
    availableSiteVersions(),
    import("@scenurgy/settlement-pack/specialists/input"),
  ]);
  const packs = pins.map(([namespace, version]) => {
    const supplier = known.get(namespace)?.get(version);
    if (!supplier) throw Error("Unlinked exact Site supplier: " + namespace);
    return supplier;
  });
  return installSiteProviders([...packs, ...extra]);
}

/** @returns The exact built-in installation before independent site packs were linked.
 * A historical command or save must not acquire different suppliers or rule programs. */
export async function stockSite(): Promise<SiteInstallation> {
  return (await import("@scenurgy/settlement-pack/specialists/input")).installedSite();
}

// Exact release versions inherited by the retained roster when its entry
// does not supply an override. These are frozen historical addresses, not
// the first, highest or only installed version. A newly retained provider
// can coexist without changing or hiding the already-released catalogues.
const releasedSiteVersions = new Map<string, string>([
  ["blockstreet", "1.0.0"],
  ["built", "1.0.0"],
  ["civic-fixtures", "1.0.0"],
  ["district", "1.0.0"],
  ["feeder", "1.0.0"],
  ["feederbranches", "1.0.0"],
  ["furnish", "1.0.0"],
  ["hollow", "1.1.0"],
  ["move", "1.0.0"],
  ["orientation", "1.0.0"],
  ["parcelinfill", "1.0.0"],
  ["props", "1.0.0"],
  ["regional", "1.0.0"],
  ["rural-fittings", "1.0.0"],
  ["station-fixtures", "1.0.0"],
  ["streetfronts", "1.0.0"],
  ["streetjunctions", "1.0.0"],
  ["streetlanes", "1.0.0"],
  ["streetribbons", "1.0.0"],
  ["streetsections", "1.0.0"],
  ["traverse", "1.0.0"],
  ["urbanblocks", "1.0.0"],
  ["utility-fixtures", "1.0.0"],
]);

// These deployments had no additional semantic programs. Their provider
// pins are construction inputs, never authority: the complete rebuilt
// catalog must match its originally released digest byte for byte.
const firstOutdoorStock = [
  "built",
  "move",
  "district",
  "hollow",
  "habitat",
  "regional",
  "traverse",
  "feeder",
  "feederbranches",
  "karst",
  "fold",
  "civic-fixtures",
  "rural-fittings",
  "station-fixtures",
  "street-fixtures",
  "utility-fixtures",
] as const;
const firstOutdoorVersions = {
  karst: "1.0.0",
  habitat: "1.4.0",
  palette: "1.0.0",
  fold: "1.0.0-4500.205.either",
  "street-fixtures": "1.0.0",
};
const historical: readonly {
  readonly lock: string;
  readonly namespaces: readonly string[];
  readonly versions?: Readonly<Record<string, string>>;
}[] = [
  {
    lock: "a12ef06018f1b3f9f7fd539d8e9e415c81e26f74a7aa95697fd079601001e5af",
    namespaces: ["built", "move"],
  },
  {
    lock: "abaeac005418eba2f603f21d04d2822d0684685f36caebd068ae0dba1f1fd840",
    namespaces: ["built", "move", "district", "hollow"],
  },
  {
    // Standard before the opt-in stock feeder was bundled. Keep this reader
    // available to Composer drafts, the worker and Continue under its exact pin.
    lock: "5d986077686b698d6b689fa88a88e722c8b7d450a87945551e435c309b1f6262",
    namespaces: ["built", "move", "district", "hollow", "habitat", "regional", "traverse"],
    versions: { habitat: "1.2.1" },
  },
  {
    // Standard before shared feeder trunks. No draft, transfer, or save
    // under this pin acquires the successor's new topology authority.
    lock: "1328ad37d89ee49cbe379f25eddf13b938a0e207eb711820ec1cc2ac2166c92b",
    versions: { habitat: "1.2.1" },
    namespaces: [
      "built",
      "move",
      "district",
      "hollow",
      "habitat",
      "regional",
      "traverse",
      "feeder",
    ],
  },
  {
    // Standard with signed feeder branches, before the denser P20 installation.
    // Later stock may only participate in newly authored worlds; the exact
    // reader remains available even when the default provider set changes.
    lock: "bee2e6e256a74ba94c0470172c78f13ccb668a2ce49a8e9dc47328665660ceb7",
    versions: { habitat: "1.2.1" },
    namespaces: [
      "built",
      "move",
      "district",
      "hollow",
      "habitat",
      "regional",
      "traverse",
      "feeder",
      "feederbranches",
    ],
  },
  {
    // First highland and outdoor-stock edition, before authoring block streets.
    lock: "024a0fda8d0a8b8f0d9ee1462cb7cd684c54cac4720451199268f98f7251b4fe",
    versions: firstOutdoorVersions,
    namespaces: firstOutdoorStock,
  },
  {
    // Block-street records retain the exact first era of outdoor fittings.
    lock: "6f66968f0cf283bf444c6098e8d920cf570d7555f69b06c73a618546256c7bf4",
    versions: firstOutdoorVersions,
    namespaces: [...firstOutdoorStock, "blockstreet"],
  },
  {
    // Compact street stock before the scoped-palette authoring extension.
    lock: "62b148be588248882ee2ccd921ff6ff409b7a4343feb5ad458d69886a50727a1",
    versions: { ...firstOutdoorVersions, "street-fixtures": "1.1.0" },
    namespaces: [...firstOutdoorStock, "blockstreet"],
  },
  {
    // The first scoped-palette edition precedes native modular Levels and furniture.
    lock: "501a5506c01c08488d4b85c63340c1670c1a9696748cb48ad8efa09736ab9273",
    versions: { ...firstOutdoorVersions, "street-fixtures": "1.1.0" },
    namespaces: [...firstOutdoorStock, "blockstreet", "palette"],
  },
  {
    // First larger urban edition before the native modular interior stock.
    lock: "5d6351fb75f4244bcfc041cb954894f4e5a80ee690388f648f01621d81f3c1aa",
    versions: { ...firstOutdoorVersions, "street-fixtures": "1.1.0" },
    namespaces: [...firstOutdoorStock, "blockstreet", "palette", "urbanblocks"],
  },
  {
    // Exact first furnished/urban edition also backs the Four linked districts preset.
    lock: "81743da5f4be8aa43bfed84b007d6a32ba12ea6ce6656a6c723364d1e7a5c8e8",
    versions: { ...firstOutdoorVersions, "street-fixtures": "1.1.0", rooms: "1.0.0" },
    namespaces: [
      ...firstOutdoorStock,
      "blockstreet",
      "palette",
      "urbanblocks",
      "rooms",
      "furnish",
      "props",
    ],
  },
  {
    // Subalpine stock was released before the segmented native stair lining.
    lock: "baf8ce7a5e8be3d0969ee8aa40b9a842a10121957492125f4e33085d512e0623",
    versions: {
      ...firstOutdoorVersions,
      habitat: "1.5.0",
      rift: "1.2.0-4500.205.either.4850.38",
      "street-fixtures": "1.1.0",
      rooms: "1.0.0",
    },
    namespaces: [
      ...firstOutdoorStock,
      "blockstreet",
      "palette",
      "urbanblocks",
      "rooms",
      "furnish",
      "props",
      "rift",
    ],
  },
  {
    // Do not replan older urban claims with parcel-pressure alignment.
    lock: "1562529b71a92a2ba630ef3450d367e91e534689bb8db25c5de08ba2a0394b69",
    versions: {
      ...firstOutdoorVersions,
      habitat: "1.5.0",
      rift: "1.2.0-4500.205.either.4850.38",
      "street-fixtures": "1.1.0",
      rooms: "1.1.0",
    },
    namespaces: [
      ...firstOutdoorStock,
      "blockstreet",
      "palette",
      "urbanblocks",
      "rooms",
      "furnish",
      "props",
      "rift",
    ],
  },
  {
    // Exact catalog before authored role orientation was installed.
    lock: "690d25f9f69cc22ae275429cbe6cef4be8611306a7017ca757291c30c25f755e",
    versions: {
      ...firstOutdoorVersions,
      habitat: "1.5.0",
      rift: "1.2.0-4500.205.either.4850.38",
      "street-fixtures": "1.1.0",
      rooms: "1.1.0",
    },
    namespaces: [
      ...firstOutdoorStock,
      "blockstreet",
      "palette",
      "urbanblocks",
      "parcelinfill",
      "rooms",
      "furnish",
      "props",
      "rift",
    ],
  },
  {
    // Exact orientation-enabled catalog before pedestrian street sections.
    lock: "f097bac4e64f0a9a6eb0b66e0f9ad3311febd90a068353557ef81bcbae5c4745",
    versions: {
      ...firstOutdoorVersions,
      habitat: "1.5.0",
      rift: "1.2.0-4500.205.either.4850.38",
      "street-fixtures": "1.1.0",
      rooms: "1.1.0",
    },
    namespaces: [
      ...firstOutdoorStock,
      "blockstreet",
      "palette",
      "urbanblocks",
      "parcelinfill",
      "rooms",
      "furnish",
      "props",
      "rift",
      "orientation",
    ],
  },
  {
    // Exact first pedestrian street sections, before diagonal corner ribbons.
    lock: "f90eeb2660fa0d5cb0ce4eaa77dbae4264afd3e050beb75431d336a0342c54e8",
    versions: {
      ...firstOutdoorVersions,
      habitat: "1.5.0",
      rift: "1.2.0-4500.205.either.4850.38",
      "street-fixtures": "1.1.0",
      rooms: "1.1.0",
    },
    namespaces: [
      ...firstOutdoorStock,
      "blockstreet",
      "palette",
      "urbanblocks",
      "parcelinfill",
      "rooms",
      "furnish",
      "props",
      "rift",
      "orientation",
      "streetsections",
    ],
  },
  {
    // Exact diagonal ribbons before alternatives for scoped spatial palettes.
    lock: "fd45ef759c64e28c6a200e19e94b32ec8d607a639ad73176332517329f4e135f",
    versions: {
      ...firstOutdoorVersions,
      habitat: "1.5.0",
      rift: "1.2.0-4500.205.either.4850.38",
      "street-fixtures": "1.1.0",
      rooms: "1.1.0",
    },
    namespaces: [
      ...firstOutdoorStock,
      "blockstreet",
      "palette",
      "urbanblocks",
      "parcelinfill",
      "rooms",
      "furnish",
      "props",
      "rift",
      "orientation",
      "streetsections",
      "streetribbons",
    ],
  },
  {
    // Exact spatial-palette world before the branching-room provider.
    lock: "2391c2b10793328c8b0d1662c4b7b4be56dfa1a224cabd276c93e385a2e61d6f",
    versions: {
      ...firstOutdoorVersions,
      habitat: "1.5.0",
      rift: "1.2.0-4500.205.either.4850.38",
      "street-fixtures": "1.1.0",
      rooms: "1.1.0",
      palette: "1.1.0",
    },
    namespaces: [
      ...firstOutdoorStock,
      "blockstreet",
      "palette",
      "urbanblocks",
      "parcelinfill",
      "rooms",
      "furnish",
      "props",
      "rift",
      "orientation",
      "streetsections",
      "streetribbons",
    ],
  },
  {
    // Exact branching-room catalog before metric street frontage.
    lock: "7bb1d19f3ceb48522375bb440afb13245d555afb6fc68e5e0cdb1a760f31b113",
    versions: {
      ...firstOutdoorVersions,
      habitat: "1.5.0",
      rift: "1.2.0-4500.205.either.4850.38",
      "street-fixtures": "1.1.0",
      rooms: "1.2.0",
      palette: "1.1.0",
    },
    namespaces: [
      ...firstOutdoorStock,
      "blockstreet",
      "palette",
      "urbanblocks",
      "parcelinfill",
      "rooms",
      "furnish",
      "props",
      "rift",
      "orientation",
      "streetsections",
      "streetribbons",
    ],
  },
  {
    // Exact metric street frontage with the original subalpine water surface.
    lock: "b5e095c7483fa6b4d0bbb34a576fa4c608fad47475e2264a1c9ffba002b6cdd3",
    versions: {
      ...firstOutdoorVersions,
      habitat: "1.5.0",
      rift: "1.2.0-4500.205.either.4850.38",
      "street-fixtures": "1.1.0",
      rooms: "1.2.0",
      palette: "1.1.0",
    },
    namespaces: [
      ...firstOutdoorStock,
      "blockstreet",
      "palette",
      "urbanblocks",
      "parcelinfill",
      "rooms",
      "furnish",
      "props",
      "rift",
      "orientation",
      "streetsections",
      "streetribbons",
      "streetfronts",
    ],
  },
  {
    // Exact cascade and frontage catalog before authored room graphs.
    lock: "8978644b6815b9b2e33560d8f9fd663bb25f155d65dd8e3bd139cb106b47f677",
    versions: {
      ...firstOutdoorVersions,
      habitat: "1.6.0",
      rift: "1.2.0-4500.205.either.4850.38",
      "street-fixtures": "1.1.0",
      rooms: "1.2.0",
      palette: "1.1.0",
    },
    namespaces: [
      ...firstOutdoorStock,
      "blockstreet",
      "palette",
      "urbanblocks",
      "parcelinfill",
      "rooms",
      "furnish",
      "props",
      "rift",
      "orientation",
      "streetsections",
      "streetribbons",
      "streetfronts",
    ],
  },
  {
    // Exact room-graph catalog before commissioned two-lane collectors.
    lock: "0e6c5817775ab90397b6f3d761a2874884d72b213709e2fe5f6f8c629326bd3a",
    versions: {
      ...firstOutdoorVersions,
      habitat: "1.6.0",
      rift: "1.2.0-4500.205.either.4850.38",
      "street-fixtures": "1.1.0",
      rooms: "1.3.0",
      palette: "1.1.0",
    },
    namespaces: [
      ...firstOutdoorStock,
      "blockstreet",
      "palette",
      "urbanblocks",
      "parcelinfill",
      "rooms",
      "furnish",
      "props",
      "rift",
      "orientation",
      "streetsections",
      "streetribbons",
      "streetfronts",
    ],
  },
  {
    // Exact two-lane collector catalog before open near woodland crowns.
    lock: "99e5d785600ada195087baf11712c7b4e3ee32c79a9bc971a6ff2e535b6c2dcc",
    versions: {
      ...firstOutdoorVersions,
      habitat: "1.6.0",
      rift: "1.2.0-4500.205.either.4850.38",
      "street-fixtures": "1.1.0",
      rooms: "1.3.0",
      palette: "1.1.0",
    },
    namespaces: [
      ...firstOutdoorStock,
      "blockstreet",
      "palette",
      "urbanblocks",
      "parcelinfill",
      "rooms",
      "furnish",
      "props",
      "rift",
      "orientation",
      "streetsections",
      "streetribbons",
      "streetfronts",
      "streetlanes",
    ],
  },
  {
    // Exact open woodland and collectors before commissioned transverse streets.
    lock: "97d018339225c09632b5ec9aa17b883ca428710eefb00ccfda3b08c41941a705",
    versions: {
      ...firstOutdoorVersions,
      habitat: "1.7.0",
      rift: "1.2.0-4500.205.either.4850.38",
      "street-fixtures": "1.1.0",
      rooms: "1.3.0",
      palette: "1.1.0",
    },
    namespaces: [
      ...firstOutdoorStock,
      "blockstreet",
      "palette",
      "urbanblocks",
      "parcelinfill",
      "rooms",
      "furnish",
      "props",
      "rift",
      "orientation",
      "streetsections",
      "streetribbons",
      "streetfronts",
      "streetlanes",
    ],
  },
  {
    // Exact motor-junction edition before one-cycle room support.
    lock: "9517d9349f4293c48bb2809a86b715072c259efdc460c2f6c33b0ab5ed59bc64",
    versions: {
      ...firstOutdoorVersions,
      habitat: "1.7.0",
      rift: "1.2.0-4500.205.either.4850.38",
      "street-fixtures": "1.1.0",
      rooms: "1.3.0",
      palette: "1.1.0",
    },
    namespaces: [
      ...firstOutdoorStock,
      "blockstreet",
      "palette",
      "urbanblocks",
      "parcelinfill",
      "rooms",
      "furnish",
      "props",
      "rift",
      "orientation",
      "streetsections",
      "streetribbons",
      "streetfronts",
      "streetlanes",
      "streetjunctions",
    ],
  },
  {
    // Exact single-cycle rooms and woodland before shared dry contours.
    lock: "4240c4284cfaeb9b1dd30cdd3ec145586ab0a10775ca6d231f6a09731a711ccd",
    versions: {
      ...firstOutdoorVersions,
      habitat: "1.7.0",
      rift: "1.2.0-4500.205.either.4850.38",
      "street-fixtures": "1.1.0",
      rooms: "1.4.0",
      palette: "1.1.0",
    },
    namespaces: [
      ...firstOutdoorStock,
      "blockstreet",
      "palette",
      "urbanblocks",
      "parcelinfill",
      "rooms",
      "furnish",
      "props",
      "rift",
      "orientation",
      "streetsections",
      "streetribbons",
      "streetfronts",
      "streetlanes",
      "streetjunctions",
    ],
  },
  {
    // Exact shared contours and multi-loop rooms before signed parcel subdivision.
    lock: "e4870febcfddaa8ca865acd748ec39c6a70118e2c1080429fa8bf5039bb14d5e",
    versions: {
      ...firstOutdoorVersions,
      habitat: "1.8.0",
      rift: "1.2.0-4500.205.either.4850.38",
      "street-fixtures": "1.1.0",
      rooms: "1.5.0",
      palette: "1.1.0",
    },
    namespaces: [
      ...firstOutdoorStock,
      "blockstreet",
      "palette",
      "urbanblocks",
      "parcelinfill",
      "rooms",
      "furnish",
      "props",
      "rift",
      "orientation",
      "streetsections",
      "streetribbons",
      "streetfronts",
      "streetlanes",
      "streetjunctions",
    ],
  },
  {
    // Exact signed parcel subdivision before authored district outlines.
    lock: "4bedc067e827a04c98a85c15cc1a81e41f7fffd1631bb1b57fdc9d58af5195b6",
    versions: {
      ...firstOutdoorVersions,
      habitat: "1.8.0",
      rift: "1.2.0-4500.205.either.4850.38",
      "street-fixtures": "1.1.0",
      rooms: "1.6.0",
      palette: "1.1.0",
      urbanpairs: "1.0.0",
    },
    namespaces: [
      ...firstOutdoorStock,
      "blockstreet",
      "palette",
      "urbanblocks",
      "parcelinfill",
      "rooms",
      "furnish",
      "props",
      "rift",
      "orientation",
      "streetsections",
      "streetribbons",
      "streetfronts",
      "streetlanes",
      "streetjunctions",
      "urbanpairs",
    ],
  },
  {
    // Exact authored district outlines before incised cave stock.
    lock: "395f0f09e264dbb5b27d23afccba35ae1c664fe12778d301f8ca53e134328d57",
    versions: {
      ...firstOutdoorVersions,
      habitat: "1.8.0",
      rift: "1.2.0-4500.205.either.4850.38",
      "street-fixtures": "1.1.0",
      rooms: "1.6.0",
      palette: "1.1.0",
      urbanpairs: "1.0.0",
      urbanrims: "1.0.0",
    },
    namespaces: [
      ...firstOutdoorStock,
      "blockstreet",
      "palette",
      "urbanblocks",
      "parcelinfill",
      "rooms",
      "furnish",
      "props",
      "rift",
      "orientation",
      "streetsections",
      "streetribbons",
      "streetfronts",
      "streetlanes",
      "streetjunctions",
      "urbanpairs",
      "urbanrims",
    ],
  },
  {
    // Exact incised cave stock before oblique urban streets.
    lock: "34acfa8591a03aa18621842bcdb2c89087e1179a68f26f6685030d34ea75dda9",
    versions: {
      ...firstOutdoorVersions,
      karst: "1.2.0",
      habitat: "1.8.0",
      rift: "1.2.0-4500.205.either.4850.38",
      "street-fixtures": "1.1.0",
      rooms: "1.6.0",
      palette: "1.1.0",
      urbanpairs: "1.0.0",
      urbanrims: "1.0.0",
    },
    namespaces: [
      ...firstOutdoorStock,
      "blockstreet",
      "palette",
      "urbanblocks",
      "parcelinfill",
      "rooms",
      "furnish",
      "props",
      "rift",
      "orientation",
      "streetsections",
      "streetribbons",
      "streetfronts",
      "streetlanes",
      "streetjunctions",
      "urbanpairs",
      "urbanrims",
    ],
  },
  {
    // Exact oblique frontage before continuous measured sidewalks.
    lock: "a454a19a2efa7ed43a2589bc9ef71b269b3f6c743b4169c0e526ab19de6f1374",
    versions: {
      ...firstOutdoorVersions,
      karst: "1.2.0",
      habitat: "1.8.0",
      rift: "1.2.0-4500.205.either.4850.38",
      "street-fixtures": "1.1.0",
      rooms: "1.6.0",
      palette: "1.1.0",
      urbanpairs: "1.0.0",
      urbanrims: "1.1.0",
    },
    namespaces: [
      ...firstOutdoorStock,
      "blockstreet",
      "palette",
      "urbanblocks",
      "parcelinfill",
      "rooms",
      "furnish",
      "props",
      "rift",
      "orientation",
      "streetsections",
      "streetribbons",
      "streetfronts",
      "streetlanes",
      "streetjunctions",
      "urbanpairs",
      "urbanrims",
    ],
  },
  {
    // Exact measured sidewalks before mutual side grading.
    lock: "96649ca95f301b26392010503713c38385a0a854b9f96d2e9ccf1abe8f642db3",
    versions: {
      ...firstOutdoorVersions,
      karst: "1.2.0",
      habitat: "1.8.0",
      rift: "1.2.0-4500.205.either.4850.38",
      "street-fixtures": "1.1.0",
      rooms: "1.6.0",
      palette: "1.1.0",
      urbanpairs: "1.0.0",
      urbanrims: "1.2.0",
    },
    namespaces: [
      ...firstOutdoorStock,
      "blockstreet",
      "palette",
      "urbanblocks",
      "parcelinfill",
      "rooms",
      "furnish",
      "props",
      "rift",
      "orientation",
      "streetsections",
      "streetribbons",
      "streetfronts",
      "streetlanes",
      "streetjunctions",
      "urbanpairs",
      "urbanrims",
    ],
  },
  {
    // Exact shared grading before signed frontier vegetation seats.
    lock: "31405eea95949d8d0924c359cd349d063a73e7a0e41c788501a4cdb4d11c3f2f",
    versions: {
      ...firstOutdoorVersions,
      karst: "1.2.0",
      habitat: "1.8.0",
      rift: "1.2.0-4500.205.either.4850.38",
      "street-fixtures": "1.1.0",
      rooms: "1.6.0",
      palette: "1.1.0",
      urbanpairs: "1.1.0",
      urbanrims: "1.2.0",
    },
    namespaces: [
      ...firstOutdoorStock,
      "blockstreet",
      "palette",
      "urbanblocks",
      "parcelinfill",
      "rooms",
      "furnish",
      "props",
      "rift",
      "orientation",
      "streetsections",
      "streetribbons",
      "streetfronts",
      "streetlanes",
      "streetjunctions",
      "urbanpairs",
      "urbanrims",
    ],
  },
  {
    // Exact frontier vegetation seats before the frontage continuity preference.
    lock: "13e4fde01ef0f28f54263d20b4be1a4a34b531a4ddfb02ff82d3fa8b2b135b18",
    versions: {
      ...firstOutdoorVersions,
      karst: "1.2.0",
      habitat: "1.9.0",
      rift: "1.2.0-4500.205.either.4850.38",
      "street-fixtures": "1.1.0",
      rooms: "1.6.0",
      palette: "1.1.0",
      urbanpairs: "1.1.0",
      urbanrims: "1.2.0",
    },
    namespaces: [
      ...firstOutdoorStock,
      "blockstreet",
      "palette",
      "urbanblocks",
      "parcelinfill",
      "rooms",
      "furnish",
      "props",
      "rift",
      "orientation",
      "streetsections",
      "streetribbons",
      "streetfronts",
      "streetlanes",
      "streetjunctions",
      "urbanpairs",
      "urbanrims",
    ],
  },
];
let older: Promise<readonly SiteInstallation[]> | undefined;
/** @returns Verified older deployments, excluding the active lock. Both host dispatch
 * and menu resolution use this same list. Missing packages make a historical catalog
 * unavailable; they never authorize substitution of a newer implementation. */
export function retainedSites(): Promise<readonly SiteInstallation[]> {
  return (older ??= (async () => {
    const [active, original, known, { installSiteProviders }] = await Promise.all([
      bundledSite(),
      stockSite(),
      availableSiteVersions(),
      import("@scenurgy/settlement-pack/specialists/input"),
    ]);
    const editions = new Map([[original.metadata.lock, original]]);
    roster: for (const { lock, namespaces, versions } of historical) {
      if (lock === active.metadata.lock) continue;
      const selection: SiteProviderPack[] = [];
      for (const namespace of namespaces) {
        const version = versions?.[namespace] ?? releasedSiteVersions.get(namespace);
        if (version === undefined) throw Error("Missing released Site version: " + namespace);
        const supplier = known.get(namespace)?.get(version);
        // A missing or ambiguous artifact must never gain a nearby edition.
        if (!supplier) continue roster;
        selection.push(supplier);
      }
      const kit = await installSiteProviders(selection);
      if (kit.metadata.lock === lock) editions.set(lock, kit);
    }
    editions.delete(active.metadata.lock);
    return Object.freeze([...editions.values()]);
  })());
}

// The declaration modules are inert at startup. Only the selected link can load an
// implementation, and application data can only reference an already compiled digest.
const included = Object.values(
  import.meta.glob<readonly SiteEditionLink[]>("./site/*.edition.ts", {
    import: "default",
    eager: true,
  }),
).flat();
const readEdition = linkSiteEditions(included);
/** @param lock - Exact archive lock. @returns Its optional compiled companion loader.
 * No installed simulation, stock, authoring or default catalog is changed. */
export const installedSiteCompanion = (lock: string) =>
  included.find(({ catalog, companions }) => catalog === lock && companions)?.companions;

/** @param catalog - Complete catalog digest from the retained World.
 * @returns A specifically linked reader only. Never loads unrelated defaults or
 * historical writers as a fallback for an optional measured capability. */
export const installedSiteReader = readEdition;

/** @param catalog - A known shipped reader digest.
 * @returns The pinned reader, or an error if its checked-in link is absent. */
function pinnedSite(catalog: string): Promise<SiteInstallation> {
  const reader = readEdition(catalog);
  if (!reader) throw Error("Unlinked site packet edition");
  return reader;
}

/** @returns The stock-only entrance and bridge specialist. */
export const routeSite = () => pinnedSite(routeCatalog);

/** @returns The distinct regional field authority with measured walks. */
export const layeredSite = () => pinnedSite(layeredCatalog);

/** @returns The exact underlying survey for detached signed-road pages. */
export const roadPageSite = () => pinnedSite(roadPageCatalog);

/** @returns The opt-in authoring edition for sparse pedestrian networks. */
export const walkNetworkSite = () => pinnedSite(walkNetworkCatalog);

/** @returns The explicit ordinary authoring installation for bounded dense pages. */
export const densePageAuthorSite = () => pinnedSite(densePageAuthorCatalog);

/** @returns The exact signed authoring installation for mixed uses in a shared box. */
export const mixedFrontageSite = () => pinnedSite(mixedFrontageCatalog);

/** @returns The explicitly installed district and underground stock reader. */
export const districtCaveSite = () => pinnedSite(districtCaveCatalog);

/** @param lock - Content identity from an authorized host or decoded worker packet.
 * @returns The linked installation at that lock. The initial packet version did not
 * carry a digest and can select only the original stock, never an extension. */
export async function siteForLock(lock: unknown): Promise<SiteInstallation> {
  if (typeof lock === "string") {
    const reader = readEdition(lock);
    if (reader) return reader;
  }
  const original = await stockSite();
  if (lock === undefined || lock === original.metadata.lock) return original;
  const active = await bundledSite();
  if (lock === active.metadata.lock) return active;
  const prior = (await retainedSites()).find((kit) => kit.metadata.lock === lock);
  if (prior) return prior;
  throw Error("Unlinked site packet edition");
}
