import type {Survey} from "../../../../../construction/observed-model";
import {owner as g1579956143} from "./g1579956143";
import {owner as g1579956393} from "./g1579956393";
import {owner as g1579956473} from "./g1579956473";
import {owner as g3904609490} from "./g3904609490";
import {owner as g3904679060} from "./g3904679060";
export {drawNorthBoundaryArchiveRoads,northBoundaryArchiveSource,northBoundaryArchiveBounds,northBoundaryArchiveMetrics,northBoundaryArchiveBoxes} from "./geometry";

const owners=[g1579956143,g1579956393,g1579956473,g3904609490,g3904679060];
export const northBoundaryArchiveCards=owners.map(o=>o.card);
export function drawNorthBoundaryArchiveHouses(s:Survey,cell?:string,overview=false):number{
 return owners.reduce((n,owner)=>n+Number(owner.place(s,cell,overview)),0);
}
