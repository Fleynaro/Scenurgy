import type {Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./generated.json";

type Patches=Readonly<Record<string,Readonly<Record<string,number[][][]>>>>;
const patches:Patches=baked.cells;
export const shkolnayaFootwaysBounds=baked.bounds;
export const shkolnayaFootwaysMetrics=baked.metrics;
export const shkolnayaFootwaysSource=source;
const v=(p:number[]):XYZ=>[p[0]!/1000,.12,p[1]!/1000];
/** Four source paths adjoining the existing school-side footways. No artificial
 * crossing, residential entrance, gate, courtyard branch or access rule. */
export function drawShkolnayaFootways(d:Survey,cell?:string){
 let n=0;
 for(const [id,parts] of Object.entries(patches)){
  if(cell!==undefined&&cell!==id)continue;
  for(const [sourceId,tris] of Object.entries(parts))for(const [a,b,c] of tris){
   d.tri("kondratovo.shkolnaya.footway."+sourceId+"."+id,"sourceWalkway","footwayLinkPaving",v(a!),v(b!),v(c!),[0,1,0]);
   n++;
  }
 }
 return n;
}
