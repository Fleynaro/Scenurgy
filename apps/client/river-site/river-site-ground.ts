/** Compatibility import for the pinned river-site reference edition. Terrain construction and
 * survey are owned by the terrain layer and shared with other consumers. */
export {
  buildRiverSiteGround,
  measureRiverSiteGround,
  referenceBounds,
  riverSiteFrame,
  siteGroundProfile,
  surveyTerracedReach,
} from "../terrain/generation/terraced-reach";
export type { SiteGroundMeasurements, SurveyedGrid } from "../terrain/generation/terraced-reach";
