import {measuredFoliage} from "../../../../construction/foliage-envelope";
import type {Survey} from "../../../../construction/observed-model";
import type {AreaTile} from "../../area/types";

/** The open market and shuttered stall are the two independent sighting anchors.
 * None of the photos exposes a reliable trunk count. Model a continuous volume of
 * deciduous foliage, not a set of invented measured trees or the nearby traffic island.
 * The x/z envelope is an estimate from the intersection of three public views. Its
 * lower surface, hidden in places, is a bounded visual continuation; it has no collider. */
export const marketCanopyEvidence={
 tile:"15/21491/9903",cell:"x3-z-2",stalls:["4164971589","4164971749"],
 date:"2025-09-15",stationIds:["1408443434_649008985_23_1759222397","1408442277_649011870_23_1759224104","1408444037_649010927_23_1759224098"],
 estimate:"crown envelope, individual trunk positions and species unknown",
} as const;
// [east, north, cross radius, crown top, bottom of leafy envelope]. Two distinctly
// different heights in the field views: a lower broken row to the north and a taller,
// broad crown above the produce stall. The gap between them is intentional.
const knots:readonly (readonly [number,number,number,number,number])[]=[
 [350.00,-104.0,.13,4.55,.3],[350.00,-106.2,1.10,6.26,.17],[351.10,-109.0,1.48,6.34,.16],
 [351.80,-111.1,1.66,5.94,.22],[352.90,-113.45,1.40,5.69,.40],[354.15,-115.42,1.29,5.22,.68],
 [355.32,-117.45,1.07,5.36,.87],[356.05,-119.05,1.43,6.73,.83],[356.85,-121.25,1.77,7.82,.73],
 [357.55,-123.0,1.60,7.92,.66],[357.54,-124.18,.70,7.01,.86],[357.38,-124.70,.10,5.21,1.17],
];
export function drawMarketCanopy(d:Survey,tiles:readonly AreaTile[],cell?:string){
 const ev=marketCanopyEvidence,t=tiles.find(q=>q.key===ev.tile&&q.available);
 if(cell&&cell!==ev.cell||!t||!ev.stalls.every(id=>t.buildings.some(b=>b.id===id)))return {marketPublicCanopyBands:0};
 measuredFoliage(d,"kama.stalls4164971589and4164971749.continuousFoliage",knots,"market");
 return {marketPublicCanopyBands:1};
}
