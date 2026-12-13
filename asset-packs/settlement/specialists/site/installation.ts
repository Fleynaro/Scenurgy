import { preparedDrySitePack, preparedJunctionSitePack } from "./prepared-pair";
import { shoulderAssessment } from "./hillside";
import { portalSitePack } from "./portals";
import {
  isRetainedSourceCore,
  linkRetainedSourceCore,
  type RetainedSourceCoreDeclaration,
} from "./source-core";
import {
  countedRelationalSourceSitePack,
  fittedContactSourceSitePack,
  relationalSourceSitePack,
} from "./relational-source-edition";
import { layeredRoadSitePack } from "./roads";
import { strataSitePack } from "./strata";
import { walkNetworkSitePack } from "./walk-network";
import {
  avenueSitePack,
  urbanBlocksSitePack,
  parcelInfillSitePack,
  streetSectionSitePack,
  streetRibbonSitePack,
  streetFrontSitePack,
  streetLaneSitePack,
  streetJunctionSitePack,
  collectorBankSitePack,
  urbanGradeSitePack,
  urbanSeamSitePack,
  urbanLateralSitePack,
  urbanPairSitePack,
  urbanRimSitePack,
  urbanAxisSitePack,
  urbanWalkSitePack,
  urbanContinuitySitePack,
  urbanSupportSitePack,
  urbanLeadSitePack,
  urbanCapacitySitePack,
  urbanSpacingSitePack,
  urbanWallShareSitePack,
  urbanBearingSitePack,
  urbanGapSitePack,
  urbanLinkSitePack,
  urbanContactSitePack,
  urbanFootprintSitePack,
  blockStreetSitePack,
  connectorSitePack,
  densePageAuthorSitePack,
  densePageSitePack,
  feederBranchesSitePack,
  feederSitePack,
  mixedFrontageSitePack,
  regionalSitePack,
} from "./regional";
import {
  cascadeSitePack,
  foothillSitePack,
  highlandSitePack,
  subalpineSitePack,
  plumeSitePack,
  contourSitePack,
  seatedSitePack,
  hillsideSitePack,
  shoulderSitePack,
  runnelSitePack,
  beddedSitePack,
  rootedSitePack,
  shoreSitePack,
} from "./habitat";
import { tributaryPermit } from "./tributary";
import { blockPremisesLimit } from "../../site/regions/contracts";
import { bindTributary } from "../../site/regions/tributary-grant";
import { packedVenueSitePack } from "./venue";
import { promenadeSitePack } from "../course/demand";
import { reachSitePack } from "./reach";
import { validParcel } from "../../site/parcel";
import {
  noteBlockStreets,
  noteConnector,
  noteDensePages,
  noteFeederBranches,
} from "../../site/regions/connection-identity";
import type { LinkedSemantics } from "@scenurgy/generation/planning";
import { standardServices, type SiteUse, type ServiceContact } from "../../semantics/services";
import type { SiteSurveySpecialist } from "../../site/assessment";
import { regionalTechnologySitePack } from "./technology";
import { siteMeasuredLimit } from "../../site/measured";
import {
  canonicalHash,
  canonicalJson,
  ContractFault,
  freezeData,
  loadCatalog,
} from "@scenurgy/contracts";
import type { Catalog, PackPin, SymbolDefinition } from "@scenurgy/contracts";
import { defaultSiteStock, siteStockRegistry, stockRecipes } from "../../builders/site/stock";
import { validWalkApproach } from "../../builders/site/dry-landing";
import type { SiteStockRecipe, SiteStockRegistry } from "../../builders/site/stock";
import type { SiteGroundProvider } from "../../site/relief";
import type { RoadSectionProfile } from "../../site/road-profile";
import { siteRoot } from "../../semantics/site-stock";
import { sitePedestrian } from "../../site/model";
import { quarterInset } from "../../site/interior-phase";
import { nativeFloorBearing } from "../../site/floor-bearing";
import { usePorts } from "../../site/contact";
import { siteStock, siteUses } from "../../semantics/site-stock";
import { siteRules, siteSymbols, siteUsage } from "../../semantics/site";

/** A linked constructor and readback. The author increments this edition whenever either
 * algorithm changes. Functions stay inside the trusted host or worker. */
export interface SiteProviderLink extends SiteStockRecipe {
  readonly version: string;
  readonly verify: NonNullable<SiteStockRecipe["verify"]>;
}
/** Non-cell stock assembled only by an independently installed layout capability.
 * This declaration pins metadata; it neither registers a Site recipe nor grants a write. */
export interface SiteExternalStock {
  readonly provider: string;
  readonly output: string;
  readonly version: string;
  /** An opted-in receiver's physical capability, checked in the original
   * typed geographic source before a support lease may be issued. */
  readonly requiresTechnology?: string;
}

/** One independently installed package. Its symbols and physical descriptors contribute to
 * the catalog lock. The host never imports code named by director data or an archive. */
export interface SiteProviderPack {
  readonly namespace: string;
  readonly version: string;
  readonly symbols: readonly SymbolDefinition[];
  readonly recipes: readonly SiteProviderLink[];
  /** Separate verified stock contracts cannot run inside the planar Site solver. */
  readonly externalStock?: readonly SiteExternalStock[];
  /** Optional joint edition for stock shell thresholds and the last dry road arm. */
  readonly shellAccess?: "paved-sill/v1";
  /** One shared running-surface profile for the builder and the passage reader. */
  readonly roadProfile?: RoadSectionProfile;
  /** Optional terrain implementation. Exactly one extension can own the
   * connected field for a release; omitted in all historical packs. */
  readonly landscape?: SiteGroundProvider;
  /** A use binds a public unary operation to the interface that physically realizes it. */
  readonly uses?: readonly SiteUse[];
  /** Directed capabilities. Two compatible owners may also require a measured use port. */
  readonly contacts?: readonly ServiceContact[];
  /** Independent geometry obligations or alternatives for another pack’s operation. */
  readonly assessments?: readonly SiteSurveySpecialist[];
  /** Optional director-facing descriptions, restricted to the package's own symbols. */
  readonly usage?: Readonly<Record<string, string>>;
  /** Any additional exact dependencies besides the stock site vocabulary. */
  readonly dependencies?: readonly PackPin[];
}
export interface SiteInstallation {
  /** An exact origin reader for automatically connected pedestrian terminals. */
  readonly walkNetworks?: true;
  /** Explicit separate measured transport execution, not a Site cell recipe. */
  readonly layeredRoads?: true;
  /** Only the explicitly installed extension grants signed stock placement. */
  readonly regional?: true;
  /** Recognizes bounded multi-premise pages; this capability alone is not an authoring grant. */
  readonly densePages?: true;
  /** This exact zoning grammar can share a box across separately counted uses. */
  readonly mixedFrontages?: true;
  /** Bounded aggregate street directory; local roles and per-page budgets do not change. */
  readonly blockPremises?: number;
  /** True only if the signed collector contract is installed. */
  readonly streetLanes?: true;
  /** Separately sealed, level dual-profile junction reader and author. */
  readonly streetJunctions?: true;
  /** Separate consent to lateral grading in a subdivided volume. */
  readonly sharedGrades?: true;
  readonly pageSeams?: true;
  /** Optional side cuts with native threshold verification. */ readonly sideSeams?: true;
  /** May commission independently graded co-resident parcels. */ readonly urbanPairs?: true;
  /** Permits polygon-bounded street and parcel grants. */ readonly urbanRims?: true;
  /** Require a minimum surveyed wall share on each complete street side. */ readonly urbanWallShare?: true;
  /** Measure every dry signed axis at its exact bounded station ratio. */ readonly urbanBearing?: true;
  /** A co-signed link across adjacent surveys. */ readonly urbanLink?: true;
  /** Allow a hard metre bound on blank street wall. */ readonly urbanGap?: true;
  /** Prefer smaller gaps on both sides of a measured walking street. */ readonly urbanContinuity?: true;
  /** Verified finite axial alignment of a public road. */ readonly publicLeads?: true;
  /** Inset sidewalk and native flare reader. */ readonly urbanWalks?: true;
  /** Issued pedestrian alignments with checked oblique doors. */ readonly urbanAxes?: true;
  /** Independently installed access derivation, only in a new survey. */
  readonly feeders?: true;
  /** Separate capability for bounded transverse streets, never a legacy default. */
  readonly avenues?: true;
  /** Additional consent to prove one connected interior and exterior road. */
  readonly connectors?: true;
  /** Only the reach edition can interpret independent deck scopes. */
  readonly reaches?: true;
  /** A linked genesis-only host with live course verification, never inferred from an input key. */
  readonly promenades?: true;
  /** Exact implementation pin for live, per-channel region defaults. */
  readonly strata?: true;
  /** The quantity-aware contact requires exact typed membership and a genesis-only reader. */
  readonly packedFloors?: true;
  /** Authenticated metadata and the stock vocabulary/terrain package's own recipe pin. */
  readonly metadata: Catalog;
  readonly pin: PackPin;
  readonly usage: Readonly<Record<string, string>>;
  readonly stock: SiteStockRegistry;
}

/** @param manifest - The same serialized document a separate build could deliver.
 * @returns Detached bytes and the digest checked by the public catalog reader. */
async function artifact(manifest: {
  namespace: string;
  version: string;
  dependencies: readonly PackPin[];
  symbols: readonly SymbolDefinition[];
}) {
  const body = { ...manifest, schemaVersion: 1 };
  const bytes = new TextEncoder().encode(canonicalJson(body));
  const pin = {
    namespace: manifest.namespace,
    version: manifest.version,
    digest: await canonicalHash(body),
  };
  return { bytes, pin };
}
/** @param core - Optional exact compiled successor.
 * @returns The existing core namespace. Omission retains the original manifest and seed version. */
async function foundation(core?: RetainedSourceCoreDeclaration) {
  const hash = await canonicalHash({
    rules: siteRules,
    stock: siteStock,
    uses: siteUses,
    ports: usePorts,
    pedestrian: sitePedestrian,
    construction: 4,
    ...(core && { sourceRouting: core.sourceRouting }),
  });
  return artifact({
    namespace: "site",
    version: (core?.version ?? "1.4.0") + "-" + hash,
    dependencies: [],
    symbols: siteSymbols,
  });
}
let base: ReturnType<typeof foundation> | undefined;
const retainedSourceBase = new Map<RetainedSourceCoreDeclaration, ReturnType<typeof foundation>>();
/** @param core - Exact selected implementation. @returns Its independently pinned foundation. */
function siteFoundation(core?: RetainedSourceCoreDeclaration) {
  if (!core) return (base ??= foundation());
  const known = retainedSourceBase.get(core);
  if (known) return known;
  const next = foundation(core);
  retainedSourceBase.set(core, next);
  return next;
}
// Install more independent offers than any ordinary role may search. The
// projection caps inspection and eligible domains separately, while the
// coordinator still budgets actual measurements and publication trials.
const maxInstalledSiteRecipes = 256;
const maxInstalledSiteLinks = 32;

/** @param paths - Independently delivered trusted link modules. Caller order is immaterial.
 * @param semantics - Site-targeted SDK declarations from the common trusted module registry.
 * @param sourceCore - Optional exact linked core edition, never a Director request or runtime switch.
 * @returns An immutable host/worker installation, bound to all manifests, physical dimensions
 * and implementation editions. Foreign providers can realize an existing concrete output.
 * A declaration without its exact physical link cannot acquire permission to publish. */
export async function installSiteProviders(
  paths: readonly SiteProviderPack[],
  semantics: readonly LinkedSemantics[] = [],
  sourceCore?: RetainedSourceCoreDeclaration,
): Promise<SiteInstallation> {
  const fault = (message: string): never => {
    throw new ContractFault("InvalidAsset", "/site/installation", message);
  };
  if (sourceCore !== undefined && !isRetainedSourceCore(sourceCore))
    fault("An exact compiled Site core is required");
  const linked = paths.length + semantics.length;
  if (linked > maxInstalledSiteLinks)
    throw new ContractFault(
      "BudgetExceeded",
      "/site/installation",
      `Site needs ${String(linked)} linked packages (${String(paths.length)} stock extensions and ${String(semantics.length)} semantic programs); the limit is ${String(maxInstalledSiteLinks)}.`,
    );
  if (
    paths.reduce((n, p) => n + p.recipes.length, defaultSiteStock.rows.length) >
      maxInstalledSiteRecipes ||
    paths.reduce((n, p) => n + (p.externalStock?.length ?? 0), 0) > 16 ||
    paths.reduce(
      (n, p) => n + (p.assessments ?? []).reduce((m, a) => m + (a.measures?.length ?? 0), 0),
      0,
    ) > siteMeasuredLimit
  )
    throw new ContractFault(
      "BudgetExceeded",
      "/site/installation",
      "Site physical provider or measurement limit exceeded",
    );
  const relationReaders = paths.filter((p) => p.namespace === relationalSourceSitePack.namespace);
  const technology = paths.filter((p) => p.namespace === regionalTechnologySitePack.namespace);
  const requiresTechnology = paths.some(
    (p) =>
      p.recipes.some((r) => r.requiresTechnology !== undefined) ||
      p.externalStock?.some((r) => r.requiresTechnology !== undefined),
  );
  // Only the exact opt-in compiler combines placement masks with an
  // independently authenticated typed source on both birth and restore.
  if (
    technology.some((p) => p !== regionalTechnologySitePack) ||
    technology.length !== Number(requiresTechnology) ||
    (requiresTechnology && relationReaders.length !== 1)
  )
    fault("Regional technology requires its exact compiled source reader");

  if (
    relationReaders.length > 1 ||
    (sourceCore !== undefined && relationReaders.length > 0) ||
    relationReaders.some(
      (p) =>
        p !== relationalSourceSitePack &&
        p !== countedRelationalSourceSitePack &&
        p !== fittedContactSourceSitePack,
    ) ||
    semantics.some(
      (p) =>
        p.pin.namespace === relationalSourceSitePack.namespace ||
        p.manifest.namespace === relationalSourceSitePack.namespace,
    )
  )
    fault("Relational source requires the exact installed proof reader");
  const layeredRoads = paths.includes(layeredRoadSitePack);
  if (paths.some((p) => p.namespace === portalSitePack.namespace && p !== portalSitePack))
    fault("Named approaches require the exact installed operation");
  const walkNetworks = paths.includes(walkNetworkSitePack);
  if (paths.some((p) => p.namespace === walkNetworkSitePack.namespace && p !== walkNetworkSitePack))
    fault("Walkable network semantics require the exact installed reader");
  const springs = paths.filter((p) => p.namespace === "tributary");
  const spring = springs[0] && tributaryPermit(springs[0]);
  if (
    springs.length &&
    (!spring ||
      springs.length !== 1 ||
      (!paths.includes(foothillSitePack) &&
        !paths.includes(highlandSitePack) &&
        !paths.includes(subalpineSitePack) &&
        !paths.includes(cascadeSitePack) &&
        !paths.includes(plumeSitePack) &&
        !paths.includes(contourSitePack) &&
        !paths.includes(seatedSitePack) &&
        !paths.includes(hillsideSitePack) &&
        !paths.includes(shoulderSitePack) &&
        !paths.includes(runnelSitePack) &&
        !paths.includes(beddedSitePack) &&
        !paths.includes(rootedSitePack) &&
        !paths.includes(shoreSitePack)) ||
      !paths.includes(regionalSitePack))
  )
    fault("Signed tributaries require the exact graded field and a sealed regional permit");
  if (paths.some((p) => p.namespace === layeredRoadSitePack.namespace && p !== layeredRoadSitePack))
    fault("Road stock requires the exact measured execution edition");
  if (paths.some((p) => p.namespace === strataSitePack.namespace && p !== strataSitePack))
    fault("Region field semantics require the exact installed reader");
  if (paths.some((p) => p.namespace === promenadeSitePack.namespace && p !== promenadeSitePack))
    fault("Ordered course semantics require the exact installed reader");
  if (
    paths.some(
      (p) =>
        p !== packedVenueSitePack && p.contacts?.some((c) => c.interior?.coverage !== undefined),
    )
  )
    fault("Measured floor coverage requires the exact installed reader");
  if (paths.some((p) => p.namespace === avenueSitePack.namespace && p !== avenueSitePack))
    fault("Avenue authority requires the exact installed reader");
  const avenues = paths.includes(avenueSitePack);
  if (avenues && !paths.includes(regionalSitePack)) fault("Avenues require signed land authority");
  const feeders = paths.includes(feederSitePack);
  if (feeders && !paths.includes(regionalSitePack))
    fault("Dry approaches require signed land authority");
  const branches = paths.includes(feederBranchesSitePack);
  if (
    paths.some(
      (p) => p.namespace === feederBranchesSitePack.namespace && p !== feederBranchesSitePack,
    )
  )
    fault("Shared dry trunks require the exact installed reader");
  if (branches && !feeders) fault("Shared dry trunks require signed feeder authority");
  const connectors = paths.includes(connectorSitePack);
  if (paths.some((p) => p.namespace === connectorSitePack.namespace && p !== connectorSitePack))
    fault("Road connection requires the exact installed reader");
  if (connectors && (!feeders || !avenues))
    fault("Road connection requires both dry approaches and signed avenues");
  const denseReader = paths.includes(densePageSitePack),
    denseAuthor = paths.includes(densePageAuthorSitePack),
    mixed = paths.includes(mixedFrontageSitePack),
    originalRegional = paths.includes(regionalSitePack),
    densePages = denseReader || denseAuthor;
  const streets = paths.includes(blockStreetSitePack);
  if (paths.some((p) => p.namespace === blockStreetSitePack.namespace && p !== blockStreetSitePack))
    fault("Block streets require the exact installed reader");
  if (streets && (!originalRegional || mixed || densePages || avenues || layeredRoads || spring))
    fault("Block streets require the original dry site field and signed zoning");
  const urban = paths.includes(urbanBlocksSitePack);
  if (paths.some((p) => p.namespace === urbanBlocksSitePack.namespace && p !== urbanBlocksSitePack))
    fault("Urban blocks require the exact installed reader");
  if (urban && !streets) fault("Urban blocks require a block street grant");
  const infill = paths.includes(parcelInfillSitePack);
  if (
    paths.some((p) => p.namespace === parcelInfillSitePack.namespace && p !== parcelInfillSitePack)
  )
    fault("Parcel infill requires the exact installed planner");
  if (infill && !urban) fault("Parcel infill requires an urban block directory");
  const footways = paths.includes(streetSectionSitePack);
  if (
    paths.some(
      (p) => p.namespace === streetSectionSitePack.namespace && p !== streetSectionSitePack,
    )
  )
    fault("Street sections require the exact installed constructor");
  if (footways && !infill) fault("Street sections require a parcel infill deployment");
  const ribbons = paths.includes(streetRibbonSitePack);
  if (
    paths.some((p) => p.namespace === streetRibbonSitePack.namespace && p !== streetRibbonSitePack)
  )
    fault("Street ribbons require the exact installed constructor");
  if (ribbons && !footways) fault("Street ribbons require the matching signed sections");
  const fronts = paths.includes(streetFrontSitePack);
  if (paths.some((p) => p.namespace === streetFrontSitePack.namespace && p !== streetFrontSitePack))
    fault("Signed metric fronts require the exact local reader");
  if (fronts && !ribbons) fault("Signed metric fronts require a registered ribbon deployment");
  const lanes = paths.includes(streetLaneSitePack);
  if (paths.some((p) => p.namespace === streetLaneSitePack.namespace && p !== streetLaneSitePack))
    fault("Street lanes require the exact urban collector reader");
  if (lanes && !fronts) fault("Street lanes require installed signed street fronts");
  // Neither a patch of metadata nor a copied version identifier supplies
  // the other half's construction authority. Both modules must be genuine.
  const prepared = paths.includes(preparedJunctionSitePack);
  if (
    prepared !== paths.includes(preparedDrySitePack) ||
    paths.some(
      (p) =>
        p !== preparedDrySitePack &&
        (p.landscape?.foundationBand !== undefined ||
          (p.namespace === preparedDrySitePack.namespace &&
            p.version === preparedDrySitePack.version)),
    )
  )
    fault("Prepared ground requires its exact bilateral junction edition");
  const banks = prepared || paths.includes(collectorBankSitePack);
  const junctions = banks || paths.includes(streetJunctionSitePack);
  if (
    paths.some(
      (p) =>
        p.namespace === streetJunctionSitePack.namespace &&
        p !== streetJunctionSitePack &&
        p !== collectorBankSitePack &&
        p !== preparedJunctionSitePack,
    ) ||
    paths.filter((p) => p.namespace === streetJunctionSitePack.namespace).length > 1
  )
    fault("Street junctions require the exact at-grade junction reader");
  if (junctions && !lanes) fault("Street junctions require the linked two-way collector authority");
  const sideSeams = paths.includes(urbanLateralSitePack);
  const pageSeams = sideSeams || paths.includes(urbanSeamSitePack);
  const sharedGrades = pageSeams || paths.includes(urbanGradeSitePack);
  const subdivision = sharedGrades || paths.includes(urbanPairSitePack);
  if (
    paths.some(
      (p) =>
        p.namespace === urbanPairSitePack.namespace &&
        p !== urbanPairSitePack &&
        p !== urbanGradeSitePack &&
        p !== urbanSeamSitePack &&
        p !== urbanLateralSitePack,
    ) ||
    paths.filter((p) => p.namespace === urbanPairSitePack.namespace).length > 1
  )
    fault("Urban subdivision requires the exact issued page constructor");
  if (banks && !subdivision) fault("Dry bank approaches require the exact signed page verifier");
  if (subdivision && !junctions)
    fault("Urban subdivision requires the matching signed street graph");
  const urbanFootprint = paths.includes(urbanFootprintSitePack);
  const urbanContact = urbanFootprint || paths.includes(urbanContactSitePack);
  const urbanLink = urbanContact || paths.includes(urbanLinkSitePack);
  const urbanGap = urbanLink || paths.includes(urbanGapSitePack);
  const urbanBearing = urbanGap || paths.includes(urbanBearingSitePack);
  const urbanWallShare = urbanBearing || paths.includes(urbanWallShareSitePack);
  const urbanSpacing = urbanWallShare || paths.includes(urbanSpacingSitePack);
  const urbanCapacity = urbanSpacing || paths.includes(urbanCapacitySitePack);
  const publicLeads = urbanCapacity || paths.includes(urbanLeadSitePack);
  const urbanSupport = publicLeads || paths.includes(urbanSupportSitePack);
  if (sideSeams && !urbanSupport) fault("Lateral cuts require the native support reader");
  if (urbanSupport && !pageSeams)
    fault("Native support requires the matching signed foundation receiver");
  const urbanContinuity = urbanSupport || paths.includes(urbanContinuitySitePack);
  const urbanWalks = urbanContinuity || paths.includes(urbanWalkSitePack);
  const urbanAxes = urbanWalks || paths.includes(urbanAxisSitePack);
  const rims = urbanAxes || paths.includes(urbanRimSitePack);
  if (
    paths.some(
      (p) =>
        p.namespace === urbanRimSitePack.namespace &&
        p !== urbanRimSitePack &&
        p !== urbanAxisSitePack &&
        p !== urbanWalkSitePack &&
        p !== urbanContinuitySitePack &&
        p !== urbanSupportSitePack &&
        p !== urbanLeadSitePack &&
        p !== urbanCapacitySitePack &&
        p !== urbanSpacingSitePack &&
        p !== urbanWallShareSitePack &&
        p !== urbanBearingSitePack &&
        p !== urbanGapSitePack &&
        p !== urbanLinkSitePack &&
        p !== urbanContactSitePack &&
        p !== urbanFootprintSitePack,
    ) ||
    paths.filter((p) => p.namespace === urbanRimSitePack.namespace).length > 1
  )
    fault("Urban survey requires exactly one authenticated reader edition");
  if (rims && !subdivision) fault("Urban boundaries require the linked signed parcel writer");
  if (mixed && (!denseAuthor || originalRegional))
    fault("Mixed frontages require the exact measured page writer and an exclusive zoning grammar");
  if (paths.some((p) => p.namespace === densePageSitePack.namespace && p !== densePageSitePack))
    fault("Dense pages require the exact installed reader");
  if (
    paths.some(
      (p) => p.namespace === densePageAuthorSitePack.namespace && p !== densePageAuthorSitePack,
    )
  )
    fault("Dense authoring requires the exact installed writer");
  if (denseReader && denseAuthor) fault("Dense reader and author pins are independent editions");
  if (densePages && (!(originalRegional || mixed) || avenues || feeders || layeredRoads || spring))
    fault("Dense pages read ordinary signed stock only");
  const extensions = [...paths]
    .sort((a, b) => (a.namespace < b.namespace ? -1 : a.namespace > b.namespace ? 1 : 0))
    .map((p) => ({
      ...freezeData({
        namespace: p.namespace,
        version: p.version,
        symbols: p.symbols,
        usage: p.usage ?? {},
        uses: p.uses ?? [],
        contacts: p.contacts ?? [],
        ...(p.shellAccess !== undefined && { shellAccess: p.shellAccess }),
        ...(p.roadProfile !== undefined && { roadProfile: p.roadProfile }),
        dependencies: p.dependencies ?? [],
        externalStock: [...(p.externalStock ?? [])].sort((a, b) =>
          a.provider < b.provider ? -1 : a.provider > b.provider ? 1 : 0,
        ),
      }),
      landscape: p.landscape && Object.freeze({ ...p.landscape }),
      assessments: [...(p.assessments ?? [])]
        .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
        .map((s) =>
          Object.freeze({
            ...s,
            ...(s.measures === undefined
              ? {}
              : { measures: freezeData(structuredClone(s.measures)) }),
          }),
        ),
      recipes: p.recipes.map((row) =>
        Object.freeze({
          ...row,
          services: Object.freeze([...row.services]),
          ...(row.parcel !== undefined && { parcel: freezeData(structuredClone(row.parcel)) }),
        }),
      ),
    }));
  const fields = extensions.flatMap((p) => (p.landscape ? [p.landscape] : []));
  if (fields.length > 1) fault("Conflicting survey terrain owners");
  const core = await siteFoundation(sourceCore);
  const artifacts = [core];
  const access = extensions.filter((p) => p.shellAccess !== undefined);
  if (access.length > 1 || access.some((p) => !Object.is(p.shellAccess, "paved-sill/v1")))
    fault("Unknown or competing shell entrance contracts");
  const sections = extensions.filter((p) => p.roadProfile !== undefined);
  if (sections.length > 1 || sections.some((p) => !Object.is(p.roadProfile, "clear-rim/v1")))
    fault("Unknown or competing road section profiles");
  const recipes: SiteStockRecipe[] = access.length
    ? stockRecipes(true)
    : [...defaultSiteStock.rows];
  const usage: Record<string, string> = { ...siteUsage };
  for (const p of extensions) {
    const ns = p.namespace + ":";
    // The optional assessment replays the full contour gradient and the
    // directional growth contract on both tiers. Reject crossed seals in
    // either direction; a verifier for another profile is not a delegation.
    const directional = p.assessments.some((a) => a.project === shoulderAssessment.project);
    if (directional !== (p.landscape?.crownFan !== undefined))
      fault("Directional crown profile and assessment must agree");
    if (p.landscape) {
      const { version, provider, sample } = p.landscape;
      const declared = p.symbols.find((s) => s.kind === "provider" && s.id === provider);
      if (
        !provider.startsWith(ns) ||
        !version.trim() ||
        typeof sample !== "function" ||
        (p.landscape.finish !== undefined &&
          !Object.is(p.landscape.finish, "woodland/v1") &&
          !Object.is(p.landscape.finish, "woodland/v2") &&
          !Object.is(p.landscape.finish, "woodland/v3") &&
          !Object.is(p.landscape.finish, "woodland/v4") &&
          !Object.is(p.landscape.finish, "woodland/v5")) ||
        (p.landscape.drainage !== undefined &&
          ((!Object.is(p.landscape.drainage, "headwaters/v1") &&
            !Object.is(p.landscape.drainage, "headwaters/v2")) ||
            !p.landscape.finish)) ||
        (p.landscape.bladeSeat !== undefined &&
          (!Object.is(p.landscape.bladeSeat, "facet/v1") || !p.landscape.rockBurial)) ||
        (p.landscape.valleyCourse !== undefined &&
          (!Object.is(p.landscape.valleyCourse, "guides/v1") ||
            p.landscape.bendCollar !== "screened/v2")) ||
        (p.landscape.bendCollar !== undefined &&
          ((!Object.is(p.landscape.bendCollar, "diagonal/v1") &&
            !Object.is(p.landscape.bendCollar, "screened/v2")) ||
            p.landscape.shoulder !== "upland/v2" ||
            p.landscape.drainage !== "headwaters/v2")) ||
        (p.landscape.bankSeat !== undefined &&
          (!Object.is(p.landscape.bankSeat, "clipped/v1") ||
            p.landscape.drainage !== "headwaters/v2" ||
            !p.landscape.rockBurial)) ||
        (p.landscape.rockBurial !== undefined &&
          (!Number.isFinite(p.landscape.rockBurial) ||
            p.landscape.rockBurial < 0.1 ||
            p.landscape.rockBurial > 0.45 ||
            !directional)) ||
        (p.landscape.runnel !== undefined &&
          (!Number.isFinite(p.landscape.runnel) ||
            p.landscape.runnel < 0 ||
            p.landscape.runnel > 1 ||
            !directional)) ||
        (p.landscape.crownFan !== undefined &&
          ((!Object.is(p.landscape.crownFan, "sectors/v1") &&
            !Object.is(p.landscape.crownFan, "sectors/v2")) ||
            (p.landscape.crownFan === "sectors/v2" && !p.landscape.rockBurial) ||
            p.landscape.crownFit !== 1 ||
            p.landscape.contour !== 1)) ||
        (p.landscape.crownFit !== undefined &&
          (!Number.isFinite(p.landscape.crownFit) ||
            p.landscape.crownFit < 0 ||
            p.landscape.crownFit > 1 ||
            p.landscape.rootSeat !== "halves/v1" ||
            p.landscape.finish !== "woodland/v5")) ||
        (p.landscape.rootSeat !== undefined &&
          (!Object.is(p.landscape.rootSeat, "halves/v1") || !p.landscape.finish)) ||
        (p.landscape.contour !== undefined &&
          (!Number.isFinite(p.landscape.contour) ||
            p.landscape.contour < 0 ||
            p.landscape.contour > 1 ||
            p.landscape.drainage !== "headwaters/v2")) ||
        (p.landscape.cascade !== undefined &&
          (!Object.is(p.landscape.cascade, "spill/v1") ||
            p.landscape.drainage !== "headwaters/v2")) ||
        (p.landscape.shoulder !== undefined &&
          ((!Object.is(p.landscape.shoulder, "upland/v1") &&
            !Object.is(p.landscape.shoulder, "upland/v2")) ||
            p.landscape.drainage !== "headwaters/v2")) ||
        declared?.outputs?.length !== 1 ||
        declared.outputs[0] !== siteRoot ||
        p.recipes.some((r) => r.provider === provider)
      )
        fault("Invalid site terrain contract");
    }
    for (const key of Object.keys(p.usage))
      if (!p.symbols.some((s) => s.id === key)) fault("Unregistered site usage metadata");
    Object.assign(usage, p.usage);
    // Data-only descriptors capture the physical preconditions as well as the exact
    // implementation version. A new envelope or verification edition changes the lock.
    const descriptors = p.recipes.map(({ build, verify, graphIssue, locateSocket, ...row }) => {
      if (
        // Diagnostics stay in the trusted local install. They do not change
        // the wire recipe, catalog identity or archived surface contract.
        (locateSocket === undefined) !== (row.socketOperation === undefined) ||
        (locateSocket !== undefined &&
          (typeof locateSocket !== "function" || !row.socketOperation?.startsWith(ns))) ||
        (graphIssue !== undefined && (!row.graphOperation || typeof graphIssue !== "function")) ||
        !row.provider.startsWith(ns) ||
        !row.form.startsWith(ns) ||
        !row.version ||
        row.pavedSill !== undefined ||
        (row.requiresTechnology !== undefined &&
          (!row.requiresTechnology.startsWith(ns) ||
            !p.symbols.some(
              (symbol) => symbol.id === row.requiresTechnology && symbol.kind === "value",
            ))) ||
        (row.walkApproach !== undefined &&
          (!validWalkApproach(row.walkApproach) ||
            row.water ||
            row.groundJoint ||
            row.approaches ||
            !row.entrance ||
            !row.useApproach ||
            row.verifySlots !== "native/v1")) ||
        (row.serviceCapacity !== undefined &&
          (!Number.isSafeInteger(row.serviceCapacity) || row.serviceCapacity < 0)) ||
        typeof build !== "function" ||
        typeof verify !== "function" ||
        [row.width, row.depth].some((n) => !Number.isInteger(n) || n < 1 || n > 9 || n % 2 !== 1) ||
        (row.approaches !== undefined &&
          (!Object.is(row.approaches, "opposed/v1") || !row.groundJoint)) ||
        (row.groundJoint !== undefined &&
          (!Object.is(row.groundJoint, "replace-graded-pad/v1") ||
            row.water ||
            !row.entrance ||
            row.width < 3 ||
            row.depth < 3)) ||
        !validParcel(row.parcel, row.floors) ||
        !Number.isInteger(row.floors) ||
        !Number.isInteger(row.maxFloors) ||
        row.floors < 1 ||
        row.floors > row.maxFloors ||
        row.maxFloors > 12
      )
        fault("Invalid site implementation declaration");
      return row;
    });
    const detached = new Set<string>();
    for (const external of p.externalStock) {
      const { provider, output, version, requiresTechnology } = external;
      const declared = p.symbols.find((s) => s.kind === "provider" && s.id === provider);
      if (
        !provider.startsWith(ns) ||
        !output.startsWith(ns) ||
        version.trim() === "" ||
        detached.has(provider) ||
        (requiresTechnology !== undefined &&
          (!requiresTechnology.startsWith(ns) ||
            !p.symbols.some(
              (symbol) => symbol.id === requiresTechnology && symbol.kind === "value",
            ))) ||
        declared?.outputs?.length !== 1 ||
        declared.outputs[0] !== output ||
        !p.symbols.some((s) => s.kind === "type" && s.id === output) ||
        p.recipes.some((row) => row.provider === provider) ||
        p.landscape?.provider === provider
      )
        fault("Invalid separate stock declaration");
      detached.add(provider);
    }
    const seen = new Set<string>();
    const assessments = p.assessments.map(({ id, version, description, project, measures }) => {
      if (
        !id.startsWith(ns) ||
        !version.trim() ||
        !description.trim() ||
        typeof project !== "function" ||
        seen.has(id)
      )
        fault("Invalid physical assessment");
      seen.add(id);
      return { id, version, description, ...(measures?.length && { measures }) };
    });
    const version =
      p.version +
      "-" +
      (await canonicalHash({
        recipes: descriptors,
        // No external contract means the old manifest bytes and lock are unchanged.
        ...(p.externalStock.length && { externalStock: p.externalStock }),
        ...(p.shellAccess && { shellAccess: p.shellAccess }),
        ...(p.roadProfile && { roadProfile: p.roadProfile }),
        ...(p.namespace === "tributary" && spring && { spring }),
        ...(p.landscape && {
          landscape: {
            provider: p.landscape.provider,
            version: p.landscape.version,
            ...(p.landscape.finish && { finish: p.landscape.finish }),
            ...(p.landscape.foundationBand && { foundationBand: p.landscape.foundationBand }),
            ...(p.landscape.drainage && { drainage: p.landscape.drainage }),
            ...(p.landscape.shoulder && { shoulder: p.landscape.shoulder }),
            ...(p.landscape.contour !== undefined && { contour: p.landscape.contour }),
            ...(p.landscape.rootSeat && { rootSeat: p.landscape.rootSeat }),
            ...(p.landscape.crownFit !== undefined && { crownFit: p.landscape.crownFit }),
            ...(p.landscape.crownFan && { crownFan: p.landscape.crownFan }),
            ...(p.landscape.runnel !== undefined && { runnel: p.landscape.runnel }),
            ...(p.landscape.rockBurial !== undefined && { rockBurial: p.landscape.rockBurial }),
            ...(p.landscape.bladeSeat !== undefined && { bladeSeat: p.landscape.bladeSeat }),
            ...(p.landscape.bankSeat !== undefined && { bankSeat: p.landscape.bankSeat }),
            ...(p.landscape.bendCollar !== undefined && { bendCollar: p.landscape.bendCollar }),
            ...(p.landscape.valleyCourse !== undefined && {
              valleyCourse: p.landscape.valleyCourse,
            }),
            ...(p.landscape.cascade && { cascade: p.landscape.cascade }),
          },
        }),
        usage: p.usage,
        ...(p.uses.length && { uses: p.uses }),
        ...(p.contacts.length && { contacts: p.contacts }),
        ...(assessments.length && { assessments }),
      }));
    artifacts.push(
      await artifact({
        namespace: p.namespace,
        version,
        symbols: p.symbols,
        dependencies: [core.pin, ...p.dependencies],
      }),
    );
    recipes.push(...p.recipes);
  }
  const programs = [...semantics].sort((a, b) =>
    a.pin.namespace < b.pin.namespace ? -1 : a.pin.namespace > b.pin.namespace ? 1 : 0,
  );
  for (const link of programs) {
    if (link.setting !== "site:setting" || link.predicates.length)
      fault("Use a survey assessment for geometry outside the site predicate vocabulary");
    artifacts.push(await artifact(link.manifest));
  }
  const metadata = await loadCatalog(
    artifacts.map((a) => a.pin),
    {
      read: (pin) => Promise.resolve(artifacts.find((a) => a.pin.digest === pin.digest)?.bytes),
    },
  );
  const context = { setting: "site:setting" };
  for (const p of extensions) {
    for (const row of p.recipes) {
      if (
        !metadata
          .resolve(row.provider, "provider", context, "/site/provider")
          .outputs?.includes(row.type) ||
        row.services.some(
          (t) =>
            !metadata.isSubtype(row.type, metadata.resolve(t, "type", context, "/site/service").id),
        ) ||
        (row.design !== undefined &&
          metadata.resolve(row.design, "design", context, "/site/design").design?.type !== row.type)
      )
        fault("Site link differs from its provider or service declaration");
    }
    for (const provider of p.symbols.filter((s) => s.kind === "provider"))
      if (
        // These declarations are only constructed by the pinned
        // measured stock projection, never by the planar Site solver.
        !(layeredRoads && p.namespace === layeredRoadSitePack.namespace) &&
        provider.id !== p.landscape?.provider &&
        !p.externalStock.some((entry) => entry.provider === provider.id) &&
        !provider.outputs?.every((type) =>
          p.recipes.some((r) => r.provider === provider.id && r.type === type),
        )
      )
        fault("Missing constructor for a declared site output");
  }
  const rules = [...standardServices.rules];
  const constructors = new Map<string, LinkedSemantics>();
  for (const link of programs) {
    const readback = link.project(metadata);
    if (!readback || readback.relational?.length)
      return fault("Expected a constructive program at its exact catalog pin");
    for (const rule of readback.constructive ?? []) {
      constructors.set(rule.id, link);
      rules.push(rule);
    }
  }
  const uses = [...standardServices.uses, ...extensions.flatMap((p) => p.uses)];
  const contacts = [...standardServices.contacts, ...extensions.flatMap((p) => p.contacts)];
  // Do not let one registration silently shadow another through find() order.
  // Each operation must also have the exact public signature consumed by projection.
  const operations = new Set<string>();
  const interfaces = new Set<string>();
  for (const use of uses) {
    metadata.resolve(use.type, "type", context, "/site/interface");
    if (interfaces.has(use.type)) fault("Ambiguous site interface");
    interfaces.add(use.type);
    for (const op of [use.operation, ...(use.goal === undefined ? [] : [use.goal])]) {
      const signature = metadata.resolve(op, "operation", context, "/site/uses").signature;
      if (
        operations.has(op) ||
        signature?.result.kind !== "boolean" ||
        (op === use.operation
          ? signature.args.length !== 1 || signature.args[0]?.kind !== "entity"
          : signature.args.length !== 0 ||
            !rules.some(
              (rule) =>
                rule.match.kind === "scope" &&
                rule.match.operation === op &&
                rule.slot?.type === use.type &&
                rule.slot.satisfiedBy?.operation === use.operation,
            ))
      )
        fault("Invalid or shadowed service operation");
      operations.add(op);
    }
  }
  // A selector has the same public shape as its base graph, but never
  // grants an independent component graph of its own. Check the installed
  // symbols before a worker can be asked to join two arbitrary predicates.
  const graphOperations = new Set<string>();
  for (const recipe of recipes) {
    if (!recipe.graphSelection) continue;
    for (const op of [recipe.graphOperation, recipe.graphSelection.operation]) {
      if (!op) return fault("Missing component graph");
      if (graphOperations.has(op)) continue;
      const sig = metadata.resolve(op, "operation", context, "/site/selection").signature;
      if (
        operations.has(op) ||
        sig?.args.length !== 2 ||
        sig.args[0]?.kind !== "entity" ||
        sig.args[1]?.kind !== "graph" ||
        sig.result.kind !== "boolean" ||
        sig.binder ||
        sig.connective ||
        sig.relation
      )
        fault("Invalid component graph operation");
      graphOperations.add(op);
      operations.add(op);
    }
  }
  // Generic member pins qualify one owner's graph. No second type,
  // entity or implicit permission to mutate a generated item is created.
  for (const op of new Set(
    recipes.flatMap((row) => (row.graphFootprint ? [row.graphFootprint] : [])),
  )) {
    const sig = metadata.resolve(op, "operation", context, "/site/footprint").signature;
    if (
      operations.has(op) ||
      sig?.args.length !== 5 ||
      sig.args[0]?.kind !== "entity" ||
      sig.args[1]?.kind !== "text" ||
      sig.args[2]?.kind !== "text" ||
      !sig.args.slice(3).every((a) => a.kind === "number" && a.dimension === "length") ||
      sig.result.kind !== "boolean" ||
      sig.binder ||
      sig.connective ||
      sig.relation
    )
      fault("Invalid graph footprint operation");
    operations.add(op);
  }
  // One operation may be implemented by several host recipes. It must
  // never shadow a goal, a use, or another supplier's measurement.
  for (const op of new Set(
    recipes.flatMap((row) => (row.socketOperation ? [row.socketOperation] : [])),
  )) {
    const sig = metadata.resolve(op, "operation", context, "/site/socket").signature;
    if (
      operations.has(op) ||
      sig?.args.length !== 3 ||
      sig.args[0]?.kind !== "entity" ||
      sig.args[1]?.kind !== "entity" ||
      sig.args[2]?.kind !== "text" ||
      sig.result.kind !== "boolean" ||
      sig.binder ||
      sig.connective ||
      sig.relation
    )
      fault("Invalid scoped socket operation");
    operations.add(op);
  }
  const measuringPacks = new Map<string, { namespace: string; arity: number }>();
  for (const p of extensions)
    for (const assessor of p.assessments)
      for (const { operation, ownerType, peerType } of assessor.measures ?? []) {
        const entry = p.symbols.find(
          (symbol) => symbol.id === operation && symbol.kind === "operation",
        );
        const sig = entry?.signature;
        const arity = peerType === undefined ? 2 : 3;
        const quantity = sig?.args[arity - 1];
        if (
          !sig ||
          !operation.startsWith(p.namespace + ":") ||
          operations.has(operation) ||
          sig.args.length !== arity ||
          sig.args[0]?.kind !== "entity" ||
          (arity === 3 && sig.args[1]?.kind !== "entity") ||
          quantity?.kind !== "number" ||
          quantity.dimension !== "length" ||
          sig.result.kind !== "boolean" ||
          sig.binder ||
          sig.connective ||
          sig.relation
        )
          fault(
            "Measured Site operation requires one owned Boolean signature with its entity operands and length",
          );
        metadata.resolve(ownerType, "type", context, "/site/measured/type");
        if (peerType !== undefined)
          metadata.resolve(peerType, "type", context, "/site/measured/peerType");
        operations.add(operation);
        measuringPacks.set(operation, { namespace: p.namespace, arity });
      }
  for (const rule of rules)
    for (const effect of rule.derive ?? []) {
      const registration = measuringPacks.get(effect.op);
      if (!registration) continue;
      const { namespace, arity } = registration;
      const pin = metadata.packPin(namespace);
      const quantity = effect.args[arity - 1];
      // Ordered formals are resolved by the ordinary constructive agenda;
      // a literal identity, path, preference or incomplete measurement must
      // not inherit authority from either of two legitimate matched roles.
      const bareRoles = effect.args
        .slice(0, arity - 1)
        .every((arg) => typeof arg === "object" && "ref" in arg && !arg.path?.length);
      if (
        !pin ||
        !constructors
          .get(rule.id)
          ?.manifest.dependencies.some(
            (dep) =>
              dep.namespace === namespace &&
              dep.version === pin.version &&
              dep.digest === pin.digest,
          ) ||
        (effect.strength !== "hard" && effect.strength !== undefined) ||
        effect.args.length !== arity ||
        !bareRoles ||
        typeof quantity !== "object" ||
        !("value" in quantity) ||
        !Number.isFinite(quantity.value)
      )
        fault("Constructive measurement requires a hard formal and the exact physical reader pin");
    }
  const pairs = new Set<string>();
  for (const { parent, dependency, port, interior } of contacts) {
    const key = parent + "/" + dependency;
    if (pairs.has(key) || !interfaces.has(parent) || !interfaces.has(dependency))
      fault("Duplicate or unregistered contact");
    pairs.add(key);
    if (
      interior &&
      (port ||
        (interior.scope !== undefined &&
          (!Object.is(interior.scope, "socket/v1") ||
            interior.bearing !== nativeFloorBearing ||
            interior.coverage !== undefined ||
            interior.aisle <= 0 ||
            !recipes.some((r) => r.services.includes(parent) && r.socketOperation))) ||
        (interior.sampling !== undefined &&
          (!Object.is(interior.sampling, quarterInset) ||
            interior.bearing !== nativeFloorBearing ||
            interior.scope !== undefined ||
            interior.coverage !== undefined)) ||
        (interior.coverage !== undefined && !Object.is(interior.coverage, "floor-union/v1")) ||
        (interior.bearing !== undefined && !Object.is(interior.bearing, nativeFloorBearing)) ||
        !interior.surface.trim() ||
        ![interior.margin, interior.aisle, interior.headroom].every(Number.isFinite) ||
        interior.margin < 0 ||
        interior.aisle < 0 ||
        interior.headroom <= 0)
    )
      fault("Invalid interior service contract");
    if (
      port &&
      (![port.separation, port.maxSeparation, port.sourceDepth, port.targetDepth].every(
        (v) => Number.isFinite(v) && v > 0,
      ) ||
        port.maxSeparation < port.separation ||
        port.sourceDepth + port.targetDepth > port.separation)
    )
      fault("Invalid use port dimensions");
  }
  // All declared outputs remain in the catalog and in the exact pack hash.
  // Only this setting's concrete provider/output pairs enter the shared
  // runtime registry, including genesis grants and independent signed reads.
  // An inactive sibling must not either poison the active constructive agenda
  // or be considered an authorized parcel by subtype alone.
  const activeRecipes = recipes.filter(({ provider, type }) =>
    metadata.hasActiveProviderOutput(provider, type, context),
  );
  const installation = Object.freeze({
    metadata,
    pin: core.pin,
    ...((originalRegional || mixed) && { regional: true as const }),
    ...((mixed || streets) && { mixedFrontages: true as const }),
    ...(urban && { blockPremises: blockPremisesLimit }),
    ...(lanes && { streetLanes: true as const }),
    ...(junctions && { streetJunctions: true as const }),
    ...(sharedGrades && { sharedGrades: true as const }),
    ...(sideSeams && { sideSeams: true as const }),
    ...(pageSeams && { pageSeams: true as const }),
    ...(subdivision && { urbanPairs: true as const }),
    ...(publicLeads && { publicLeads: true as const }),
    ...(urbanWallShare && { urbanWallShare: true as const }),
    ...(urbanBearing && { urbanBearing: true as const }),
    ...(urbanLink && { urbanLink: true as const }),
    ...(urbanGap && { urbanGap: true as const }),
    ...(urbanContinuity && { urbanContinuity: true as const }),
    ...(urbanWalks && { urbanWalks: true as const }),
    ...(urbanAxes && { urbanAxes: true as const }),
    ...(rims && { urbanRims: true as const }),
    ...(feeders && { feeders: true as const }),
    ...(densePages && { densePages: true as const }),
    ...(avenues && { avenues: true as const }),
    ...(connectors && { connectors: true as const }),
    ...(paths.includes(strataSitePack) && { strata: true as const }),
    ...(layeredRoads && { layeredRoads: true as const }),
    ...(walkNetworks && { walkNetworks: true as const }),
    ...(paths.includes(reachSitePack) && { reaches: true as const }),
    ...(paths.includes(promenadeSitePack) && { promenades: true as const }),
    ...(paths.includes(packedVenueSitePack) && { packedFloors: true as const }),
    usage: Object.freeze(usage),
    stock: siteStockRegistry(
      activeRecipes,
      extensions.flatMap((p) => p.assessments),
      freezeData({ rules, uses, contacts }),
      fields[0],
      sections[0]?.roadProfile,
      metadata,
      paths.flatMap((p) => p.externalStock ?? []),
      relationReaders[0] === fittedContactSourceSitePack,
    ),
  });
  if (sourceCore) linkRetainedSourceCore(metadata, core.pin, sourceCore);
  if (connectors) noteConnector(installation);
  if (streets)
    noteBlockStreets(
      installation,
      publicLeads
        ? urbanCapacity
          ? urbanSpacing
            ? urbanWallShare
              ? urbanBearing
                ? urbanGap
                  ? urbanLink
                    ? urbanContact
                      ? urbanFootprint
                        ? "urban-footprint"
                        : "urban-contact"
                      : "urban-link"
                    : "urban-gap"
                  : "urban-bearing"
                : "urban-wall-share"
              : "urban-spacing"
            : "urban-capacity"
          : "urban-lead"
        : urbanSupport
          ? "urban-support"
          : urbanContinuity
            ? "urban-continuity"
            : urbanWalks
              ? "urban-walks"
              : urbanAxes
                ? "urban-axes"
                : rims
                  ? "urban-rims"
                  : subdivision
                    ? "urban-pairs"
                    : junctions
                      ? "street-junctions"
                      : lanes
                        ? "street-lanes"
                        : fronts
                          ? "street-fronts"
                          : ribbons
                            ? "street-ribbons"
                            : footways
                              ? "street-sections"
                              : infill
                                ? "parcel-infill"
                                : urban
                                  ? "urban-blocks"
                                  : "block-streets",
      sharedGrades,
      pageSeams,
      sideSeams,
      banks,
    );
  if (branches) noteFeederBranches(installation);
  if (densePages)
    noteDensePages(
      installation,
      mixed ? "dense-mix" : denseAuthor ? "dense-author" : "dense-pages",
    );
  if (spring) bindTributary(installation, spring);
  return installation;
}
let edition: Promise<SiteInstallation> | undefined;
/** @returns Cache of the standard trusted set. Explicit installations have no shared mutable registry. */
export function installedSite(): Promise<SiteInstallation> {
  return (edition ??= installSiteProviders([]));
}
