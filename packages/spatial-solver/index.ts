// Worker-safe math over admitted, co-framed operands. No World, catalog or asset-pack imports.
export {
  above,
  below,
  clearance,
  distance,
  faces,
  inside,
  near,
  overlaps,
} from "./geometry/relations";
export type { Geometry, Metric, Separation, Solid } from "./geometry/relations";
export type { Planar } from "./geometry/planar";
export { cellCoverage, cellDistances, connected, gridComponents } from "./geometry/grid";
export type { Grid } from "./geometry/grid";
export { coverage, fieldFootprint } from "./geometry/field";
export { latticePath } from "./search/path";
export { propagateBounds } from "./search/propagation";
export { SpatialBudget, type SpatialWork } from "./search/budget";
export type { Difference, Interval } from "./search/propagation";
export { searchPlacements } from "./search/placements";
export type { PlacementSearch, PlacementResult } from "./search/placements";
export { triangleTouchesBox, type ClearanceBox } from "./geometry/clearance-box";
