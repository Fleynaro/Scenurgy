import {southCrossingAxisIds,southCrossingCells,kamskayaApproachCells} from "./south-pedestrian-crossings/owners";
/** Data-only identities. No detailed mesh or photographic records are imported by the stream planner. */
export {southCrossingCells,kamskayaApproachCells};
export const marketCrossingId="9103586",marketCrossingCell="x3-z-2";
export const detailedCrossingAxes:ReadonlySet<string>=new Set([...southCrossingAxisIds,marketCrossingId]);
