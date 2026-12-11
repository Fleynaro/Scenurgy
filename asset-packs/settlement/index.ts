export * from "./parcels/frontage-placement";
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

export {
  accessGoalIds,
  accessGoals,
  accessGoalSymbols,
  accessPolicyIds,
  accessPolicySymbols,
  accessPrograms,
} from "./semantics/access-policy";

export { verifyFlushEntrance } from "./geometry/flush-entrance";
export type { FlushEntranceReadback } from "./geometry/flush-entrance";
// Pack-authored obligations are data, separate from the physical placement builder.
export {
  buildingFrontageOps,
  buildingFrontageOperations,
  buildingFrontageRequirements,
  frontageDeclarations,
  frontagePolicyIds,
  frontagePolicySymbols,
  frontagePrograms,
} from "./semantics/building-frontage";
export type { BuildingFrontageRoles, BuildingFrontageRoots } from "./semantics/building-frontage";
export type {
  Cell,
  SiteFeature,
  FeatureConstraint,
  SitePopulation,
  SiteStyle,
  SiteForm,
  SiteLayer,
  SiteSample,
  SiteItem,
  SiteLink,
  SiteRequest,
  SitePlacement,
  SiteTile,
  SitePlan,
  SiteResult,
} from "./site/model";
export { siteFeatureKinds, sitePedestrian } from "./site/model";
export type { SiteSketch, SiteGoal, SketchItem, SketchLink } from "./site/sketch";
export {
  siteStock,
  siteApproach,
  siteUses,
  siteUsage,
  siteLayers,
  siteRelations,
  siteTypes,
  siteType,
  siteBuilder,
  siteNeed,
  siteRoot,
  supportRelation,
  siteRules,
  siteRuleGuide,
  siteSymbols,
} from "./site/policy";
export type { SiteStock } from "./site/policy";
export { solveSite } from "./site/solve";
export { stockExtents } from "./site/geometry/stock";
export { verifySite } from "./site/verify";
export { siteIssue } from "./site/lattice";
export { buildSiteGeometry, sitePartAtFace, siteSurfaceBehavior } from "./site/geometry/index";
export type {
  SiteGeometry,
  SiteBounds,
  SiteBatch,
  SiteDetail,
  SitePartRange,
  SiteMaterial,
  SitePoint,
} from "./site/geometry/index";
export { pairStations, sitePose, usePorts } from "./site/contact";
