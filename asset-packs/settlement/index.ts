export * from "./parcels/frontage-placement";
export {
  pairSockets,
  sameRaisedSocket,
  type UpperSocket,
  type RaisedSocket,
} from "./site/raised-socket";
export * from "./hall-stair";
export {
  parcelApproachVersion,
  planParcelApproach,
  verifyParcelApproach,
} from "./parcels/parcel-approach";
export type {
  ParcelApproachGeometry,
  ParcelApproachLimits,
  ParcelApproachRequest,
  ParcelApproachResult,
} from "./parcels/parcel-approach";
export {
  levelPavementVersion,
  materializeLevelPavement,
  verifyLevelPavement,
} from "./infrastructure/level-pavement";
export type { LevelPavementRequest, LevelPavement } from "./infrastructure/level-pavement";
export { planGroundApproach } from "./infrastructure/ground-approach";
export type {
  ApproachCell,
  GroundApproach,
  GroundArrivalDomain,
  GroundApproachResult,
  GroundApproachLimits,
  GroundHeightGrid,
  GridHeading,
  ProtectedRect,
  SurveyedStation,
} from "./infrastructure/ground-approach";
export { parcelSiteVersion, planParcelSite, verifyParcelSite } from "./parcels/parcel-site";
export type {
  ParcelGroundSurvey,
  ParcelSite,
  ParcelSiteLimits,
  ParcelSiteRequest,
  ParcelSiteResult,
} from "./parcels/parcel-site";
export { GableCottageBuilder, buildCottageShell } from "./cottage/builder";
export { cottageShellVersion, cottageShellProfile } from "./cottage/profile";
export type {
  CottageShell,
  CottageContactMesh,
  CottageRenderPart,
  CottageShellRequest,
  CottageShellOptions,
  CottageShellVerification,
} from "./cottage/profile";
export { verifyCottageShell } from "./cottage/verify";

export * from "./hall-shell";

export * from "./crossing-deck";

export { accessGoalIds, accessPolicyIds } from "./semantics/access-vocabulary";
export {
  accessRuleGuide,
  accessGoals,
  accessGoalSymbols,
  accessPolicySymbols,
  accessPrograms,
} from "./semantics/access";

export { verifyFlushEntrance } from "./geometry/flush-entrance";
export type { FlushEntranceReadback } from "./geometry/flush-entrance";
// Pack-authored obligations are data, separate from the physical placement builder.
export {
  buildingFrontageOps,
  buildingFrontageOperations,
  buildingFrontageRequirements,
  frontagePolicyIds,
} from "./semantics/building-frontage";
export {
  frontageDeclarations,
  frontagePolicySymbols,
  frontagePrograms,
  frontageRuleGuide,
} from "./semantics/rules/building-frontage.rules";
export type { BuildingFrontageRoles, BuildingFrontageRoots } from "./semantics/building-frontage";
export type {
  Cell,
  SiteFeature,
  SurveyFeature,
  FeatureConstraint,
  SitePopulation,
  SiteStyle,
  SiteFacing,
  SiteForm,
  SiteLayer,
  SiteSample,
  SiteItem,
  SiteLink,
  SiteRequest,
  SiteCrossing,
  SiteCrossingChoice,
  SitePlacement,
  SiteTile,
  SitePlan,
  SiteResult,
} from "./site/model";
export {
  isSiteFacing,
  siteCardinalTurns,
  siteFeatureKinds,
  sitePathLiftM,
  sitePedestrian,
} from "./site/model";
export { roadSection } from "./site/road-profile";
export { resolveZoneFields, type ZoneField, type ZoneProjection } from "./site/zone-fields";
export { siteVectorCells } from "./specialists/site/survey";
export { sitePaintConflict } from "./site/terrain";
export type {
  SiteSketch,
  SiteGoal,
  SketchUse,
  SketchItem,
  SketchLink,
  SketchZone,
  SketchCourse,
  SketchFeature,
  SketchCrossing,
  SketchPassage,
} from "./site/sketch";
export { sketchPassage } from "./site/sketch";
export {
  projectRoadside,
  roadsideLimit,
  roadsideRoleLimit,
  roadsideGapLimit,
  type SketchRoadside,
} from "./site/roadside";
export { frontageScopesConflict, fitsCollectorLane } from "./site/regions/contracts";
export {
  validPromenadeWalks,
  promenadeFrame,
  samePromenade,
  type Promenade,
} from "./site/regions/promenade";
export { sameRim as sameDistrictOutline } from "./site/regions/urban-rim";
export {
  siteStock,
  siteApproach,
  siteUses,
  servicePairs as siteServicePairs,
  siteLayers,
  siteRelations,
  siteTypes,
  siteType,
  siteBuilder,
  siteNeed,
  siteRoot,
  supportRelation,
} from "./semantics/site-stock";
export { siteRules, siteRuleGuide, siteSymbols, siteUsage } from "./semantics/site";
export type { SiteStock } from "./semantics/site-stock";
export type { SiteObservation } from "./site/occupied";
export { preservesSite } from "./site/occupied";
export { solveSite } from "./site/solve";
export type { SiteHorizontalDatum, SiteStockRegistry, SiteStockRecipe } from "./builders/site/stock";
export type { Stock as SiteStockFrame } from "./builders/site/stream";
export { nativeGroundFixture } from "./builders/site/fabrication";
export { stockExtents, siteStockRegistry, defaultSiteStock } from "./builders/site/stock";
export { contradictoryCrossing, observeRiverSpans, type SiteRiverSpan } from "./site/crossings";
export { validMask as validSiteMask } from "./site/reaches";
export { verifySite } from "./site/verify";
export { siteIssue, siteOwnerLimit } from "./site/lattice";
export { validSiteMeasurements } from "./site/measured";
export type {
  SiteMeasuredOperation,
  SiteMeasuredDemand,
  SiteMeasuredTarget,
  SiteObservedEnvelope,
  SiteObservedGeometry,
} from "./site/measured";
export { siteOrdinals } from "./builders/site/attribution";
export type { Delivered as OrdinalDelivery, OrdinalSource } from "./builders/site/attribution";
export type { SiteReadback } from "./specialists/site/readback";
export { checkInteriorReceipt } from "./specialists/site/interior-receipt";
export { siteFlights, type SiteFlight, type SiteStepBody } from "./specialists/site/steps";
export { siteRangeBehavior } from "./builders/site/optics";
/** Detached read of a fully measured local dry landing; never a World grant. */
export {
  measureDryLanding,
  verifyBuiltDryLanding,
  walkApproachPart,
  type DryLandingContact,
  type DryLandingProfile,
  type DryLandingResult,
  type DryLandingSource,
} from "./builders/site/dry-landing";
export {
  buildSiteGeometry,
  buildSiteRowPage,
  sitePartAtFace,
  siteSurfaceBehavior,
} from "./builders/site/index";
export type {
  SiteGeometry,
  SiteBounds,
  SiteBatch,
  SiteDetail,
  SitePartRange,
  SiteMaterial,
  SitePoint,
} from "./builders/site/index";
export { pairStations, sitePose, usePorts } from "./site/contact";
export type { SiteSurveySpecialist, SiteAssessment, SurveyReading } from "./site/assessment";
export { parcelCells, type SiteParcel } from "./site/parcel";
export {
  siteAssetPack,
  sitePalette,
  projectSiteAsset,
  type SiteAssetOffer,
  type SiteFabrication,
} from "./builders/site/fabrication";
export {
  projectNativeGround,
  nativeGroundDraw,
  siteNativeGround,
  type NativeGroundSource,
  type NativeGroundBuild,
  type NativeGroundSpec,
} from "./builders/site/native-ground";
export { slab as siteSlab } from "./builders/site/solids";
export type { SiteFrontage } from "./builders/site/frontage";
export { materializeSiteCavern } from "./builders/site/cavern";
export { materializeSiteKarst } from "./builders/site/karst";
export { inspectKarst } from "./builders/site/karst-check";
export { materializeDescent } from "./builders/site/descent/make";
export { inspectDescent } from "./builders/site/descent/check";
export { materializeThrough } from "./builders/site/through/build";
export { inspectThrough } from "./builders/site/through/check";
export type { ThroughDemand, ThroughEdition } from "./builders/site/through/route";
export type { DescentDemand } from "./builders/site/descent/route";
export type { DescentReading } from "./builders/site/descent/check";
export { materializeSitePlant } from "./builders/site/plant";
export type { SitePlant, PlantTier } from "./builders/site/plant";
