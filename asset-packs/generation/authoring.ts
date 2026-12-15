export type {
  Area,
  Bounds,
  Context,
  Feature,
  Issue,
  Line,
  Need,
  Page,
  Pin,
  Values,
  VectorMap,
  XYZ,
  XZ,
} from "./contracts";
export { LIMITS, PAGE_SIZE, owner, pageBounds, sectorBounds, apronBounds } from "./core/geometry";
export { validateMap } from "./core/admission";
export { featureWidth } from "./core/spatial";
export { REGIONAL_STYLES, type RegionalStyle } from "./regions";

// Stateless preview of the same bounded seed land used by the worker.
export { macroFeatures } from "./core/macro";
