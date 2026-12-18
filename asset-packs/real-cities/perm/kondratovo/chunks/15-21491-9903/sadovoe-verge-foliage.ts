import {measuredFoliage,type CrownKnot} from "../../../../construction/foliage-envelope";
import type {Survey} from "../../../../construction/observed-model";
import type {AreaTile} from "../../area/types";
import {greenContains} from "./kama-public-planting";
/** Three recurring public viewpoints of the same street confirm the vertical silhouettes.
 * Source lawns and pedestrian/road extents determine where a band can occur; these are
 * schematic foliage envelopes, not measured plants, counts, trunks, species or property edges. */
export const ringFoliageEvidence={
 date:"2025-09-15",tile:"15/21491/9903",stations:[
 "1408443542_649034842_23_1759225450","1408446596_649035089_23_1759225444","1408449710_649035381_23_1759225438"
 ],visible:"separate, unequal deciduous crowns behind the verge; lower sections partly hidden",
} as const;
type Band={id:string;green:string;cell:string;mode:"cool"|"warm";knots:readonly CrownKnot[]};
export const roadFoliageBands:readonly Band[]=[
 {id:"northTall",green:"4708395",cell:"x3-z-4",mode:"cool",knots:[[346.8,-367.4,0.32,3.2,0.35],[348.4,-367.9,1.5,5.2,0.18],[350,-367.8,1.72,6.4,0.22],[351.5,-367.35,1.58,5.6,0.27],[352.9,-367.15,0.75,3.65,0.4]]},
 {id:"northBroad",green:"4708395",cell:"x3-z-4",mode:"cool",knots:[[352.9,-366.5,0.4,2.25,0.2],[354.6,-366.55,1.62,4.6,0.15],[356.6,-367.02,1.85,4.65,0.17],[358.55,-367.3,1.67,4.33,0.17],[360.4,-367.87,1.5,4.72,0.33],[361.8,-367.85,0.37,2.35,0.33]]},
 {id:"southWest",green:"3689463",cell:"x3-z-5",mode:"warm",knots:[[338.75,-390.6,0.34,2.1,0.24],[340.4,-390.5,1.18,3.95,0.23],[342.25,-390.55,1.62,4.7,0.26],[344,-390.48,1.27,4.25,0.29],[345.4,-390.4,0.3,2.65,0.4]]},
 {id:"southEast",green:"2073296",cell:"x3-z-5",mode:"warm",knots:[[350,-390.8,0.25,1.78,0.23],[351.65,-391.28,1.05,3.2,0.26],[353.25,-391.15,1.32,4.25,0.2],[355,-391.1,1.45,3.73,0.32],[356.7,-390.87,0.98,3.12,0.16],[357.8,-390.97,0.26,1.66,0.2]]}
];
export function drawRingFoliage(d:Survey,tiles:readonly AreaTile[],cellId?:string){
 const tile=tiles.find(q=>q.key===ringFoliageEvidence.tile&&q.available);let count=0;
 if(tile)for(const b of roadFoliageBands){
  if(cellId&&cellId!==b.cell)continue;
  const sites=tile.streets.filter(f=>f.kind==="green"&&f.id===b.green);
  if(!b.knots.every(k=>sites.some(f=>f.polys?.some(p=>greenContains(p.rings,k[0],k[1])))))continue;
  measuredFoliage(d,"sadovoe.observedFoliage."+b.id,b.knots,b.mode);count++;
 }
 return {observedSadovoeFoliageBands:count};
}
