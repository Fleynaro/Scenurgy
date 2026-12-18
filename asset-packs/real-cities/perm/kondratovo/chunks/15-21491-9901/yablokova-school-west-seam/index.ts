import type {Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./west-seam.source.json";
import baked from "./west-seam.generated.json";
export const shkolnayaWestSeamSource=source;
export const shkolnayaWestSeamBounds=baked.bounds;
export const shkolnayaWestSeamMetrics=baked.metrics;
const [a,b]=source.road.ourPoints,dx=b![0]!-a![0]!,dz=b![1]!-a![1]!,sq=dx*dx+dz*dz;
const cap=new Set(source.span.westCapMm.map(p=>p.join(",")));
const pos=(p:number[]):XYZ=>{
 const x=p[0]!/1000,z=p[1]!/1000;
 // An almost flat altitude blend matches the exact published millimetre caps.
 const t=cap.has(p.join(","))?1:Math.max(0,Math.min(1,((x-a![0]!)*dx+(z-a![1]!)*dz)/sq));
 return [x,source.span.eastSurfaceY+(source.span.westSurfaceY-source.span.eastSurfaceY)*t,z];
};
export function drawShkolnayaWestSeam(s:Survey,cell?:string){
 let n=0;
 for(const [id,tris] of Object.entries(baked.cells)){
  if(cell!==undefined&&cell!==id)continue;
  for(const [a,b,c] of tris){s.tri("kondratovo.shkolnaya.352128.westSeam."+id,"sourceRoadContinuation","roadWingTarmac",pos(a!),pos(b!),pos(c!),[0,1,0]);n++;}
 }
 return n;
}
