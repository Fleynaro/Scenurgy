import type {Ink,Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./generated.json";

export const kufoninaEastThroughSource=source;
export const kufoninaEastThroughAreas=baked.metrics;
export const kufoninaEastThroughJoints=baked.joints;
export const kufoninaEastThroughBounds=baked.bounds;
type Layer="road"|"walk"|"green";
const colors:Record<Layer,[Ink,number,string]>={
 road:["roadWingTarmac",.029,"observedEastFrontagePaving"],
 walk:["footwayLinkPaving",.032,"observedEastPublicFootway"],
 green:["roadsideTurf",.018,"archiveEastLawnStrip"],
};
const point=(p:readonly number[],h:number):XYZ=>[p[0]!/1000,h,p[1]!/1000];
export function drawKufoninaEastThroughWalk(s:Survey,cell?:string):void {
 for(const [id,tile] of Object.entries(baked.cells)){
  if(cell!==undefined&&cell!==id)continue;
  for(const [layer,ts] of Object.entries(tile)){
   const [ink,h,meaning]=colors[layer as Layer];
   for(const [a,b,c] of ts)
    s.tri("kondratovo.kufoninaEastThrough."+id+"."+layer,meaning,ink,point(a!,h),point(b!,h),point(c!,h),[0,1,0]);
  }
 }
}
