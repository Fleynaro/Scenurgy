import { installation } from "./installed-packs";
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
let stock: Promise<readonly SiteProviderPack[]> | undefined;
const suppliers = () =>
  (stock ??= Promise.all(modules.map((load) => load())).then((items) => items.flat()));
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

/** @returns The exact built-in installation before independent site packs were linked.
 * A historical command or save must not acquire different suppliers or rule programs. */
export async function stockSite(): Promise<SiteInstallation> {
  return (await import("@scenurgy/settlement-pack/specialists/input")).installedSite();
}

// These deployments had no additional semantic programs.
// Namespace selection is only a build recipe. It does not prove compatibility. The
// complete reconstituted catalog must match its released digest byte for byte.
const historical = [
  {
    lock: "a12ef06018f1b3f9f7fd539d8e9e415c81e26f74a7aa95697fd079601001e5af",
    namespaces: ["built", "move"],
  },
  {
    lock: "abaeac005418eba2f603f21d04d2822d0684685f36caebd068ae0dba1f1fd840",
    namespaces: ["built", "move", "district", "hollow"],
  },
];
let older: Promise<readonly SiteInstallation[]> | undefined;
/** @returns Verified older deployments, excluding the active lock. Both host dispatch
 * and menu resolution use this same list. Missing packages make a historical catalog
 * unavailable; they never authorize substitution of a newer implementation. */
export function retainedSites(): Promise<readonly SiteInstallation[]> {
  return (older ??= (async () => {
    const [active, original, packs, { installSiteProviders }] = await Promise.all([
      bundledSite(),
      stockSite(),
      suppliers(),
      import("@scenurgy/settlement-pack/specialists/input"),
    ]);
    const editions = new Map([[original.metadata.lock, original]]);
    for (const { lock, namespaces } of historical) {
      if (lock === active.metadata.lock) continue;
      const selection = packs.filter((pack) => namespaces.includes(pack.namespace));
      if (selection.length !== namespaces.length) continue;
      const kit = await installSiteProviders(selection);
      if (kit.metadata.lock === lock) editions.set(lock, kit);
    }
    editions.delete(active.metadata.lock);
    return Object.freeze([...editions.values()]);
  })());
}

/** Independent local-survey release. This is not a namespace fallback or
 * part of an automatic stock scan. Both realms check the *complete* digest. */
export const routeCatalog = "b7469e8f2295e85880911ba9f1906b884fca95e6ca6beb14434bb2c50e62d47d";
export const layeredCatalog = "98f69583f86de77c8893e280d9907380617f9abaef6a5c7c9c6410aad4af8a91";
let routes: Promise<SiteInstallation> | undefined;
let layered: Promise<SiteInstallation> | undefined;

/** @param lock - A locally selected build recipe, not an arbitrary set of remote suppliers.
 * @returns A checked bounded survey. Keep the older three-provider reader pinned,
 * not an automatic upgrade just because the same worker also ships field defaults. */
async function checkedSurvey(lock: typeof routeCatalog | typeof layeredCatalog) {
  const [
    { districtSitePack, installSiteProviders, reachSitePack, strataSitePack },
    { promenadeSitePack },
  ] = await Promise.all([
    import("@scenurgy/settlement-pack/specialists/input"),
    import("@scenurgy/settlement-pack/specialists/course"),
  ]);
  const basic = [districtSitePack, reachSitePack, promenadeSitePack];
  const fields = lock === layeredCatalog;
  const kit = await installSiteProviders(fields ? [...basic, strataSitePack] : basic);
  if (
    kit.metadata.lock !== lock ||
    !kit.reaches ||
    !kit.promenades ||
    (kit.strata === true) !== fields
  )
    throw Error("Unlinked measured walk edition");
  return kit;
}

/** @returns The stock-only entrance and bridge specialist. */
export function routeSite(): Promise<SiteInstallation> {
  return (routes ??= checkedSurvey(routeCatalog));
}

/** @returns The distinct regional field authority with measured walks. */
export function layeredSite(): Promise<SiteInstallation> {
  return (layered ??= checkedSurvey(layeredCatalog));
}

// This separate edition only materializes the underlying Site and its
// signed pages. A matching packet does not provide a World publication,
// emit any road members or authorize a renderer to install their bodies.
export const roadPageCatalog = "c67002496534122db9b89c753ec6c02442f0a23f5933d0117e575c557cfe1203";
let roadPages: Promise<SiteInstallation> | undefined;
/** @returns The exact two-contribution worker and recovery deployment.
 * Do not substitute a newer landscape with the same provider name. */
export function roadPageSite(): Promise<SiteInstallation> {
  return (roadPages ??= (async () => {
    const { installSiteProviders, habitatSitePack, layeredRoadSitePack } = await import(
      "@scenurgy/settlement-pack/specialists/input"
    );
    const kit = await installSiteProviders([habitatSitePack, layeredRoadSitePack]);
    if (kit.metadata.lock !== roadPageCatalog || !kit.layeredRoads)
      throw Error("Unlinked signed road edition");
    return kit;
  })());
}

// This edition composes the survey, signed street, retail and cavern
// providers ahead of integration. Recognizing its digest is not a new menu
// option, an automatic upgrade, or permission to attach native contacts.
export const districtCaveCatalog =
  "102ca9cb56d6be831319f65a68fcdee704fd0f2d0ff7fd28f2bc9f07f2d2c9bf";
let districtCave: Promise<SiteInstallation> | undefined;

export function districtCaveSite(): Promise<SiteInstallation> {
  return (districtCave ??= (async () => {
    const [
      {
        avenueSitePack,
        cavernSitePack,
        districtSitePack,
        installSiteProviders,
        reachSitePack,
        regionalSitePack,
        strataSitePack,
      },
      { promenadeSitePack },
      { siteBuildings },
    ] = await Promise.all([
      import("@scenurgy/settlement-pack/specialists/input"),
      import("@scenurgy/settlement-pack/specialists/course"),
      import("@scenurgy/buildings-pack/site"),
    ]);
    const kit = await installSiteProviders([
      districtSitePack,
      reachSitePack,
      promenadeSitePack,
      strataSitePack,
      regionalSitePack,
      avenueSitePack,
      cavernSitePack,
      siteBuildings,
    ]);
    if (
      kit.metadata.lock !== districtCaveCatalog ||
      !kit.reaches ||
      !kit.promenades ||
      !kit.strata ||
      !kit.regional ||
      !kit.avenues ||
      !kit.metadata.packPin("hollow") ||
      !kit.metadata.packPin("built")
    )
      throw Error("Unlinked district and cavern edition");
    return kit;
  })());
}

/** @param lock - Content identity from an authorized host or decoded worker packet.
 * @returns The linked installation at that lock. The initial packet version did not
 * carry a digest and can select only the original stock, never an extension. */
export async function siteForLock(lock: unknown): Promise<SiteInstallation> {
  if (lock === routeCatalog) return routeSite();
  if (lock === layeredCatalog) return layeredSite();
  if (lock === roadPageCatalog) return roadPageSite();
  if (lock === districtCaveCatalog) return districtCaveSite();
  const original = await stockSite();
  if (lock === undefined || lock === original.metadata.lock) return original;
  const active = await bundledSite();
  if (lock === active.metadata.lock) return active;
  const prior = (await retainedSites()).find((kit) => kit.metadata.lock === lock);
  if (prior) return prior;
  throw Error("Unlinked site packet edition");
}
