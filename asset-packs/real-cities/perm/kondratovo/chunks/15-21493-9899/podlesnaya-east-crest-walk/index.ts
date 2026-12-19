import type {Ink,Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./generated.json";
export const podlesnayaEastCrestSource=source, podlesnayaEastCrestBake=baked;
export const podlesnayaEastCrestBounds=baked.bounds;

/** Outside public sidewalk. No enclosed yard, sheltered fixtures or private entrances are inferred. */
export function drawPodlesnayaEastCrest(s:Survey,cell?:string):void {
 for(const [id,layers] of Object.entries(baked.ground)){
  if(cell!==undefined&&cell!==id)continue;
  for(const [k,ts] of Object.entries(layers)){
   const h=k==="walk"?.032:.018,ink:Ink=k==="walk"?"pavement":"roadsideTurf";
   const p=(a:readonly number[]):XYZ=>[a[0]!/1000,h,a[1]!/1000];
   for(const [a,b,c] of ts)
    s.tri("kondratovo.podlesnayaEastCrest.ground."+id+"."+k,"outerPedestrianApproach",ink,p(a!),p(b!),p(c!),[0,1,0]);
  }
 }
}
