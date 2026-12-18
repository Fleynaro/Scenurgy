import type {Ink,Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./generated.json";

type Patches=Readonly<Record<string,Readonly<Record<string,number[][][]>>>>;
const patches:Patches=baked.cells;
export const artemyevskayaCellBounds=baked.bounds;
export const artemyevskayaLinkMetrics=baked.metrics;
export const artemyevskayaLinkSource=source;
const pos=(p:number[],y:number):XYZ=>[p[0]!/1000,y,p[1]!/1000];

/** Draw only the archive-confirmed public road, walk and crossing inside
 * this sector. The crossing uses ordinary bands at the recorded coordinates. */
export function drawArtemyevskayaLink(s:Survey,cell?:string){
 let n=0;
 for(const [id,parts] of Object.entries(patches)){
  if(cell!==undefined&&cell!==id)continue;
  for(const [sourceId,tris] of Object.entries(parts)){
   const finish:{type:string;ink:Ink;y:number}=sourceId===source.road.id?{type:"sourceRoadContinuation",ink:"roadWingTarmac",y:.025}:
     sourceId===source.walk.id?{type:"sourceWalkway",ink:"footwayLinkPaving",y:.12}:
     {type:"mappedCrosswalk",ink:"roadPaintHistoricWhite",y:.038};
   for(const [a,b,c] of tris){
    s.tri("kondratovo.artemyevskaya."+sourceId+"."+id,finish.type,finish.ink,pos(a!,finish.y),pos(b!,finish.y),pos(c!,finish.y),[0,1,0]);
    n++;
   }
  }
 }
 return n;
}
