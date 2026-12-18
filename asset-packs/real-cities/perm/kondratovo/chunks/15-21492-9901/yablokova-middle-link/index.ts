import type {Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./generated.json";

export const yablokovaMiddleLinkSource=source;
export const yablokovaMiddleLinkBounds=baked.bounds;
export const yablokovaMiddleLinkMetrics=baked.metrics;
const cap=new Set(source.edgeSupport.northeastCap.map(p=>p.join(",")));
const from=source.originalRun[0]!,to=source.originalRun.at(-1)!;
const south=source.edgeSupport.southHeightM,north=source.edgeSupport.northHeightM;
const v=(p:number[]):XYZ=>{
 const x=p[0]!,z=p[1]!,t=cap.has(p.join(","))?1:Math.max(0,Math.min(1,(z-from[1]!)/(to[1]!-from[1]!)));
 return [x,south+(north-south)*t,z];
};

/** Five retained links in the original polyline. Authored road stock only; the
 * formerly separate northern extension owns its own 12→13 link and beyond. */
export function drawYablokovaMiddleLink(d:Survey,cell?:string){
 let n=0;
 for(const [id,tris] of Object.entries(baked.cells)){
  if(cell!==undefined&&id!==cell)continue;
  for(const [a,b,c] of tris){
   d.tri("kondratovo.yablokova.7678982.middle."+id,"sourceStreet","roadWingTarmac",v(a!),v(b!),v(c!),[0,1,0]);
   n++;
  }
 }
 return n;
}
