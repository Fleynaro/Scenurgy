import type {Survey,XYZ} from "../../../../../construction/observed-model";
import {drawStroiteleyObservedWoodSet} from "./wood-play";
import generated from "./ground.generated.json";
type Box=readonly [number,number,number,number];
type Pt=readonly [number,number];
type Tri=readonly [Pt,Pt,Pt];
type Cell=Readonly<{footways:Readonly<Record<string,readonly Tri[]>>;lawns:Readonly<Record<string,readonly Tri[]>>}>;
const cells=generated.cells as unknown as Readonly<Record<string,Cell>>;
export const stroiteleySharedCourtBounds=generated.bounds as unknown as Readonly<Record<string,Box>>;
export const stroiteleySharedCourtEvidence=generated;
/** This west-side footway joins the earlier #9 footway on the exact signed
 * source node, with shared overlap removed before tessellation. */
export function drawStroiteleySharedCourt(d:Survey,cell?:string,overview=false):number{
 let n=0;
 const v=(p:Pt,y:number):XYZ=>[p[0],y,p[1]];
 const k="kondratovo.stroiteley.shared";
 for(const [owner,g] of Object.entries(cells)){
  if(cell!==undefined&&cell!==owner)continue;
  for(const [id,faces] of Object.entries(g.footways))for(const [a,b,c] of faces){
   d.tri(k+".walk."+id,"signedSharedCourtyardWalk","pavement",v(a,.029),v(b,.029),v(c,.029),[0,1,0]);n++;
  }
  for(const [id,faces] of Object.entries(g.lawns))for(const [a,b,c] of faces){
   d.tri(k+".lawn."+id,"signedSharedCourtyardLawn","roadsideTurf",v(a,.014),v(b,.014),v(c,.014),[0,1,0]);n++;
  }
 }
 const p=generated.approximateObservedSubstrate;
 if(cell===undefined||cell===p.cell){
  for(const [a,b,c] of p.turf as unknown as readonly Tri[]){
   d.tri(k+".observedPlayTurf","observedApproximatePlayTurf","roadsideTurf",v(a,.013),v(b,.013),v(c,.013),[0,1,0]);n++;
  }
  for(const [a,b,c] of p.playBed as unknown as readonly Tri[]){
   d.tri(k+".observedPlayBed","observedCompactedPlayBase","vergeDirtTread",v(a,.015),v(b,.015),v(c,.015),[0,1,0]);n++;
  }
 }
 if(!overview)drawStroiteleyObservedWoodSet(d,cell);
 return n;
}
