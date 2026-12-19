import {drawMixedFenceFrontage,mixedFrontageBounds} from "./mixed-fence-frontage";
import {drawRaduzhnayaJunction,raduzhnayaJunctionBounds} from "./raduzhnaya-junction";
import {drawGarageRoadside} from "./garage-roadside";
import {drawRidgeFrontage} from "./ridge-frontage";
import {drawAtticFrontage} from "./attic-frontage";
import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import data from "./link.generated.json";
type Box=readonly [number,number,number,number];
type Triangle=readonly [XZ,XZ,XZ];
const cells=data.cells as unknown as Readonly<Record<string,readonly Triangle[]>>;
export const westKamskayaContinuationEvidence=data;
const mainBounds:Readonly<Record<string,Box>>={...data.bounds as unknown as Record<string,Box>,"x-3-z10":[-235.6,1014.87,-192,1056],"x-3-z11":[-288,1056,-221.843,1139]};
// Each cell conservatively owns both sets of disjoint surfaces.
export const westKamskayaContinuationBounds:Readonly<Record<string,Box>>=Object.fromEntries(
 [...new Set([...Object.keys(mainBounds),...Object.keys(raduzhnayaJunctionBounds),...Object.keys(mixedFrontageBounds)])].map(k=>{
  const bb=[mainBounds[k],raduzhnayaJunctionBounds[k],mixedFrontageBounds[k]].filter((t):t is Box=>t!==undefined);
  return [k,[Math.min(...bb.map(x=>x[0])),Math.min(...bb.map(x=>x[1])),Math.max(...bb.map(x=>x[2])),Math.max(...bb.map(x=>x[3]))]];

 }));


/** One signed road from the prior north cap to the next archive boundary.
 * Crossing side axes are provenance only; there are no invented side arms. */
export function drawWestKamskayaContinuation(d:Survey,cell?:string):number{
 drawAtticFrontage(d,cell);
 drawRidgeFrontage(d,cell);
 drawMixedFenceFrontage(d,cell);
 drawGarageRoadside(d,cell);
 drawRaduzhnayaJunction(d,cell);
 return drawKamskayaMainRoad(d,cell);
}

/** Geometry only for the aerial fallback; no shrubs, yards, or double draw
 * once local game cells take over from the overview. */
export function drawWestKamskayaOverviewRoads(d:Survey,cell?:string):number{
 return drawKamskayaMainRoad(d,cell)+drawRaduzhnayaJunction(d,cell,true);
}
function drawKamskayaMainRoad(d:Survey,cell?:string):number{
 let n=0;
 const v=(p:XZ):XYZ=>[p[0],.027,p[1]];
 for(const [owner,ts] of Object.entries(cells)){
  if(cell!==undefined&&owner!==cell)continue;
  for(const [a,b,c] of ts){
   d.tri("kondratovo.west-kamskaya.continuation."+owner,"signedWesternKamskayaCarriageway","roadWingTarmac",v(a),v(b),v(c),[0,1,0]);
   n++;
  }
 }
 return n;
}
